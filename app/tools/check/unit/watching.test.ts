/** Watching an online game (game/online/watching): the links, what a viewer gets, and the texts of their page. */
import './dom';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { ServerPeer, ServerSession, WireMessage } from '../../../src/game/base/GameNetwork';
import { forViewer } from '../../../src/game/base/viewerTexts';
import { BelotServer } from '../../../src/game/belot/server';
import { ChessServer } from '../../../src/game/chess/server';
import { online as battleshipOnline } from '../../../src/game/battleship/online';
import { online as heartsOnline } from '../../../src/game/hearts/online';
import { online as ticTacToeOnline } from '../../../src/game/tic-tac-toe/online';
import { TableServer } from '../../../src/game/online/TableServer';
import { VIEWERS } from '../../../src/game/online/watching';
import { ViewQueue, arrive } from '../../../src/core/net/ViewQueue';
import { readTurn, tableTurn } from '../../../src/core/net/TurnClock';
import { until } from './app';

type Engine = (TableServer | ChessServer | BelotServer) & { watch(code: string, peer: ServerPeer): { close(): void } | null };
class Frames {
    readonly frames: WireMessage[] = [];
    readonly send = (frame: WireMessage) => void this.frames.push(frame);
    last(type: string): any {
        return this.frames.filter((f) => f.type === type).at(-1)?.payload;
    }
    count(type: string): number {
        return this.frames.filter((f) => f.type === type).length;
    }
}
class Player extends Frames {
    readonly session: ServerSession;
    constructor(server: Engine, readonly name: string, kind: string) {
        super();
        this.session = server.connect({ send: (frame) => { this.send(frame); if (frame.type === 'match:found') this.say('match:answer', { yes: true }); } }, { operator: 'o', player: name, name } as never);
        this.say(kind + ':join');
    }
    say(type: string, payload?: object): void {
        this.session?.receive({ type, payload, id: '1', ts: 0 });
    }
}
function sit(t: TestContext, server: Engine, kind: string, names: string[]) {
    t.after(() => server.dispose());
    const players = names.map((name) => new Player(server, name, kind));
    const share = (player: Player): string => {
        player.say('watch:share');
        return player.last('watch:shared').code;
    };
    const watch = (code: string) => {
        const viewer = new Frames();
        return { viewer, show: server.watch(code, viewer) };
    };
    return { players, share, watch };
}

test('a link shows the table as it is and every change after that; the players hear how many watch', async (t) => {
    const server = new TableServer(ticTacToeOnline, { pace: 0.01, turnMs: 6_000_000 });
    const { players: [ana, boris], share, watch } = sit(t, server, 'table', ['Ана', 'Борис']);
    const code = share(ana);
    assert.equal(share(ana), code, 'the same link when asked again');
    assert.deepEqual(boris.last('watch:shared'), { viewers: 0, code: undefined }, 'the other one hears of it, without the link');
    const { viewer, show } = watch(code);
    assert.deepEqual(viewer.last('table:start').players, [{ name: 'Ана', bot: false }, { name: 'Борис', bot: false }]);
    assert.equal(viewer.last('table:view').whole, true);
    assert.deepEqual([ana.last('watch:shared').viewers, boris.last('watch:shared').viewers], [1, 1]);
    const onTurn = ana.last('table:view').turn === 0 ? ana : boris;
    onTurn.say('table:event', { event: { type: 'PLAY', cell: 4 } });
    await until(() => viewer.count('table:view') > 1);
    assert.ok(viewer.last('table:view').context.board[4]);
    show!.close();
    show!.close();
    assert.equal(boris.last('watch:shared').viewers, 0);
    // a page that opens anew learns that its table is shared
    const again = new Player(server, 'Ана', 'table');
    assert.deepEqual(again.last('watch:shared'), { viewers: 0, code });
});

