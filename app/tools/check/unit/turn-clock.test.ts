/** The time for a move on the player's screen (core/net/TurnClock) and what the servers say about it. */
import { page, type FakeElement } from './dom';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { BehaviorSubject, Subject, filter, map } from 'rxjs';
import { OnlineTable } from '../../../src/core/net/OnlineTable';
import { TurnClock, readTurn } from '../../../src/core/net/TurnClock';
import type { GameNetwork, WireMessage } from '../../../src/game/base/GameNetwork';
import { ChessServer } from '../../../src/game/chess/server';
import { BelotServer } from '../../../src/game/belot/server';
import { online as airHockey } from '../../../src/game/air-hockey/online';
import { online as ticTacToe } from '../../../src/game/tic-tac-toe/online';
import { TableServer } from '../../../src/game/online/TableServer';
import { sleep, until } from './app';

/** „Твой ход 24 сек.“, or null while no clock is on the page. */
function shown(): string | null {
    const node = page.document.body.children.filter((c: FakeElement) => c.classList.contains('turn-clock')).at(-1);
    return node ? node.children[0].children.map((c: FakeElement) => c.textContent).join(' ') : null;
}

function table(t: TestContext) {
    page.document.body.children = [];
    const received$ = new Subject<WireMessage>();
    const network = {
        state$: new BehaviorSubject('open'), received$, connect: async () => undefined, send() {}, destroy() {},
        messages: (type: string) => received$.pipe(filter((m) => m.type === type), map((m) => m.payload)),
    } as unknown as GameNetwork;
    const online = new OnlineTable(network, { again() {}, leave() {} }, 3);
    t.after(() => online.destroy());
    let n = 0;
    const say = (type: string, payload: object = {}) => received$.next({ type, payload, ts: 0 });
    const view = (payload: object) => say('table:view', { state: 'x', context: {}, events: [], n: ++n, ...payload });
    say('table:start', { players: [{ name: 'Аз', bot: false }, { name: 'Мария', bot: false }, { name: 'Бот Иво', bot: true }], names: [], n: ++n });
    return { online, say, view };
}

test('the clock is there for the whole move: own, another person\'s, not a plain bot\'s', (t) => {
    const { view, say } = table(t);
    view({ turn: 0, clock: 30_000 });
    assert.equal(shown(), 'Твой ход 30 сек.');
    view({ turn: 1, clock: 12_000 });
    assert.equal(shown(), 'Ход на Мария 12 сек.');
    view({ turn: 2, clock: 30_000 });
    assert.equal(shown(), null);
    view({ turn: null, clock: 90_000 });
    assert.equal(shown(), 'Остават 90 сек.');
    view({ turn: null, clock: 80_000, waiting: true });
    assert.equal(shown(), null);
    view({ turn: null, clock: 9_000, idle: true });
    assert.equal(shown(), 'Докосни екрана 9 сек.');
    view({ turn: 0, clock: 30_000 });
    say('match:left', {});
    assert.equal(shown(), null, 'nobody\'s time runs while the player decides about a bot');
    view({ turn: 0, clock: 30_000 });
    say('table:closed', { reason: 'over' });
    assert.equal(shown(), null);
});

test('a change that waits for an animation keeps the time from its arrival; after a lost connection the server says it', async (t) => {
    const { online, view, say } = table(t);
    view({ turn: 1, clock: 20_000, until: 'SHOWN' });
    view({ turn: 0, clock: 10_050 });
    await sleep(120);
    assert.match(shown()!, /^Ход на Мария/);
    online.send({ type: 'SHOWN' });
    assert.equal(shown(), 'Твой ход 10 сек.');
    say('table:clock', { left: 4_000 });
    assert.equal(shown(), 'Твой ход 4 сек.');
});

test('the seconds go down by themselves', async (t) => {
    page.document.body.children = [];
    const clock = new TurnClock();
    t.after(() => clock.show(null));
    clock.show({ own: true, label: 'Твой ход', until: Date.now() + 1_150 });
    assert.equal(shown(), 'Твой ход 2 сек.');
    await until(() => shown() === 'Твой ход 1 сек.');
    await until(() => shown() === 'Твой ход 0 сек.');
});

/** Two people at a server; what each got. */
function two(server: { connect(peer: any, identity: any): any }, join: string, count = 2) {
    return Array.from({ length: count }, (_, i) => {
        const frames: WireMessage[] = [];
        const session = server.connect({ send: (m: WireMessage) => frames.push(m) }, { operator: 'o', player: 'p' + i, name: 'Играч ' + i });
        session.receive({ type: join, ts: 0 });
        return { frames, session, last: (type: string): any => frames.filter((f) => f.type === type).at(-1)?.payload };
    });
}

test('chess and Belot: both sides read the same turn, about 30 s', (t) => {
    const chess = new ChessServer({ private: true });
    const belot = new BelotServer({ private: true });
    t.after(() => { chess.dispose(); belot.dispose(); });
    for (const [type, players] of [['chess:view', two(chess, 'chess:join')], ['belot:view', two(belot, 'belot:join', 4)]] as const) {
        const turns = players.map((p) => readTurn(type, p.last(type))!);
        assert.equal(turns.filter((turn) => turn.own).length, 1, type);
        for (const turn of turns) {
            const left = turn.until - Date.now();
            assert.ok(left > 29_000 && left <= 30_000, `${type} ${left}`);
            assert.match(turn.label, turn.own ? /^Твой ход$/ : /^Ход на Играч \d$/);
        }
    }
    assert.equal(readTurn('chess:view', { context: { position: { turn: 'w' }, rules: { playerColor: 'b' } }, opponentBot: 'Алекс' }), null);
    assert.equal(readTurn('match:found', {}), undefined);
});

test('common tables: whoever is back hears how much is left, and a bot-player\'s turn has a clock like a person\'s', async (t) => {
    const server = new TableServer(ticTacToe, { private: true });
    const withBot = new TableServer(ticTacToe, { private: true, privateBots: 1, pace: 0.2, random: () => 0 });
    t.after(() => { server.dispose(); withBot.dispose(); });
    const [a] = two(server, 'table:join');
    const { n } = a.last('table:view');
    await sleep(30);
    a.session.receive({ type: 'table:join', payload: { resume: n }, ts: 0 });
    const { left } = a.last('table:clock');
    assert.ok(left > 29_000 && left < 30_000, String(left));
    const [b] = two(withBot, 'table:join', 1);
    const cell = () => b.last('table:view').context.cells?.findIndex((c: unknown) => !c) ?? 0;
    await until(() => b.last('table:view').turn === 0);
    b.session.receive({ type: 'table:event', payload: { event: { type: 'PLAY', cell: Math.max(0, cell()) } }, ts: 0 });
    await until(() => b.frames.some((f) => f.type === 'table:view' && (f.payload as any).turn === 1));
    const turn = b.frames.map((f) => f.payload as any).find((p) => p?.turn === 1);
    assert.ok(turn.clock > 5_000 && turn.clock <= 6_000, String(turn.clock));
});

test('a game without turns: the time shows once half of it is gone without a touch', async (t) => {
    const server = new TableServer(airHockey, { private: true, turnMs: 400 });
    t.after(() => server.dispose());
    const [a] = two(server, 'table:join');
    assert.equal(a.last('table:view').idle, undefined);
    await until(() => a.last('table:view').idle);
    assert.ok(a.last('table:view').clock <= 200);
});
