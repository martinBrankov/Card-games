/** What every online game does around its rules (game/online/meeting): meeting, time for a move, leaving, coming back. */
import './dom';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { ServerSession, WireMessage } from '../../../src/game/base/GameNetwork';
import { ChessServer } from '../../../src/game/chess/server';
import type { Outcome } from '../../../src/game/online/meeting';
import { TableServer } from '../../../src/game/online/TableServer';
import { online as ludoOnline } from '../../../src/game/ludo/online';
import { online as ticTacToeOnline } from '../../../src/game/tic-tac-toe/online';
import { sleep, until } from './app';

/** One connection; it accepts whoever is found unless told not to. */
class Client {
    readonly frames: WireMessage[] = [];
    readonly session: ServerSession;
    accepts: boolean | null = true;

    constructor(server: TableServer | ChessServer, readonly name: string) {
        const peer = {
            send: (frame: WireMessage) => {
                this.frames.push(frame);
                if (frame.type === 'match:found' && this.accepts !== null) this.send('match:answer', { yes: this.accepts });
            },
        };
        this.session = server.connect(peer, { operator: 'o', player: name, name });
        this.send(server instanceof ChessServer ? 'chess:join' : 'table:join');
    }
    send(type: string, payload?: object): void {
        this.session?.receive({ type, payload, ts: 0 });
    }
    last(type: string): any {
        return this.frames.filter((f) => f.type === type).at(-1)?.payload;
    }
}
const idOf = (...names: string[]) => names.map((name) => JSON.stringify(['o', name]));

function tables(t: TestContext, game: typeof ludoOnline, turnMs: number, pace: number, names: string[]) {
    const server = new TableServer(game, { turnMs, pace, bots: () => ({ enabled: false, delay: 0 }) });
    t.after(() => server.dispose());
    const outcomes: Outcome[] = [];
    const quits: [string, string][] = [];
    server.onOutcome = (outcome) => outcomes.push(outcome);
    server.onQuit = (id, how) => quits.push([id, how]);
    return { server, outcomes, quits, clients: names.map((name) => new Client(server, name)) };
}

test('common table: too slow loses, the other one has won and gets no answer in time = away as the winner', async (t) => {
    const { outcomes, quits, clients } = tables(t, ticTacToeOnline, 80, 0.01, ['a', 'b']);
    await until(() => clients.some((c) => c.last('match:left')));
    const winner = clients.find((c) => c.last('match:left'))!;
    const loser = clients.find((c) => c !== winner)!;
    assert.deepEqual([winner.last('match:left').won, winner.last('match:left').why], [true, 'time']);
    assert.deepEqual(loser.last('table:closed'), { reason: 'time' });
    assert.deepEqual([outcomes[0].won, outcomes[0].lost], [idOf(winner.name), idOf(loser.name)]);
    assert.deepEqual(quits, []);
    await until(() => winner.last('table:closed'));
    assert.deepEqual(winner.last('table:closed'), { reason: 'won' });
    assert.equal(outcomes.length, 1);
});

test('common table: a lost connection is counted once, the seat waits, a new page gets the game as it is', async (t) => {
    const { server, quits, clients: [a, b] } = tables(t, ticTacToeOnline, 60_000, 0.01, ['a', 'b']);
    a.session.close();
    assert.deepEqual(b.last('match:away'), { name: 'a' });
    await until(() => quits.length > 0);
    assert.deepEqual(quits, [[idOf('a')[0], 'drop']]);
    assert.deepEqual(server.openTable({ operator: 'o', player: 'a' })!.opponents, ['b']);
    const again = new Client(server, 'a');
    assert.ok(again.last('table:view').context, 'the whole game');
    assert.equal(again.last('match:play').on, true);
    assert.ok(b.last('match:back'));
});

test('a table for four: one who leaves loses while the rest play on', async (t) => {
    const { server, outcomes, clients: [a, b, c] } = tables(t, ludoOnline, 60_000, 1, ['a', 'b', 'c']);
    const d = new Client(server, 'd');
    assert.ok(d.last('table:start'));
    d.send('match:leave');
    assert.deepEqual(outcomes, [{ won: [], lost: idOf('d'), drew: [], against: outcomes[0].against }]);
    assert.equal(outcomes[0].against!.length, 3);
    assert.equal(a.last('match:left'), undefined, 'three people still play');
    b.send('match:leave');
    c.send('match:leave');
    assert.deepEqual(outcomes.at(-1)!.won, idOf('a'), 'the last one has won');
    assert.equal(a.last('match:left').won, true);
    a.send('match:bot', { yes: true });
    await sleep(5);
    assert.equal(a.last('table:closed'), undefined, 'the game goes on with bots');
});

test('nobody meets the same player again at once', (t) => {
    const { server, clients: [a] } = tables(t, ticTacToeOnline, 60_000, 1, ['a']);
    a.accepts = null;
    const b = new Client(server, 'b');
    a.send('match:answer', { yes: false });
    assert.deepEqual([a.last('match:off').own, b.last('match:off').own], [true, false]);
    assert.equal(server.waitingCount, 2, 'they do not get each other again');
    a.accepts = true;
    const c = new Client(server, 'c');
    assert.equal(b.last('table:start').players[1].name, 'c', 'who was refused comes first');
    assert.ok(c.last('table:start') && !a.last('table:start'));
});

