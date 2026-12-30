/**
 * Every game whose rules are a machine, played at a table of the server by simulated people (`game/online`): a full
 * table of people who play random legal moves (chosen on their own screen's data, by the machine's guards), then one
 * person with bots. Checked: the game ends and says who won, everybody sees the same game from their side, exactly the
 * person on turn may play, and nobody gets a card they may not see. Somebody watches every table (`watching.ts`): they
 * get every change and nobody's hand. Games for fewer (`minSeats`) are played with empty seats too, without bots. `node tools/check/logic.mjs online` plays all of them.
 */
import { TableServer } from '../../../src/game/online/TableServer';
import type { TableGame, TableView } from '../../../src/game/online/TableGame';
import type { MachineTable } from '../../../src/game/online/MachineTable';
import { GAMES } from '../../../src/core/game/catalog';
import * as games from './online-games';
import { SHARED, TRIES, leaf, range, shuffled } from './online-people';

const PACE = 0.0004;
/** A long game counts as played after so many views; one without a sign of life for so long is stuck, ms. */
const ENOUGH = 350;
const STUCK = 12_000;

let failed = 0;
const fail = (text: string) => {
    failed++;
    console.log('✗ ' + text);
};

interface Client {
    views: TableView[];
    count: number;
    snapshot: any;
    seat: number;
    names: [string, string][];
    act(): void;
}

/** `alone`: a private table of exactly these people, the other seats stay empty. */
function play(game: TableGame, rules: any, people: number, alone = false): Promise<{ ended: boolean; views: number; moves: number }> {
    const server = new TableServer(game, { pace: PACE, turnMs: 60_000 / PACE, bots: () => ({ enabled: !alone, delay: 0 }), ...(alone ? { private: true, players: people } : {}) });
    const machine = rules.logic().definition;
    const clients: Client[] = [];
    let moves = 0;
    let table: any;
    let watched = 0;
    return new Promise((resolve) => {
        let settled = false;
        let results = 0;
        server.onOutcome = ({ won, lost, drew }) => {
            results++;
            if (won.length + lost.length + drew.length !== people || (won.length && drew.length)) fail(`${game.id}: result ${won.length}/${lost.length}/${drew.length} for ${people} people`);
        };
        const finish = (ended: boolean) => {
            if (settled) return;
            settled = true;
            clearInterval(limit);
            if (!watched) fail(`${game.id}: whoever watches sees nothing`);
            server.dispose();
            resolve({ ended, views: clients.reduce((n, c) => n + c.count, 0), moves });
        };
        let last = Date.now();
        const limit = setInterval(() => Date.now() - last > STUCK && finish(false), 500);
        for (const i of range(people)) {
            const client: Client = { views: [], count: 0, snapshot: null, seat: -1, names: [], act: () => undefined };
            clients.push(client);
            const session = server.connect(
                {
                    send({ type, payload }: any) {
                        if (settled) return;
                        if (type === 'table:botOffer') setTimeout(() => session.receive({ type: 'table:bots', payload: { yes: true }, ts: 0 }));
                        if (type === 'table:start') {
                            client.names = payload.names;
                            const free = payload.players.filter((p: any) => p.empty).length;
                            const bots = payload.players.filter((p: any) => p.bot).length;
                            if (alone && (free !== game.seats - people || bots)) fail(`${game.id}: ${people} people alone, ${free} empty seats and ${bots} bots`);
                            if (!i) setTimeout(() => session.receive({ type: 'watch:share', ts: 0 }));
                        }
                        if (type === 'watch:shared' && !i && !payload.viewers) {
                            server.watch(payload.code, {
                                send(message: any) {
                                    if (settled || message.type !== 'table:view') return;
                                    watched++;
                                    table ??= [...(server as any).tables][0]?.core as MachineTable;
                                    checkWatched(game, rules, JSON.parse(JSON.stringify(message.payload)), client.seat, table, machine);
                                },
                            });
                        }
                        if (type === 'table:ask') setTimeout(() => session.receive({ type: 'table:answer', payload: { yes: Math.random() < 0.5 }, ts: 0 }));
                        if (type !== 'table:view') return;
                        client.count++;
                        last = Date.now();
                        table ??= [...(server as any).tables][0]?.core as MachineTable;
                        client.seat = (server as any).players.get(JSON.stringify(['', String(i)]))?.seat ?? client.seat;
                        // the wire keeps no functions and no undefined
                        const view = JSON.parse(JSON.stringify(payload)) as TableView;
                        client.snapshot = machine.resolveState({ value: view.state, context: { random: Math.random, shuffle: (c: any) => c, ...view.context } });
                        if (table) check(game, rules, view, client.seat, table, client.snapshot);
                        const over = (rules.over ?? ['over', 'gameOver', 'matchOver']).some((t: string) => client.snapshot.hasTag(t));
                        if (over && people > 1 && !results) {
                            // the result comes right after the last view
                            settled = true;
                            return void setTimeout(() => {
                                if (!results) fail(`${game.id}: over without a result`);
                                settled = false;
                                finish(true);
                            });
                        }
                        if (over || client.count > ENOUGH) return finish(true);
                        const mark = client.count;
                        setTimeout(() => {
                            if (settled || mark !== client.count || view.waiting || view.until) return;
                            const state = leaf(view.state);
                            const solo = rules.solo && client.snapshot.hasTag(rules.solo.tag);
                            const tries = view.turn === 0 || solo ? shuffled(TRIES[game.id]?.(view.context, state) ?? []) : view.turn === null ? SHARED.map((type) => ({ type })) : [];
                            if (view.turn === 0 && view.context && game.id === 'go') tries.sort((a, b) => Number(a.type === 'PASS') - Number(b.type === 'PASS'));
                            const event = tries.find((e) => client.snapshot.can(e));
                            if (!event) return;
                            moves++;
                            session.receive({ type: 'table:event', payload: { event }, ts: 0 });
                        });
                    },
                },
                { operator: '', player: String(i), name: 'Играч' + i }
            );
            session.receive({ type: 'table:join', ts: 0 });
        }
    });
}

