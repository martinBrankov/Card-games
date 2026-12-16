import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createAuth } from './service.mjs';
import { SESSION_MS } from '../../lobby/src/model/account.ts';

const origin = 'https://games.example';
const user = { username: ' Играч_1 ', password: 'a long test password' };

async function setup(t) {
    let now = Date.now();
    const app = createAuth({ file: ':memory:', origin, now: () => now });
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    t.after(() => app.close());
    const api = async (action, data = user, cookie = '', site = origin) => {
        const response = await fetch('http://127.0.0.1:' + app.address().port + '/' + action, {
            method: action === 'session' ? 'GET' : 'POST',
            headers: { origin: site, cookie, 'content-type': 'application/json' },
            body: action === 'session' ? undefined : JSON.stringify(data),
        });
        const header = response.headers.get('set-cookie') || '';
        return { status: response.status, data: await response.json(), cookie: header.split(';')[0], header };
    };
    return { api, advance: ms => { now += ms; } };
}

test('Registration, case-insensitive uniqueness, login from a second browser, logout and expiry', async t => {
    const { api, advance } = await setup(t);
    const first = await api('register');
    assert.equal(first.status, 201);
    assert.deepEqual(Object.keys(first.data).sort(), ['expires', 'name']);
    assert.equal(first.data.name, 'Играч_1');
    assert.match(first.header, /^__Host-lobby=[a-f0-9]{64}; Path=\/; Max-Age=43200; HttpOnly; SameSite=Strict; Secure$/);
    const session = async cookie => (await api('session', null, cookie)).data;
    assert.equal(await session(''), null);
    assert.deepEqual(await session(first.cookie), first.data);
    const lower = { ...user, username: 'играч_1' };
    assert.equal((await api('register', lower)).status, 409);
    assert.equal((await api('login', { ...user, password: 'not the right password' })).status, 401);
    assert.equal((await api('login', { ...user, username: 'unknown' })).status, 401);
    const second = await api('login', lower);
    assert.equal(second.status, 200);
    assert.notEqual(first.cookie, second.cookie);
    assert.deepEqual(await session(second.cookie), first.data);
    assert.match((await api('logout', {}, first.cookie)).header, /Max-Age=0/);
    assert.equal(await session(first.cookie), null);
    assert.deepEqual(await session(second.cookie), first.data);
    advance(SESSION_MS);
    assert.equal(await session(second.cookie), null);
});

test('Reject cross-origin requests, bad input, oversized requests and excessive attempts', async t => {
    const { api, advance } = await setup(t);
    assert.equal((await api('register', user, '', 'https://other.example')).status, 403);
    assert.equal((await api('login', { ...user, username: '<x>' })).status, 400);
    assert.equal((await api('register', { ...user, password: 'short' })).status, 400);
    assert.equal((await api('register', { ...user, password: 'X'.repeat(5000) })).status, 413);
    for (let i = 0; i < 9; i++) assert.equal((await api('login', {})).status, 400);
    assert.equal((await api('login', {})).status, 429);
    advance(60_000);
    assert.equal((await api('login', {})).status, 400);
});