test('a link has room for so many; it ends by „Спри“ and with the table', (t) => {
    const server = new TableServer(ticTacToeOnline, { pace: 0.01, turnMs: 6_000_000 });
    const { players: [ana, boris], share, watch } = sit(t, server, 'table', ['Ана', 'Борис']);
    assert.equal(server.watch('11111111-2222-4333-8444-555555555555', new Frames()), null);
    const code = share(ana);
    const viewers = Array.from({ length: VIEWERS }, () => watch(code).viewer);
    assert.deepEqual(watch(code).viewer.last('watch:over'), { reason: 'full' });
    const others = watch(share(boris)).viewer;
    ana.say('watch:stop');
    assert.ok(viewers.every((v) => v.last('watch:over').reason === 'ended'));
    assert.equal(server.watch(code, new Frames()), null);
    assert.equal(others.last('watch:over'), undefined, 'the link of the other player goes on');
    assert.deepEqual(ana.last('watch:shared'), { viewers: 1, code: undefined });
    ana.say('match:leave');
    boris.say('match:leave');
    assert.deepEqual(others.last('watch:over'), { reason: 'ended' });
});

test('hearts: neither the cards in a hand nor those passed on reach a viewer', async (t) => {
    const server = new TableServer(heartsOnline, { pace: 0.001, turnMs: 60_000_000 });
    const { players, share, watch } = sit(t, server, 'table', ['Ана', 'Борис', 'Вера', 'Георги']);
    const { viewer } = watch(share(players[0]));
    await until(() => players.every((p) => p.last('table:view').context.phase !== 'dealing' && JSON.stringify(p.last('table:view').state).includes('passing')));
    for (const player of players) {
        const { context } = player.last('table:view');
        player.say('table:event', { event: { type: 'PASS', cards: context.hands.south.slice(0, 3) } });
    }
    await until(() => viewer.frames.some((f) => (f.payload as any)?.events?.some((e: any) => e.type === 'passed')));
    const passed = viewer.frames.flatMap((f) => (f.payload as any)?.events ?? []).find((e: any) => e.type === 'passed');
    assert.ok([...passed.given, ...passed.received, ...Object.values(passed.hands).flat()].every((card: any) => card.hidden), 'every card is face down');
    const own = players[0].last('table:view').context.hands.south;
    const seen = viewer.last('table:view').context.hands.south;
    assert.equal(seen.length, own.length);
    assert.ok(seen.every((card: any) => card.hidden));
});

test('battleship: each player has their own fleet and shoots at the other one; a viewer sees neither', async (t) => {
    const server = new TableServer(battleshipOnline, { pace: 0.001, turnMs: 60_000_000 });
    const { players, share, watch } = sit(t, server, 'table', ['Ана', 'Борис']);
    const { viewer } = watch(share(players[0]));
    for (const player of players) player.say('table:event', { event: { type: 'RANDOMIZE' } });
    const fleet = (view: any) => JSON.stringify(view.context.placements);
    await until(() => players.every((p) => p.last('table:view').context.placements[0]));
    const own = players.map((p) => fleet(p.last('table:view')));
    for (const player of players) player.say('table:event', { event: { type: 'START' } });
    const started = (one: Frames) => /Turn/.test(JSON.stringify(one.last('table:view').state));
    await until(() => players.every(started) && started(viewer));
    assert.deepEqual(players.map((p) => fleet(p.last('table:view'))), own, 'everybody keeps the fleet they placed');
    const hidden = (ships: any[]) => ships.every((ship) => ship.row < 0);
    assert.ok(players.every((p) => hidden(p.last('table:view').context.botShips)));
    const seen = viewer.last('table:view').context;
    assert.ok(hidden(seen.placements) && hidden(seen.botShips));
    const shooter = players.find((p) => p.last('table:view').turn === 0)!;
    const target = players.find((p) => p !== shooter)!;
    shooter.say('table:event', { event: { type: 'TARGET', cell: 7 } });
    shooter.say('table:event', { event: { type: 'FIRE' } });
    await until(() => Boolean(shooter.last('table:view').context.shotsAtBot[7]));
    assert.ok(target.frames.some((f) => (f.payload as any)?.context?.shotsAtPlayer?.[7]) || target.last('table:view').context.incoming === 7);
    assert.ok(!target.last('table:view').context.shotsAtBot[7]);
});