test('chess: 30 s for a move, leaving is a loss, and a bot takes the seat of who left', async (t) => {
    const server = new ChessServer({ pace: 1 });
    t.after(() => server.dispose?.());
    const results: any[] = [];
    const quits: any[] = [];
    const bots: any[] = [];
    server.onResult = (result) => results.push(result);
    server.onQuit = (id, how) => quits.push([id, how]);
    server.onBotSeat = (bot) => bots.push(bot);
    const [a, b] = ['a', 'b'].map((name) => new Client(server, name));
    assert.equal(a.last('chess:view').context.rules.time, 30_000);
    const open = [a, b].map((c) => server.openTable({ operator: 'o', player: c.name })!.left);
    assert.equal(open.filter((left) => left === null).length, 1, 'only one is on turn');
    a.send('match:leave');
    assert.equal(results.length, 1);
    assert.equal(results[0].winner, results[0].white === JSON.stringify(['o', 'b', null]) ? 'w' : 'b');
    assert.deepEqual(quits.map(([, how]) => how), ['leave']);
    assert.equal(b.last('match:left').won, true);
    b.send('match:bot', { yes: true });
    assert.equal(bots.length, 1);
    assert.equal(b.last('chess:view').context.result, null);
    b.send('chess:resign', { revision: b.last('chess:view').revision });
    assert.ok(b.last('chess:view').context.result);
    assert.equal(results.length, 1, 'the game was won already');
});

test('a page opened anew gets the table as it is, without the announcements before it', (t) => {
    const { server, clients: [a, b] } = tables(t, ticTacToeOnline, 60_000, 1, ['a', 'b']);
    const before = a.frames.length;
    a.session.close();
    const again = new Client(server, 'a');
    assert.ok(a.frames.length === before && !b.last('match:left'), 'the seat is kept');
    const views = again.frames.filter((f) => f.type === 'table:view').map((f) => f.payload as { whole?: boolean; events?: unknown[] });
    assert.equal(views.length, 1);
    assert.equal(views[0].whole, true);
    assert.deepEqual(views[0].events ?? [], []);
});

test('bot-players of the platform meet people like people: profile, record, results, and free again afterwards', async (t) => {
    const { server, outcomes, quits, clients: [a] } = tables(t, ludoOnline, 60_000, 0.01, ['a']);
    const record = { rating: 1300, wins: 5, losses: 2, leaves: 1, drops: 0 };
    const personas = ['x', 'y', 'z'].map((id) => ({ id, name: 'Име ' + id, record }));
    let free = 0;
    assert.equal(server.seatPlayers(personas.slice(1), () => free++), false, 'they take exactly the free seats');
    a.accepts = false;
    assert.equal(server.seatPlayers(personas, () => free++), true);
    assert.deepEqual(a.last('match:found').players[0], { name: 'Име x', record });
    assert.equal(a.last('match:off').own, true);
    assert.deepEqual([free, server.waitingIds, server.avoids(idOf('a')[0], JSON.stringify(['', 'x']))], [1, idOf('a'), true]);
    a.accepts = true;
    server.seatPlayers(personas, () => free++);
    assert.equal(a.last('table:start'), undefined, 'they look at the player first');
    await until(() => a.last('table:start'));
    assert.deepEqual(a.last('table:start').players.map((p: any) => p.bot), [false, false, false, false]);
    assert.equal(server.openTable({ operator: 'o', player: 'a' })!.opponents.length, 3);
    assert.equal(free, 1);
    a.send('match:leave');
    assert.deepEqual([outcomes[0].lost, outcomes[0].against!.length], [idOf('a'), 3]);
    assert.deepEqual([quits, free, server.roomCount], [[[idOf('a')[0], 'leave']], 2, 0]);
});

test('whoever waits sees the others come one by one', (t) => {
    const { clients: [a, b, c] } = tables(t, ludoOnline, 60_000, 1, ['a', 'b', 'c']);
    const seen = (client: Client) => client.frames.filter((f) => f.type === 'match:waiting').map((f) => (f.payload as any).players.map((p: { name: string }) => p.name).join());
    assert.deepEqual(seen(a), ['', 'b', 'b,c']);
    assert.equal(a.last('match:waiting').of, 4);
    b.send('match:leave');
    assert.deepEqual([seen(a).at(-1), seen(c).at(-1)], ['c', 'a']);
    const chess = new ChessServer();
    t.after(() => chess.dispose());
    assert.deepEqual(new Client(chess, 'x').last('match:waiting').players, []);
});