const handsOf = (c: any): any[][] => {
    const h = c.hands ?? c.table?.hands ?? c.hole ?? c.decks;
    return h ? (Array.isArray(h) ? h : Object.values(h)) : [];
};

/** What somebody who watches from the side of `seat` gets: the same game, without a card from anybody's hand. */
function checkWatched(game: TableGame, rules: any, view: TableView, seat: number, table: any, machine: any): void {
    if (table.solo || view.until) return;
    const snapshot = machine.resolveState({ value: view.state, context: { random: Math.random, shuffle: (c: any) => c, ...view.context } });
    if (!snapshot._nodes.length) fail(`${game.id}: a viewer gets no state ${JSON.stringify(view.state)}`);
    const real = rules.turn(table.snapshot.context, (seat - table.frame + game.seats) % game.seats);
    if (!rules.hide && !rules.view) {
        if (JSON.stringify(view.context) !== JSON.stringify(real)) fail(`${game.id}: a viewer sees another game`);
        return;
    }
    const over = (rules.over ?? ['over', 'gameOver', 'matchOver']).some((t: string) => snapshot.hasTag(t)) || snapshot.hasTag('handOver') || snapshot.hasTag('roundOver');
    if (over || !rules.hide) return;
    const known = JSON.stringify([view.events, (view.context as any).lastSwap ?? null]);
    const shown = handsOf(view.context);
    handsOf(real).forEach((hand, i) => {
        if (shown[i].length !== hand.length) fail(`${game.id}: a hand of ${hand.length} looks like ${shown[i].length} to a viewer`);
        const open = shown[i].filter((card) => !card.hidden && !known.includes(JSON.stringify(card)));
        // the dummy of bridge lies open
        if (open.length && !(game.id === 'bridge' && open.length === hand.length)) fail(`${game.id}: a viewer sees ${open.length} of ${hand.length} cards of player ${i} (${leaf(view.state)})`);
        const same = hand.filter((card, k) => JSON.stringify({ ...card, hidden: true }) === JSON.stringify(shown[i][k])).length;
        if (hand.length > 2 && same) fail(`${game.id}: ${same} hidden cards keep their real faces for a viewer (${leaf(view.state)})`);
    });
}

