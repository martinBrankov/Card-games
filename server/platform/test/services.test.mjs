// The small services and what they share, each as its own process with pretended neighbours: requests and refusals,
// addresses of the games, tickets and sessions, the providers' callbacks, the wallet of the demo, the replay.
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { repoFile } from '../files.mjs';
import { engineRegistry, launchUrl, processes, socketUrl } from '../games.mjs';
import { address, listen, matches, post, requireThat, secret } from '../http.mjs';
import { adapters } from '../providers/adapters.mjs';
import { bundle, fake, folder, freePort, key, service } from './service.mjs';

test('http: only this computer, objects up to 64 KB, a refusal never tells why', async (t) => {
    const port = await freePort();
    t.mock.method(console, 'log', () => {});
    const errors = t.mock.method(console, 'error', () => {});
    const server = listen(port, (route, auth, data) => {
        if (route === 'POST /refuse') requireThat(false, 409);
        if (route === 'POST /crash') throw Error('password of the database');
        return { route, auth, data };
    });
    t.after(() => (server.closeAllConnections(), server.close()));
    const ask = (path, body, headers = {}) => fetch(address(port) + path, { method: 'POST', body, headers });
    assert.deepEqual(await (await ask('/a?host=x', '{"b":1}', { authorization: 'Bearer k' })).json(), { route: 'POST /a', auth: 'Bearer k', data: { b: 1 } });
    for (const [body, status] of [['[1]', 400], ['null', 400], ['5', 400], ['{', 400], ['"' + 'x'.repeat(70000) + '"', 413]]) {
        assert.equal((await ask('/a', body)).status, status, body.slice(0, 10));
    }
    assert.equal((await ask('/refuse', '{}')).status, 409);
    const crash = await ask('/crash', '{}');
    assert.equal(crash.status, 503);
    assert.deepEqual(await crash.json(), { error: 503 });
    assert.equal(errors.mock.callCount(), 1);
    // a page of another site that points its own name at this computer (DNS rebinding)
    const status = await new Promise((done) => request({ port, host: '127.0.0.1', path: '/a', headers: { host: 'evil.example' } }, (res) => done(res.statusCode)).end());
    assert.equal(status, 403);
    await assert.rejects(post(address(port) + '/refuse', 'k', {}), { status: 409 });
});

test('keys: compared whole, a short or missing one stops the service', () => {
    assert.ok(matches('Bearer a', 'Bearer a'));
    for (const [a, b] of [['a', 'b'], ['a', 'ab'], ['', ''], [undefined, undefined], ['a', null]]) assert.ok(!matches(a, b));
    process.env.TEST_KEY = 'short';
    assert.throws(() => secret('TEST_KEY'), /TEST_KEY/);
    delete process.env.TEST_KEY;
    assert.throws(() => secret('TEST_KEY'), /TEST_KEY/);
});

test('files and addresses of the games', () => {
    assert.ok(readFileSync(repoFile('shared/flags.json')));
    assert.throws(() => repoFile('shared/no-such-file.json'), /Missing/);
    assert.equal(launchUrl(9120, 'chess', 't1', ''), 'http://127.0.0.1:9129/enter#t1');
    assert.equal(launchUrl(9120, 'chess', 't1', 'https://api.gamuko.com/'), 'https://api.gamuko.com/games/chess/enter#t1');
    assert.throws(() => launchUrl(9120, 'constructor', 't1'), /Unsupported/);
    assert.equal(socketUrl(9129, 'chess', ''), 'ws://127.0.0.1:9129/games/chess');
    assert.equal(socketUrl(9129, 'chess', 'https://api.gamuko.com/'), 'wss://api.gamuko.com/games/chess');
    assert.equal(launchUrl(9120, 'santase', 't1', ''), 'http://127.0.0.1:9133/games/santase/enter#t1');
    // every process has a port of its own; the games of the common tables share theirs
    const running = processes(Object.keys(engineRegistry));
    const ports = running.map((e) => e.port);
    assert.deepEqual(running.map((e) => e.name).sort(), ['arcade', 'associations', 'belot', 'chess', 'flight', 'tables']);
    assert.equal(new Set(ports).size, ports.length);
});