test('away to the lobby before the game has begun: no loss, not counted as left or disconnected', async (t) => {
    const tablesServer = new TableServer(ticTacToeOnline, { bots: () => ({ enabled: false, delay: 0 }) });
    const chess = new ChessServer({ pace: 0.01 });
    t.after(() => { tablesServer.dispose(); chess.dispose(); });
    const counted: unknown[] = [];
    tablesServer.onOutcome = (outcome) => counted.push(outcome);
    chess.onResult = (result) => counted.push(result);
    for (const server of [tablesServer, chess]) {
        server.onQuit = (...quit) => counted.push(quit);
        const frames: Record<string, WireMessage[]> = { a: [], b: [] };
        const [a, b] = ['a', 'b'].map((name) => server.connect({ send: (frame) => frames[name].push(frame) }, { operator: 'o', player: name, name }));
        const has = (name: string, type: string) => frames[name].some((frame) => frame.type === type);
        for (const session of [a, b]) session.receive({ type: server === chess ? 'chess:join' : 'table:join', ts: 0 });
        assert.ok(has('a', 'match:found') && has('b', 'match:found'));
        b.receive({ type: 'match:answer', payload: { yes: true }, ts: 0 });
        b.receive({ type: 'match:leave', ts: 0 });
        b.close();
        assert.ok(has('a', 'match:off'), 'the other one looks on');
        assert.equal(server.openTable({ operator: 'o', player: 'b' }), null);
    }
    await sleep(100); // longer than a lost connection waits to be counted
    assert.deepEqual(counted, []);
});

test('the time ran out: the opponent may give the same time again and again; a no or no answer is a loss', async (t) => {
    const { outcomes, clients } = tables(t, ticTacToeOnline, 8_000, 0.01, ['a', 'b']);
    const asks = (c: Client) => c.frames.filter((f) => f.type === 'match:late' && !(f.payload as any).own).length;
    await until(() => clients.some(asks));
    const other = clients.find(asks)!;
    const late = clients.find((c) => c !== other)!;
    assert.deepEqual([late.last('match:late').own, other.last('match:late').name], [true, late.name]);
    for (const times of [1, 2]) {
        await until(() => asks(other) === times);
        other.send('match:more', { yes: true });
        assert.deepEqual(late.last('match:more'), { name: late.name, own: true, yes: true });
        assert.ok(late.last('table:view').clock > 60, 'the whole time again');
        assert.equal(outcomes.length, 0);
    }
    await until(() => asks(other) === 3);
    other.send('match:more', { yes: false });
    assert.deepEqual([late.last('table:closed'), outcomes[0].lost], [{ reason: 'time' }, idOf(late.name)]);
    assert.equal(other.last('match:left').why, 'time');
});

test('more time at a table for four: everybody has to agree, who leaves meanwhile is not waited for', async (t) => {
    const { outcomes, clients } = tables(t, ludoOnline, 20_000, 0.01, ['a', 'b', 'c', 'd']);
    const own = (c: Client) => c.last('match:late')?.own;
    await until(() => clients.some(own));
    const late = clients.find(own)!;
    const [x, y, z] = clients.filter((c) => c !== late);
    x.send('match:more', { yes: true });
    late.send('match:more', { yes: true });
    assert.equal(late.last('match:more'), undefined, 'nobody gives time to themselves');
    y.send('match:leave');
    assert.equal(late.last('match:more'), undefined);
    z.send('match:more', { yes: true });
    assert.equal(late.last('match:more').yes, true);
    assert.deepEqual(outcomes.map((o) => o.lost), [idOf(y.name)]);
    assert.ok(late.last('table:view').clock > 100, 'the game goes on');
    await until(() => clients.filter((c) => c.frames.filter((f) => f.type === 'match:late').length > 1).length === 3);
    late.send('match:leave');
    assert.equal(z.last('match:more').yes, false, 'the question goes away');
    assert.equal(outcomes.at(-1)!.lost[0], idOf(late.name)[0]);
});

test('bot-players sometimes give more time and sometimes not', async (t) => {
    const answers = new Set<boolean>();
    for (let i = 0; i < 40 && answers.size < 2; i++) {
        const { server, clients: [a] } = tables(t, ticTacToeOnline, 2_000, 0.004, ['a']);
        server.seatPlayers([{ id: 'x', name: 'Х' }], () => undefined);
        await until(() => a.last('match:more') || a.last('table:closed') || a.last('match:left'));
        if (a.last('match:more')) answers.add(a.last('match:more').yes);
        server.dispose();
    }
    assert.equal(answers.size, 2);
});

test('chess: more time from the opponent fills the clocks again; without an answer the game is lost on time', async (t) => {
    const server = new ChessServer({ pace: 0.004 });
    t.after(() => server.dispose());
    const results: any[] = [];
    server.onResult = (result) => results.push(result);
    const both = ['a', 'b'].map((name) => new Client(server, name));
    await until(() => both.every((c) => c.last('match:late')));
    const black = both.find((c) => !c.last('match:late').own)!;
    black.send('match:more', { yes: true });
    const view = black.last('chess:view');
    assert.deepEqual([view.context.result, view.context.clocks.w, results.length], [null, 120, 0]);
    await until(() => results.length > 0);
    assert.deepEqual([results[0].winner, results[0].reason], ['b', 'timeout']);
    assert.equal(black.last('match:more').yes, false);
});
