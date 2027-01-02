import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAuth } from './service.mjs';
import { readFlags } from '../flags.mjs';

const DAY = 86_400_000;

const origin = 'https://games.example';
const user = { username: ' Играч_1 ', password: 'a long test password' };

async function setup(t, options = {}) {
    let now = Date.now();
    const app = createAuth({ file: ':memory:', origin, now: () => now, ...options });
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    t.after(() => app.close());
    const api = async (action, data = user, cookie = '', site = origin) => {
        const read = action === 'session' || action.startsWith('flags');
        const response = await fetch('http://127.0.0.1:' + app.address().port + '/' + action, {
            method: read ? 'GET' : 'POST',
            headers: { origin: site, cookie, 'content-type': 'application/json' },
            body: read ? undefined : JSON.stringify(data),
        });
        const header = response.headers.get('set-cookie') || '';
        return { status: response.status, data: await response.json(), cookie: header.split(';')[0], header };
    };
    return { api, advance: ms => { now += ms; } };
}

test('Registration, case-insensitive uniqueness, login from a second browser, renewal and device-specific logout', async t => {
    const { api, advance } = await setup(t);
    const first = await api('register');
    assert.equal(first.status, 201);
    assert.deepEqual(Object.keys(first.data).sort(), ['name', 'stamp']);
    assert.equal(first.data.name, 'Играч_1');
    assert.match(first.header, /^__Host-lobby=[a-f0-9]{64}; Path=\/; Max-Age=31536000; HttpOnly; SameSite=Strict; Secure$/);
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
    assert.notEqual(second.data.stamp, first.data.stamp);
    assert.deepEqual(await session(second.cookie), second.data);
    assert.match((await api('logout', {}, first.cookie)).header, /Max-Age=0/);
    assert.equal(await session(first.cookie), null);
    advance(2 * DAY);
    const refreshed = await api('session', null, second.cookie);
    assert.deepEqual(refreshed.data, second.data);
    assert.equal(refreshed.cookie, second.cookie);
    assert.match(refreshed.header, /Max-Age=31536000/);
    assert.equal((await api('session', null, second.cookie)).header, '');
    advance(364 * DAY);
    assert.deepEqual(await session(second.cookie), second.data);
    assert.equal(await session(first.cookie), null);
    advance(366 * DAY);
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

test('Feature flags: the backend answers for the account of the cookie and follows changes of the file', async t => {
    const folder = mkdtempSync(join(tmpdir(), 'flags-'));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const file = join(folder, 'flags.json');
    const write = data => writeFileSync(file, JSON.stringify(data));
    write({ flags: { ads: { all: true, groups: { vip: false } } }, groups: { vip: { name: 'VIP', members: ['ИГРАЧ_1'] } } });
    const { api } = await setup(t, { flags: readFlags(file) });
    assert.deepEqual((await api('flags')).data, { multiplayer: true, ads: true, coins: false });
    const player = await api('register');
    assert.deepEqual((await api('flags', null, player.cookie)).data, { multiplayer: true, ads: false, coins: false });
    write({ flags: { ads: { all: true, groups: {}, categories: { kids: false }, games: { belot: false, balloons: true } } }, groups: {} });
    assert.deepEqual((await api('flags?game=pairs')).data, { multiplayer: true, ads: false, coins: false }, 'kids category (from lobby/data/lobby.json)');
    assert.deepEqual((await api('flags?game=balloons')).data, { multiplayer: true, ads: true, coins: false }, 'the game replaces its category');
    assert.deepEqual((await api('flags?game=belot')).data, { multiplayer: true, ads: false, coins: false }, 'a single game');
    assert.deepEqual((await api('flags?game=chess')).data, { multiplayer: true, ads: true, coins: false }, 'the value for all');
    assert.deepEqual((await api('flags?game=../x')).data, { multiplayer: true, ads: true, coins: false }, 'a bad game id: outside a game');
    write({ flags: { ads: { all: false, groups: {} } }, groups: {} });
    assert.deepEqual((await api('flags')).data, { multiplayer: true, ads: false, coins: false });
    writeFileSync(file, '{ "flags": ');
    assert.deepEqual((await api('flags')).data, { multiplayer: true, ads: false, coins: false }, 'a half-written file keeps the last good version');
    rmSync(file);
    assert.deepEqual((await api('flags', null, player.cookie)).data, { multiplayer: true, ads: false, coins: false });
    assert.deepEqual(readFlags(join(folder, 'missing.json')).for('anyone'), { multiplayer: true, ads: true, coins: false }, 'no file: the defaults');
});
