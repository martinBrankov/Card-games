// The money of „Полет“ in the demo: the box of results that survives a crash (settlement-outbox.mjs) and the bets of a
// player between the game and the casino service (flight-wallet.mjs), with a pretended casino.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fake, folder, key, sleep, until } from './service.mjs';

/** What the casino answers now; the tests change it. */
let casino = () => ({});
const calls = [];
const { port } = await fake({ after: test.after }, (path, body) => (calls.push({ path, ...body }), casino(path, body)));
process.env.CASINO_PORT = port;
process.env.GAME_KEY = key('g');
process.env.SETTLEMENT_DB = join(mkdtempSync(join(tmpdir(), 'wallet-test-')), 'spool.sqlite');
const { settlementOutbox } = await import('../settlement-outbox.mjs');
const { flightWallet } = await import('../flight-wallet.mjs');
test.beforeEach(() => void calls.splice(0));

test('a result is kept until the casino takes it, also over a restart, and is sent once', async (t) => {
    const errors = t.mock.method(console, 'error', () => {});
    const file = join(folder(t), 'spool.sqlite');
    casino = () => ({ status: 503 });
    const box = settlementOutbox(file);
    await box('r1', { paid: 5 });
    assert.equal(calls.length, 1);
    box.close();
    casino = () => ({ ok: true });
    await sleep(600); // the wait after the first refusal
    const again = settlementOutbox(file);
    await until(() => calls.length >= 2);
    assert.deepEqual(calls.map((c) => c.paid), [5, 5]);
    await sleep(1200);
    assert.equal(calls.length, 2, 'not a third time');
    casino = () => ({ status: 409 });
    await again('r2', { paid: 7 });
    assert.throws(() => again('r2', { paid: 8 }), /Conflicting/, 'another result for the same round');
    await until(() => calls.length >= 3);
    await sleep(1200);
    assert.equal(calls.length, 3, 'a conflict waits for a person');
    assert.match(errors.mock.calls.at(-1).arguments.join(' '), /requires review r2/);
    again.close();
});

/** A player at a table of „Полет“, betting is open. */
function player(t, name) {
    const sent = [];
    let left = false;
    const wallet = flightWallet({ operator: 'X', player: name, pool: 'private:X', game: 'flight' }, (frame) => sent.push(frame));
    t.after(() => wallet.disconnect(() => undefined));
    const view = (more) => wallet.onFrame({ type: 'flight:view', payload: { room: 'a', round: 1, phase: 'betting', ms: 0, seats: [], ...more } });
    wallet.onFrame({ type: 'flight:join', payload: { you: 's1' } });
    view({});
    return {
        view,
        wallet,
        errors: () => sent.filter((f) => f.error).length,
        bet: (payload, id = 'q1') => wallet.before({ id, type: 'flight:bet', payload }),
        placed: () => wallet.onFrame({ type: 'flight:bet', replyTo: 'q1', payload: {} }),
        leave: () => wallet.disconnect(() => (left = true)),
        left: () => left,
    };
}
const closed = () => calls.filter((c) => c.path === '/close').map(({ action, paid }) => [action, paid]);

test('a bet: taken once, paid by the multiplier of the plane', async (t) => {
    casino = withRounds();
    const p = player(t, 'p1');
    assert.equal(await p.bet({ amount: 100 }), true);
    p.placed();
    assert.equal(await p.bet({ amount: 100 }, 'q2'), false, 'a second one for the same plane');
    p.view({ phase: 'flying', seats: [{ id: 's1', cashedAt: null, crashedAt: null }] });
    assert.deepEqual(closed(), []);
    p.view({ phase: 'flying', seats: [{ id: 's1', cashedAt: 1.857, crashedAt: null }] });
    p.view({ phase: 'crashed', seats: [{ id: 's1', cashedAt: 1.857, crashedAt: null }] });
    await until(() => closed().length > 0);
    await sleep(50);
    assert.deepEqual(closed(), [['settle', 185]], 'rounded down, once');
});

/** A casino that opens every round it is asked for, each with its own id. */
let round = 0;
function withRounds(wait = 0) {
    return async (path) => {
        if (path !== '/bet') return {};
        await sleep(wait);
        return { id: 'w' + ++round, status: 'open' };
    };
}

test('a crash pays nothing; a player who left keeps the seat until the end', async (t) => {
    casino = withRounds();
    const p = player(t, 'p2');
    await p.bet({ amount: 50 });
    p.placed();
    p.leave();
    assert.equal(p.left(), false, 'while a plane flies');
    p.view({ phase: 'crashed', seats: [{ id: 's1', cashedAt: null, crashedAt: 1.2 }] });
    await until(() => closed().length > 0);
    assert.deepEqual(closed(), [['settle', 0]]);
    assert.ok(p.left());
});

test('bets that are not allowed never reach the casino', async (t) => {
    casino = withRounds();
    const p = player(t, 'p3');
    const wrong = [{ amount: 15 }, { amount: -10 }, { amount: '10' }, {}, undefined, { amount: 10, slot: 3 }, { amount: 10, slot: 0.5 }, { amount: 10, round: 2 }, { amount: 10, auto: -1 }, { amount: 10, auto: 'x' }];
    for (const payload of wrong) assert.equal(await p.bet(payload), false, JSON.stringify(payload));
    p.view({ phase: 'flying' });
    assert.equal(await p.bet({ amount: 10 }), false, 'too late');
    assert.equal(calls.filter((c) => c.path === '/bet').length, 0);
    assert.equal(p.errors(), wrong.length + 1);
});

test('money goes back: the game refused, the round closed meanwhile, the bet was cancelled', async (t) => {
    casino = withRounds();
    const refused = player(t, 'p4');
    await refused.bet({ amount: 20 });
    refused.wallet.onFrame({ type: 'flight:bet', replyTo: 'q1', error: 'full' });
    const late = player(t, 'p5');
    const waiting = late.bet({ amount: 50 });
    late.view({ phase: 'flying' });
    assert.equal(await waiting, false);
    const cancelled = player(t, 'p6');
    await cancelled.bet({ amount: 100 });
    cancelled.placed();
    assert.equal(await cancelled.wallet.before({ id: 'c', type: 'flight:cancel', payload: { slot: 0, round: 1 } }), true);
    cancelled.wallet.onFrame({ type: 'flight:cancel', payload: { slot: 0, round: 1 } });
    await until(() => closed().length >= 3);
    assert.deepEqual(closed().sort(), [['refund', 100], ['refund', 20], ['refund', 50]]);
});

test('a bet the casino answers too late, or not at all, gives the money back; a refused one has nothing to give', async (t) => {
    casino = withRounds(2300);
    assert.equal(await player(t, 'p7').bet({ amount: 100 }), false);
    await until(() => closed().length > 0);
    assert.deepEqual(closed(), [['refund', 100]]);
    const [bet, refund] = ['/bet', '/close'].map((path) => calls.find((c) => c.path === path).reference);
    assert.equal(refund, bet, 'for the same bet');
    calls.splice(0);
    casino = (path) => (path === '/bet' ? { id: 'w', status: 'pending' } : {});
    assert.equal(await player(t, 'p8').bet({ amount: 50 }), false);
    await until(() => closed().length > 0);
    assert.deepEqual(closed(), [['refund', 50]]);
    calls.splice(0);
    casino = (path) => (path === '/bet' ? { id: 'w', status: 'rejected' } : {});
    assert.equal(await player(t, 'p9').bet({ amount: 50 }), false);
    await sleep(100);
    assert.deepEqual(closed(), []);
});