function check(game: TableGame, rules: any, view: TableView, seat: number, table: any, snapshot: any): void {
    const state = leaf(view.state);
    if (table.solo || view.until) return;
    if (rules.who) {
        const [on, by] = [rules.who(table.snapshot.context, leaf(table.snapshot.value)), rules.who(view.context, state)];
        const seen = on === null ? null : (on + table.frame - seat + 2) % 2;
        if (seen !== view.turn || (by !== seen && game.id !== 'penalties')) fail(`${game.id}: seat ${seat} is told ${view.turn}, the table says ${seen}, its data ${by}`);
        return;
    }
    const own = rules.turns.some((t: any) => t.mine === state && t.mine !== t.theirs);
    if ((view.turn === 0) !== own && state !== 'opened') fail(`${game.id}: seat ${seat} is ${view.turn === 0 ? '' : 'not '}on turn in „${state}“`);
    if (!snapshot._nodes.length) fail(`${game.id}: no state ${JSON.stringify(view.state)}`);
    const real = rules.turn(table.snapshot.context, (seat - table.frame + game.seats) % game.seats);
    if (!rules.hide && !rules.view) {
        const a = JSON.stringify(view.context);
        const b = JSON.stringify(real);
        if (a !== b) fail(`${game.id}: seat ${seat} sees another game`);
        return;
    }
    // the hands of the others: no card where it really is, unless the player has seen it
    const hands = (c: any): any[][] => {
        const h = c.hands ?? c.table?.hands ?? c.hole ?? c.decks;
        return h ? (Array.isArray(h) ? h : Object.values(h)) : [];
    };
    const [mine, truth] = [hands(view.context), hands(real)];
    const over = (rules.over ?? ['over', 'gameOver', 'matchOver']).some((t: string) => snapshot.hasTag(t)) || snapshot.hasTag('handOver') || snapshot.hasTag('roundOver');
    if (over || game.id === 'war' || game.id === 'bridge') return;
    const self = Array.isArray(real.hands ?? real.hole) ? 0 : Object.keys(real.hands ?? real.table?.hands ?? {}).findIndex((k) => ['south', 'you', 'player'].includes(k));
    // a card that changed hands in front of the player (given away, taken from the open pile) is known
    const known = JSON.stringify([view.events, (view.context as any).lastSwap ?? null]);
    truth.forEach((hand, i) => {
        if (mine[i].length !== hand.length) fail(`${game.id}: a hand of ${hand.length} looks like ${mine[i].length}`);
        const same = hand.filter((card, k) => JSON.stringify(card) === JSON.stringify(mine[i][k]) && (i === self || !known.includes(JSON.stringify(card)))).length;
        if (i === self && same !== hand.length) fail(`${game.id}: the player's own hand is wrong`);
        if (i !== self && hand.length > 2 && same) fail(`${game.id}: ${same} of ${hand.length} hidden cards of another player are real (${state})`);
    });
}

async function main(): Promise<void> {
    // a game's id, or a part of them all („2/4“)
    const only = process.argv[2];
    const [part, parts] = /^\d+\/\d+$/.test(only ?? '') ? only.split('/').map(Number) : [];
    const list = Object.values(games).filter((g: any, i) => !only || (parts ? i % parts === part - 1 : g.id === only)) as (TableGame & { rules: any })[];
    const lines: string[] = [];
    let next = 0;
    await Promise.all(
        // they mostly wait for each other's timers
        range(4).map(async () => {
            while (next < list.length) {
                const game = list[next++];
                const started = Date.now();
                const full = await play(game, game.rules, game.seats);
                const alone = await play(game, game.rules, 1);
                for (let few = game.minSeats ?? game.seats; few < game.seats; few++) {
                    const party = await play(game, game.rules, few, true);
                    if (!party.ended || party.moves < 2) fail(`${game.id}: ${few} people alone did not finish (${party.views} views, ${party.moves} moves)`);
                }
                const listed = GAMES.find((g) => g.id === game.id);
                if (listed?.onlineMin !== game.minSeats) fail(`${game.id}: onlineMin in game.json is ${listed?.onlineMin}, minSeats ${game.minSeats}`);
                if (!full.ended) fail(`${game.id}: a table of people did not finish (${full.views} views, ${full.moves} moves)`);
                if (!alone.ended) fail(`${game.id}: a person with bots did not finish (${alone.views} views, ${alone.moves} moves)`);
                if (full.moves < 2) fail(`${game.id}: people made only ${full.moves} moves`);
                lines.push(`${game.id} ${full.moves}/${alone.moves} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
            }
        })
    );
    console.log(lines.join(', '));
    console.log(`${failed ? '✗' : '✓'} ${list.length} games at a table of the server, ${failed} failures`);
    process.exit(failed ? 1 : 0);
}
void main();