test('tickets: one use, for one game, only while the operator may still have it', async (t) => {
    let pool = 'private:X';
    const policy = await fake(t, (path, body) => {
        if (path === '/identify') return body.key === key('r') ? { operator: 'registered' } : { status: 401 };
        return pool ? { pool } : { status: 403 };
    });
    const port = await freePort();
    const [internal, demo] = [key('s'), key('x')];
    const ask = await service(t, 'auth.mjs', port, { AUTH_PORT: port, POLICY_PORT: policy.port, SERVICE_KEY: internal, PREVIEW_KEY: key('p'), OPERATOR_KEYS: JSON.stringify({ X: demo }), GAMES: 'chess,belot' });
    const launch = (auth, body) => ask('/v1/launch', auth, body);

    for (const [auth, body, status] of [
        [null, { player: 'p1', game: 'chess' }, 401], ['wrong', { player: 'p1', game: 'chess' }, 401],
        [demo, { player: '../p1', game: 'chess' }, 400], [demo, { player: 5, game: 'chess' }, 400],
        [demo, { player: 'p1', game: 'flight' }, 403], [demo, { player: 'p1', game: 'chess', mode: 'real' }, 403],
        [internal, { player: 'p1', game: 'chess' }, 401],
    ]) assert.equal((await launch(auth, body)).status, status, JSON.stringify(body));
    assert.equal((await launch(key('r'), { player: 'p1', game: 'chess' })).status, 200, 'an operator from the backoffice');

    const { ticket } = (await launch(demo, { player: 'p1', game: 'chess', name: 'Мария' })).body;
    const redeem = (token, game = 'chess') => ask('/redeem', internal, { token, game });
    assert.equal((await ask('/redeem', demo, { token: ticket, game: 'chess' })).status, 401, 'an operator`s key opens no sessions');
    assert.equal((await redeem(ticket, 'belot')).status, 403);
    const { token } = (await redeem(ticket)).body;
    assert.equal((await redeem(ticket)).status, 403, 'a second time');
    const { body: who } = await ask('/inspect', internal, { token, game: 'chess' });
    assert.deepEqual([who.operator, who.player, who.name, who.pool], ['X', 'p1', 'Мария', 'private:X']);
    assert.equal((await ask('/inspect', internal, { token: ticket, game: 'chess' })).status, 403, 'a ticket is not a session');
    assert.equal((await launch(demo, { player: 'p2', game: 'chess', name: '<b>' })).status, 200, 'a bad name is dropped, not refused');
    assert.deepEqual((await ask('/sessions', internal, { operator: 'X' })).body.sessions.map((s) => s.player), ['p1']);
    assert.deepEqual((await ask('/sessions', internal, { operator: 'Y' })).body.sessions, []);

    pool = 'shared:other'; // moved to another network
    assert.equal((await ask('/inspect', internal, { token, game: 'chess' })).status, 403);
    pool = null; // the game was switched off
    assert.equal((await ask('/inspect', internal, { token, game: 'chess' })).status, 403);
    assert.equal((await launch(demo, { player: 'p1', game: 'chess' })).status, 403);
});

test('the session`s cookie: only for the game`s address, not for scripts, and behind https never without it', async (t) => {
    const flight = bundle(t, 'flight');
    const auth = await fake(t, () => ({ token: 'S'.repeat(43) }));
    for (const [address, secure] of [['https://api.gamuko.com/', '; Secure'], ['', '']]) {
        const port = await freePort();
        await service(t, flight, port, { GAME_PORT: port, AUTH_PORT: auth.port, SERVICE_KEY: key('s'), CLIENT_URL: 'https://gamuko.com/', PUBLIC_URL: address });
        const res = await fetch('http://127.0.0.1:' + port + '/games/flight', { method: 'POST', headers: { authorization: 'Bearer ' + 'T'.repeat(43) } });
        assert.equal(res.headers.get('set-cookie'), 'session=' + 'S'.repeat(43) + '; HttpOnly; SameSite=Strict; Max-Age=43200; Path=/games/flight' + secure);
    }
});

test('the providers` words are translated; anything else is refused', () => {
    const { alpha, beta } = adapters;
    assert.deepEqual(alpha.normalize({ gameCode: 'RLT01', currency: 'CHIP', type: 'BET', roundId: 'r', value: 5, transactionId: 't' }), { action: 'bet', reference: 'r', amount: 5, transaction: 't' });
    assert.deepEqual(beta.normalize({ product: 781, unit: 'DEMO', operation: 'CREDIT', spin: 's', sum: '12.05', ref: 't' }), { action: 'settle', reference: 's', amount: 1205, transaction: 't' });
    for (const sum of ['1', '1.5', '-1.00', '1.000', '1e3', 5, '12345678.00', null]) {
        assert.throws(() => beta.normalize({ product: 781, unit: 'DEMO', operation: 'DEBIT', spin: 's', sum, ref: 't' }), { status: 400 }, String(sum));
    }
    for (const type of ['constructor', 'toString', 'bet', undefined]) assert.throws(() => alpha.normalize({ gameCode: 'RLT01', currency: 'CHIP', type }), { status: 400 });
    assert.throws(() => alpha.normalize({ gameCode: 'RLT01', currency: 'EUR', type: 'BET' }), { status: 400 });
});

