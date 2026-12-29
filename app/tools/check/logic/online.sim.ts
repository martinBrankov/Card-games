/**
 * Every game whose rules are a machine, played at a table of the server by simulated people (`game/online`): a full
 * table of people who play random legal moves (chosen on their own screen's data, by the machine's guards), then one
 * person with bots. Checked: the game ends and says who won, everybody sees the same game from their side, exactly the
 * person on turn may play, and nobody gets a card they may not see. `node tools/check/logic.mjs online` plays all of them.
 */
import { TableServer } from '../../../src/game/online/TableServer';
import type { TableGame, TableView } from '../../../src/game/online/TableGame';
import type { MachineTable } from '../../../src/game/online/MachineTable';
import * as games from './online-games';

const PACE = 0.0004;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const pairs = (a: any[], b: any[]) => a.flatMap((x) => b.map((y) => [x, y]));
const shuffled = <T>(list: T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};

/** What a person may try in each game, from the data on their screen; the machine's guards choose the legal ones. */
const TRIES: Record<string, (c: any, state: string) => any[]> = {
    reversi: () => range(64).map((cell) => ({ type: 'PLAY', cell })),
    'connect-four': () => range(7).map((column) => ({ type: 'PLAY', column })),
    'tic-tac-toe': () => range(9).map((cell) => ({ type: 'PLAY', cell })),
    gomoku: () => range(225).map((cell) => ({ type: 'PLAY', cell })),
    go: (c) => (c.board.filter((v: number) => v).length > 45 || c.passed ? [{ type: 'PASS' }] : range(81).filter((p) => !c.board[p]).map((point) => ({ type: 'PLAY', point }))),
    dots: (c) => range(c.lines.length).map((line) => ({ type: 'DRAW', line })),
    mancala: () => range(6).map((pit) => ({ type: 'SOW', pit })),
    xiangqi: () => pairs(range(90), range(90)).map(([from, to]) => ({ type: 'MOVE', from, to })),
    halma: () => pairs(range(121), range(121)).map(([from, to]) => ({ type: 'MOVE', from, to })),
    shogi: () => pairs(range(81), range(81)).map(([from, to]) => ({ type: 'MOVE', move: { from, to, promote: false } })),
    ladders: (_, state) => state === 'choosing' ? range(100).map(i => ({ type: 'MOVE', square: i + 1 })) : [{ type: 'ROLL' }],
    dama: () => pairs(range(64), range(64)).map(([from, to]) => ({ type: 'MOVE', from, to })),
    morris: () => [...pairs([null, ...range(24)], range(24)).map(([from, to]) => ({ type: 'MOVE', from, to })), ...range(24).map((at) => ({ type: 'REMOVE', at }))],
    tabla: (c, state) =>
        state === 'playerMove'
            ? [{ type: 'COMMIT' }, ...pairs(['bar', ...range(26)], ['off', ...range(26)]).map(([from, to]) => ({ type: 'STEP', from, to }))]
            : [{ type: 'ROLL' }, { type: 'TAKE' }, ...(Math.random() < 0.1 ? [{ type: 'DOUBLE' }] : [])],
    santase: (c) => [...c.hands.player.map((card: any) => ({ type: 'PLAY', card })), { type: 'EXCHANGE_TRUMP' }, ...(Math.random() < 0.1 ? [{ type: 'CLOSE' }] : [])],
    dominoes: (c) => [...pairs(c.hands.player, ['left', 'right']).map(([t, end]) => ({ type: 'PLAY', id: `${t.a}${t.b}`, end })), { type: 'DRAW' }, { type: 'PASS' }],
    'word-board': (c) => [c.bag.length >= 7 && Math.random() < 0.4 ? { type: 'EXCHANGE' } : { type: 'PASS' }],
    estates: () => (Math.random() < 0.8 ? [{ type: 'ROLL', dice: [6, 6] }, { type: 'BUY' }] : [{ type: 'ROLL', dice: [6, 6] }, { type: 'SKIP' }]),
    rummy: (c) => (c.step === 'draw' ? [{ type: 'DRAW', from: 'stock' }, { type: 'DRAW', from: 'discard' }] : c.hands.you.flatMap((card: any) => [{ type: 'KNOCK', card }, { type: 'DISCARD', card }])),
    canasta: (c) => (c.table.step === 'draw' ? [{ type: 'DRAW_STOCK' }] : c.table.hands.you.map((card: any) => ({ type: 'DISCARD', id: card.id }))),
    hearts: (c, state) => (state === 'passing' ? [{ type: 'PASS', cards: shuffled(c.hands.south).slice(0, 3) }] : c.hands.south.map((card: any) => ({ type: 'PLAY', card }))),
    spades: (c) => [{ type: 'BID', tricks: 3 }, ...c.hands.south.map((card: any) => ({ type: 'PLAY', card }))],
    macao: (c) => [...c.table.hands.south.map((card: any) => ({ type: 'PLAY', card, choice: { suit: 'S', rank: '8' } })), { type: c.table.drawn ? 'PASS' : 'DRAW' }],
    bridge: (c) => [
        ...(c.calls.length < 4 ? [{ type: 'BID', call: { type: 'bid', level: 1, strain: 'H' } }] : []),
        { type: 'BID', call: { type: 'pass' } },
        ...['south', 'north'].flatMap((seat) => c.hands[seat].map((card: any) => ({ type: 'PLAY', seat, card }))),
    ],
    '358': (c) => [
        ...c.hands.south.flatMap((card: any) => [{ type: 'PLAY', card }, { type: 'GIVE', card }]),
        { type: 'TRUMP', trump: 'H' },
        { type: 'DISCARD', cards: shuffled(c.hands.south).slice(0, 4) },
    ],
    poker: () => [...['check', 'call', 'raise', 'bet', 'fold'].map((kind) => ({ type: 'BET', kind })), { type: 'DRAW', discard: [0, 1] }],
    svara: () => ['check', 'call', 'raise', 'bet', 'fold'].map((kind) => ({ type: 'BET', kind })),
    holdem: (c) => [{ type: 'CALL' }, { type: 'FOLD' }, { type: 'RAISE', to: c.stacks[0] + c.bets[0] }],
    omaha: (c) => [{ type: 'CALL' }, { type: 'FOLD' }, { type: 'RAISE', to: c.stacks[0] + c.bets[0] }, { type: 'RAISE', to: c.currentBet + c.minRaise }],
    ludo: () => [{ type: 'ROLL' }, ...range(4).map((piece) => ({ type: 'MOVE', piece }))],
    'black-peter': () => range(14).map((index) => ({ type: 'PICK', index })),
    runes: (c) => [...c.hands[0].map((card: any) => ({ type: 'PLAY', seat: 0, id: card.id })), { type: 'DRAW', seat: 0 }, { type: 'END_TURN', seat: 0 }],
    battleship: (c, state) => (state === 'placing' ? (c.placements[0] ? [{ type: 'START' }] : [{ type: 'RANDOMIZE' }]) : c.target === null ? range(100).map((cell) => ({ type: 'TARGET', cell })) : [{ type: 'FIRE' }]),
    billiards: () => [{ type: 'SHOOT', shot: { angle: Math.random() * 6.3, speed: 900 + Math.random() * 700 } }],
    snooker: () => [{ type: 'SHOOT', shot: { angle: Math.random() * 6.3, speed: 700 + Math.random() * 700, spin: { x: 0.3, y: 0.4 } } }],
    cannons: (c) => [Math.random() < 0.3 ? { type: 'MOVE', dir: 1 } : Math.random() < 0.5 ? { type: 'AIM', shot: { angle: 0.6 + Math.random() * 0.5, power: 0.6 + Math.random() * 0.4 } } : { type: 'FIRE' }],
    curling: (c) => (c.moving ? [] : [{ type: 'THROW', throw: { angle: (Math.random() - 0.5) * 0.1, speed: 200 + Math.random() * 30, turn: 1 } }]),
    penalties: (c) => [c.turn === 'shoot' ? { type: 'SHOOT', x: Math.random() * 6 - 3, y: 1, power: 0.6 } : { type: 'DIVE', x: Math.random() * 6 - 3, y: 1, start: 0.1 }],
};
/** Events that everybody agrees to. */
const SHARED = ['DONE', 'NEXT', 'NEXT_HAND', 'NEXT_ROUND', 'NEXT_GAME', 'CONFIRM', 'FLIP', 'WAR'];
/** A long game counts as played after so many views; one without a sign of life for so long is stuck, ms. */
const ENOUGH = 350;
const STUCK = 12_000;

const leaf = (v: any): string => (typeof v === 'string' ? v : leaf(Object.values(v)[0]));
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

function play(game: TableGame, rules: any, people: number): Promise<{ ended: boolean; views: number; moves: number }> {
    const server = new TableServer(game, { pace: PACE, turnMs: 60_000 / PACE, bots: () => ({ enabled: true, delay: 0 }) });
    const machine = rules.logic().definition;
    const clients: Client[] = [];
    let moves = 0;
    let table: any;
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
                        if (type === 'table:start') client.names = payload.names;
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