test('chess: the board from the side of who shared it, by name, without offers', (t) => {
    const server = new ChessServer();
    const { players, share, watch } = sit(t, server, 'chess', ['Ана', 'Борис']);
    const white = players.find((p) => p.last('chess:view').context.rules.playerColor === 'w')!;
    const black = players.find((p) => p !== white)!;
    const { viewer } = watch(share(black));
    const view = viewer.last('chess:view');
    assert.deepEqual([view.watching, view.opponentName, view.context.rules.playerColor], [black.name, white.name, 'b']);
    white.say('chess:draw', { revision: white.last('chess:view').revision });
    assert.ok(black.last('chess:view').offer);
    assert.equal(viewer.last('chess:view').offer, undefined);
    white.say('chess:resign', { revision: white.last('chess:view').revision });
    assert.equal(viewer.last('chess:view').context.result.winner, 'b');
});

test('Belot: a viewer knows how many cards each hand has, never which', (t) => {
    const server = new BelotServer({ meetPace: 1 });
    const { players, share, watch } = sit(t, server, 'belot', ['Ана', 'Борис', 'Вера', 'Георги']);
    const { viewer } = watch(share(players[1]));
    const view = viewer.last('belot:view');
    assert.deepEqual([view.hand, view.watched, view.playable, view.bids], [[], players[1].last('belot:view').hand.length, [], []]);
    assert.deepEqual(view.names, { south: 'Борис', east: 'Вера', north: 'Георги', west: 'Ана' });
    const cards = players.flatMap((p) => p.last('belot:view').hand.map((c: object) => JSON.stringify(c)));
    assert.ok(!cards.some((card) => JSON.stringify(viewer.frames).includes(card)));
});

test('the lines for „you“ are said about the player who is watched', () => {
    const lines: [string, string][] = [
        ['Твой ход', 'Ход на Иво'], ['ТИ', 'ИВО'], ['Ти', 'Иво'], ['Вие', 'Иво'], ['Победа!', 'Иво печели!'], ['Печелиш мача!', 'Иво печели мача!'],
        ['Избери карта', 'Ход на Иво'], ['Георги мисли', 'Георги мисли'], ['Мариаш', 'Мариаш'], ['12 : 7', '12 : 7'],
    ];
    for (const [text, said] of lines) assert.equal(forViewer(text, 'Иво'), said);
});

test('a change that waits for an animation holds those after it, not longer than it says', async () => {
    const shown: string[] = [];
    const queue = new ViewQueue(({ view }) => shown.push(String(view.state)));
    const view = (state: string, more = {}) => arrive({ state, context: {}, events: [], turn: null, ...more });
    queue.take(view('a', { until: 'DONE' }));
    queue.take(view('b'));
    queue.take(view('c', { pass: true }));
    assert.deepEqual(shown, ['a', 'c']);
    assert.equal(queue.done('OTHER'), false);
    assert.equal(queue.done('DONE'), true);
    assert.deepEqual(shown, ['a', 'c', 'b']);
    queue.take(view('d', { until: 'DONE', hold: 20 }));
    queue.take(view('e'));
    await until(() => shown.includes('e'));
    assert.deepEqual(shown, ['a', 'c', 'b', 'd', 'e']);
});

test('the time for a move is said with the name of whoever plays', () => {
    const players = [{ name: 'Ана', bot: false }, { name: 'Борис', bot: false }];
    const label = (turn: number | null) => tableTurn({ state: '', context: {}, events: [], turn, clock: 9_000 }, 0, players, true);
    assert.deepEqual([label(0), label(1)], [{ seat: 0, name: 'Ана', own: false, label: 'Ход на Ана', until: 0 }, { seat: 1, name: 'Борис', own: false, label: 'Ход на Борис', until: 0 }]);
    const context = { position: { turn: 'w' }, rules: { playerColor: 'w' }, clocks: { w: 9_000 }, turnStartedAt: 0 };
    const chess = readTurn('chess:view', { context, now: 0, watching: 'Ана', opponentName: 'Борис' })!;
    assert.deepEqual([chess.own, chess.label], [false, 'Ход на Ана']);
});