test('a provider`s callback: once per transaction, only for its own session and a round it opened', async (t) => {
    const auth = await fake(t, (path) => (path === '/redeem' ? { token: 'session-token' } : { operator: 'X', player: 'p1' }));
    const casino = await fake(t, (path) => ({ id: 'round-1', status: path === '/bet' ? 'open' : 'closed' }));
    const port = await freePort();
    const [alpha, beta] = [key('a'), key('b')];
    const ask = await service(t, 'providers/main.mjs', port, { PROVIDER_PORT: port, PROVIDER_DB: join(folder(t), 'p.sqlite'), PROVIDER_KEYS: JSON.stringify({ alpha, beta }), AUTH_PORT: auth.port, CASINO_PORT: casino.port, SERVICE_KEY: key('s'), GAME_KEY: key('g') });
    assert.equal((await ask('/launch', 'nobody', { ticket: 't' })).status, 401);
    const { session } = (await ask('/launch', alpha, { ticket: 't' })).body;
    const call = (type, value, transactionId) => ask('/callback', alpha, { session, gameCode: 'RLT01', currency: 'CHIP', type, value, roundId: 'r1', transactionId });
    assert.equal((await call('WIN', 10, 'early')).status, 403, 'a win without a bet');
    const first = await call('BET', 50, 'tx1');
    assert.deepEqual(first.body, { round: 'round-1', status: 'open' });
    assert.deepEqual((await call('BET', 50, 'tx1')).body, first.body, 'the same call again: the same answer');
    assert.equal(casino.asked.length, 1, 'and no second bet');
    assert.equal((await call('BET', 60, 'tx1')).status, 409, 'the same transaction with another sum');
    for (const [i, value] of [0, -5, 1.5, 100001, '50', null].entries()) assert.equal((await call('BET', value, 'bad' + i)).status, 400, String(value));
    assert.equal((await call('BET', 5, 'tx 1')).status, 400);
    assert.equal((await ask('/callback', beta, { session, product: 781, unit: 'DEMO', operation: 'DEBIT', spin: 's', sum: '1.00', ref: 't' })).status, 403, 'another provider`s session');
    assert.equal((await call('WIN', 100, 'tx2')).body.status, 'closed');
    const { path, body, key: used } = casino.asked.at(-1);
    assert.deepEqual([path, body.action, body.paid, body.operator, body.player, used], ['/close', 'settle', 100, 'X', 'p1', 'Bearer ' + key('g')]);
});

test('the wallet of the demo: moves once, never below zero', async (t) => {
    const port = await freePort();
    const ask = await service(t, 'finance/simulator.mjs', port, { WALLET_PORT: port, SIM_DB: join(folder(t), 'w.sqlite'), WALLET_KEY: key('w') });
    const move = (reference, delta, account = 'external:p1') => ask('/move', key('w'), { account, reference, delta });
    assert.equal((await ask('/balance', 'x', { account: 'external:p1' })).status, 401);
    assert.equal((await ask('/balance', key('w'), { account: 'p1' })).status, 400);
    assert.equal((await ask('/balance', key('w'), { account: 'external:p1' })).body.balance, 1000);
    const [a, b] = await Promise.all([move('r1', -400), move('r1', -400)]);
    assert.deepEqual([a.body, b.body], [{ reference: 'r1', ok: true, balance: 600, version: 1 }, { reference: 'r1', ok: true, balance: 600, version: 1 }]);
    assert.equal((await move('r1', -300)).status, 409);
    assert.deepEqual((await move('r2', -601)).body, { reference: 'r2', ok: false, balance: 600, version: 1 });
    assert.equal((await move('r3', 0.5)).status, 400);
    assert.equal((await move('r4', 100)).body.balance, 700, 'goes on after a refusal');
});

test('the replay checks the payout of a flight again', async (t) => {
    const history = { round: { id: 'r', status: 'closed', game: 'flight', stake: '100' }, events: [{ kind: 'result', details: { action: 'settle', paid: 185, detail: { multiplier: 1.85 } } }] };
    const casino = await fake(t, () => history);
    const port = await freePort();
    const ask = await service(t, 'replay/main.mjs', port, { REPLAY_PORT: port, CASINO_PORT: casino.port, REPLAY_KEY: key('y'), REPORT_KEY: key('z') });
    const replay = async () => (await ask('/replay', key('z'), { id: 'r' })).body;
    assert.equal((await ask('/replay', key('y'), { id: 'r' })).status, 401);
    assert.deepEqual([(await replay()).net, (await replay()).verified], [85, true]);
    history.events[0].details.paid = 500;
    assert.equal((await replay()).verified, false);
    history.round.status = 'open';
    assert.deepEqual([(await replay()).net, (await replay()).verified], [null, null]);
    history.round = { id: 'r', status: 'closed', game: 'slots', stake: '100' };
    assert.equal((await replay()).verified, null, 'only a flight can be checked here');
});
