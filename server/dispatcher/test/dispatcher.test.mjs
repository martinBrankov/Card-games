// The fleet (fleet.mjs) and a real update under it: the hub, two instances of the game servers one after the other, and
// players who are sent from the old one to the new one without signing in again.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fleetStore, MAIN } from '../fleet.mjs';
import { hetzner } from '../hetzner.mjs';
import { seatHash } from '../../platform/seat-hash.mjs';
import { folder, freePort, hub as startHub, key, PLATFORM, service, sleep, until } from '../../platform/test/service.mjs';

/** A store with a clock of its own; `unreachable`: addresses nobody gets to. */
function store(t) {
    let now = 1e12;
    const unreachable = new Set();
    const fleet = fleetStore(':memory:', { localKey: key('l'), capacity: 10, clock: () => now, reach: async (url) => !unreachable.has(url) });
    t.after(() => fleet.close());
    const main = fleet.machineOf('Bearer ' + key('l'));
    const beat = async (id, started, more = {}, machine = main) => {
        const say = () => fleet.beat(machine, { id, slot: '92', version: 'v' + started, url: 'https://' + (machine.host || 'api.test') + '/' + id + '/', started, people: 0, load: 0, memory: 0, waiting: {}, seated: [], ...more });
        say();
        await sleep(1); // the address is tried
        return say().state;
    };
    return { fleet, beat, unreachable, later: (ms) => (now += ms) };
}

test('the newest instance of a machine that can be reached takes the players, the older ones drain', async (t) => {
    const { fleet, beat, unreachable, later } = store(t);
    assert.equal(fleet.place({ game: 'chess' }), undefined, 'nobody yet');
    assert.equal(await beat('a', 1), 'active');
    unreachable.add('https://api.test/b/');
    assert.equal(await beat('b', 2), 'starting', 'nobody gets there yet');
    assert.equal(await beat('a', 1), 'active', 'so the old one goes on');
    unreachable.clear();
    later(5000);
    assert.equal(await beat('b', 2), 'active');
    assert.equal(await beat('a', 1), 'drain');
    assert.equal(fleet.place({ game: 'chess' }).id, 'b');
    // the new one falls: the old one takes players again
    later(19000);
    await beat('a', 1);
    later(2000);
    assert.equal(await beat('a', 1), 'active');
    assert.equal(fleet.place({ game: 'chess' }).id, 'a');
    fleet.beat(fleet.machine(MAIN), { id: 'a', slot: '92', version: 'v', url: 'https://api.test/a/', started: 1, gone: true });
    assert.equal(fleet.place({ game: 'chess' }), undefined);
});

test('players: the first machine until it is busy, where others wait for the same game, back to an unfinished one', async (t) => {
    const { fleet, beat } = store(t);
    const added = fleet.add({ id: 'fsn1-aa', name: 'Falkenstein', location: 'fsn1', type: 'cpx11', host: 'fsn1-aa.rt.test', price: '5.00', capacity: 20 });
    const other = fleet.machineOf('Bearer ' + added);
    assert.equal(other.host, 'fsn1-aa.rt.test');
    await beat('a', 1, { people: 3 });
    await beat('x', 1, {}, other);
    assert.equal(fleet.place({ game: 'chess' }).id, 'a');
    await beat('x', 1, { waiting: { chess: 1 } }, other);
    assert.deepEqual([fleet.place({ game: 'chess' }).id, fleet.place({ game: 'belot' }).id], ['x', 'a']);
    await beat('x', 1, {}, other);
    for (const busy of [{ people: 9 }, { load: 0.95 }, { memory: 0.97 }]) {
        await beat('a', 1, busy);
        assert.equal(fleet.place({ game: 'chess' }).id, 'x', JSON.stringify(busy));
    }
    await beat('x', 1, { people: 20 }, other);
    await beat('a', 1, { people: 9 });
    assert.equal(fleet.place({ game: 'chess' }).id, 'a', 'all are busy: the one with more room');
    // an unfinished game, and a private table that began elsewhere
    await beat('a', 1);
    await beat('x', 1, { seated: [seatHash('gamuko', 'ann', 'chess')] }, other);
    assert.equal(fleet.place({ game: 'chess', operator: 'gamuko', player: 'ann' }).id, 'x');
    assert.equal(fleet.place({ game: 'belot', operator: 'gamuko', player: 'ann' }).id, 'a');
    assert.equal(fleet.place({ game: 'chess', room: 'r1' }).id, 'a');
    await beat('a', 1, { people: 10 });
    assert.equal(fleet.place({ game: 'chess', room: 'r1' }).id, 'a', 'friends meet at the same place');
    assert.equal(fleet.place({ game: 'chess', room: 'r1', from: 'a' }).id, 'x', 'and go on together');
    assert.equal(fleet.place({ game: 'chess', room: 'r1' }).id, 'x');
});

test('a machine speaks only for itself, and the last open one never stops', async (t) => {
    const { fleet, beat, later } = store(t);
    const other = fleet.machineOf('Bearer ' + fleet.add({ id: 'hel1-bb', name: 'H', location: 'hel1', type: 't', host: 'hel1-bb.rt.test', price: '1', capacity: 5 }));
    assert.equal(fleet.machineOf('Bearer nobody'), undefined);
    await beat('a', 1);
    await assert.rejects(beat('x', 1, { url: 'https://evil.test/' }, other), { status: 403 });
    await assert.rejects(beat('a', 1, { url: 'https://hel1-bb.rt.test/' }, other), { status: 403 });
    assert.throws(() => fleet.stop(MAIN, true), { status: 409 });
    await beat('x', 1, {}, other);
    fleet.provided('hel1-bb', 77);
    fleet.stop('hel1-bb', true);
    assert.equal(await beat('x', 1, {}, other), 'drain');
    assert.deepEqual(fleet.emptied(), [], 'somebody may still play there');
    later(30000);
    assert.deepEqual(fleet.emptied().map((m) => m.provider), ['77']);
    assert.ok(!JSON.stringify(fleet.list()).includes('"key"'));
});

test('Hetzner: what is offered, a machine with its name, and nothing left behind when the name fails', async (t) => {
    const asked = [];
    let refuse = '';
    const call = async (url, { method, body, headers }) => {
        const path = url.replace('https://api.hetzner.cloud/v1', '');
        asked.push([method + ' ' + path, body && JSON.parse(body)]);
        assert.equal(headers.authorization, 'Bearer ' + 'T'.repeat(64));
        const answer = {
            'GET /servers?per_page=1': { servers: [] }, 'GET /ssh_keys': { ssh_keys: [{ id: 5 }] },
            'GET /locations': { locations: [{ name: 'fsn1', city: 'Falkenstein', country: 'DE' }, { name: 'moon', city: 'Moon', country: 'XX' }] },
            'GET /server_types?per_page=50': { server_types: [
                { name: 'cpx11', architecture: 'x86', cpu_type: 'shared', cores: 2, memory: 2, prices: [{ location: 'fsn1', price_monthly: { gross: '5.1000' } }], locations: [{ name: 'fsn1', available: true }] },
                { name: 'cax11', architecture: 'arm', cpu_type: 'shared', cores: 2, memory: 4, prices: [{ location: 'fsn1', price_monthly: { gross: '4' } }] }] },
            'GET /zones/rt.gamuko.com': { zone: { authoritative_nameservers: { assigned: ['a.ns.hetzner.com.'], delegation_status: 'valid' } } },
            'POST /servers': { server: { id: 42, public_net: { ipv4: { ip: '192.0.2.7' } } } },
            'GET /servers/42': { server: { labels: { 'managed-by': 'gamuko-backoffice' } } },
            'GET /servers/43': { server: { labels: {} } },
        }[method + ' ' + path] ?? {};
        const bad = refuse && (method + ' ' + path).startsWith(refuse);
        return new Response(JSON.stringify(bad ? { error: { code: 'x', message: 'no' } } : answer), { status: bad ? 422 : 200 });
    };
    t.mock.method(console, 'error', () => {});
    const api = hetzner(join(folder(t), 'token.json'), { call, hub: 'https://api.test/' });
    await assert.rejects(api.offer(), { status: 412 });
    await api.connect('T'.repeat(64));
    assert.ok(api.connected());
    assert.deepEqual(await api.offer(), [{ id: 'fsn1', name: 'Falkenstein, DE', types: [{ id: 'cpx11', cores: 2, memory: 2, price: '5.10' }] }]);
    assert.deepEqual(await api.zone(), { servers: ['a.ns.hetzner.com'], ready: true });
    const order = { id: 'fsn1-aa', type: 'cpx11', location: 'fsn1', host: 'fsn1-aa.rt.gamuko.com', key: 'K' };
    assert.equal(await api.create(order), 42);
    const made = asked.find(([what]) => what === 'POST /servers')[1];
    assert.match(made.user_data, /^#!\/bin\/sh\n[\s\S]*ROLE=instance HUB_URL='https:\/\/api\.test\/' INSTANCE_KEY='K' SRC=\/root\/deploy sh setup\.sh 'fsn1-aa\.rt\.gamuko\.com'/);
    assert.deepEqual(asked.at(-1), ['POST /zones/rt.gamuko.com/rrsets', { name: 'fsn1-aa', type: 'A', ttl: 300, records: [{ value: '192.0.2.7' }] }]);
    refuse = 'POST /zones';
    await assert.rejects(api.create(order));
    assert.equal(asked.at(-1)[0], 'DELETE /servers/42', 'no machine that only costs money');
    refuse = '';
    await api.remove({ id: 'fsn1-aa', provider: '42' });
    assert.deepEqual(asked.slice(-2).map(([what]) => what), ['DELETE /servers/42', 'DELETE /zones/rt.gamuko.com/rrsets/fsn1-aa/A']);
    await assert.rejects(api.remove({ id: 'x', provider: '43' }), { status: 403 });
});

test('an update: who plays stays to the end, who looks for a game goes to the new instance with a new ticket, the old one ends', async (t) => {
    const dir = folder(t);
    const bundles = join(dir, 'bundles');
    execFileSync(process.execPath, ['build.mjs', '--no-site', 'tic-tac-toe'], { cwd: PLATFORM, env: { ...process.env, BUILD_OUT: bundles } });
    const ports = { gateway: await freePort(), auth: await freePort() };
    const common = { SERVICE_KEY: key('s'), PREVIEW_KEY: key('p'), AUTH_PORT: ports.auth, GAMES: 'tic-tac-toe' };
    const startAuth = () => service(t, '../auth/main.mjs', ports.auth, { ...common, SETTINGS_PORT: hub.ports.SETTINGS_PORT, AUTH_DB: join(dir, 'sessions.sqlite'), OPERATOR_KEYS: '{}' });
    const hub = await startHub(t, {
        ...common, GATEWAY_PORT: ports.gateway, ADMIN_KEY: key('a'), OPERATORS: '["gamuko"]', FRIENDS_DB: join(dir, 'friends.sqlite'), NETWORK_DB: join(dir, 'networks.sqlite'), OPERATOR_DB: join(dir, 'operators.sqlite'), SITE_SQLITE: join(dir, 'site.sqlite'),
        FLEET_DB: join(dir, 'fleet.sqlite'), LOCAL_KEY: key('l'), HETZNER_FILE: join(dir, 'hetzner.json'), BOT_ADMIN: '', BOT_PORT: '',
    });
    let auth = await startAuth();
    const { body: nets } = await hub('/v1/networks', key('a'), undefined, 'GET');
    if (!nets.rows.some((r) => r.game === 'tic-tac-toe')) await hub('/v1/networks', key('a'), { version: nets.version, rows: [{ operator: 'gamuko', game: 'tic-tac-toe', pool: '' }] }, 'PUT');
    /** Starts an instance; the slot is two digits, so the ports are free by choice. */
    const start = async (version) => {
        let slot;
        do slot = 200 + Math.floor(Math.random() * 300); while (slot % 10 === 0);
        const url = `http://127.0.0.1:${slot * 100 + 13}/`;
        const child = spawn(process.execPath, ['instance.mjs'], { cwd: PLATFORM, stdio: ['ignore', 'pipe', 'inherit'],
            env: { ...process.env, SLOT: String(slot), BUNDLES: bundles, VERSION: version, PUBLIC_URL: url, HUB_URL: `http://127.0.0.1:${ports.gateway}/`, INSTANCE_KEY: key('l'), CLIENT_URL: 'http://127.0.0.1:5173/', GAMES: 'tic-tac-toe', BEAT_MS: '150' } });
        let log = '';
        child.stdout.on('data', (chunk) => (log += chunk));
        t.after(() => child.kill());
        return { child, url, log: () => log };
    };
    const list = async () => (await hub('/v1/servers', key('a'), undefined, 'GET')).body.machines[0].instances;
    const states = async () => Object.fromEntries((await list()).map((i) => [i.version, i.state]));
    const wait = async (ready) => {
        for (let i = 0; i < 200 && !(await ready()); i++) await sleep(50);
    };
    /** What the page does with the address of a ticket; the socket behaves like the page too. */
    const open = async (address) => {
        const { origin, hash } = new URL(address);
        const res = await fetch(origin + '/games/tic-tac-toe', { method: 'POST', headers: { authorization: 'Bearer ' + hash.slice(1) } });
        assert.equal(res.status, 200);
        const server = new URL((await res.json()).url).searchParams.get('server');
        const frames = [];
        const socket = new WebSocket(server, { headers: { cookie: res.headers.get('set-cookie').split(';')[0] } });
        let state = '';
        socket.onmessage = (e) => {
            const frame = JSON.parse(e.data);
            frames.push(frame);
            if (frame.type === 'match:found') socket.send(JSON.stringify({ type: 'match:answer', payload: { yes: true } }));
            if (frame.type === 'server:move') socket.close();
        };
        socket.onopen = () => (state = 'open');
        socket.onclose = () => (state = 'closed');
        await until(() => state);
        t.after(() => socket.close());
        return { frames, state: () => state, origin, send: (type, payload = {}) => socket.send(JSON.stringify({ type, payload })), last: (type) => frames.filter((f) => f.type === type).at(-1)?.payload };
    };
    const ticket = async (player) => (await hub('/v1/preview', key('a'), { operator: 'gamuko', player, game: 'tic-tac-toe' })).body.url;

    const old = await start('old');
    await wait(async () => (await states()).old === 'active');
    assert.deepEqual(await states(), { old: 'active' });
    const [ann, bob] = [await open(await ticket('ann')), await open(await ticket('bob'))];
    for (const player of [ann, bob]) player.send('table:join');
    await until(() => ann.last('table:view') && bob.last('table:view'));
    const eve = await open(await ticket('eve'));
    eve.send('table:join');
    await until(() => eve.last('table:waiting'));
    assert.equal(ann.origin + '/', old.url);

    const fresh = await start('new');
    await wait(async () => (await states()).old === 'drain');
    assert.deepEqual(await states(), { old: 'drain', new: 'active' });
    // Eve only waited: she is sent on at once, as herself
    await until(() => eve.last('server:move'));
    const moved = await open(eve.last('server:move').url);
    assert.equal(moved.origin + '/', fresh.url);
    moved.send('table:join');
    await until(() => moved.last('table:waiting'));
    assert.equal((await fetch(eve.last('server:move').url.replace('/enter', '').split('#')[0], { method: 'POST', headers: { authorization: 'Bearer ' + eve.last('server:move').url.split('#')[1] } })).status, 403, 'the ticket is good once');
    // the two play on, also when the tickets' service starts anew, and a new ticket brings Ann back to her table
    auth.child.kill();
    auth = await startAuth();
    await sleep(400);
    const turn = [ann, bob].find((p) => p.last('table:view').turn === 0);
    turn.send('table:event', { event: { type: 'PLAY', cell: 4 } });
    await until(() => [ann, bob].every((p) => p.last('table:view').context.board[4]));
    assert.deepEqual([ann.state(), bob.state(), old.child.exitCode], ['open', 'open', null]);
    assert.ok((await ticket('ann')).startsWith(old.url));
    assert.ok((await ticket('dan')).startsWith(fresh.url));
    // the game is over for Ann; her next one is on the new instance, and so is Bob's
    ann.send('match:leave');
    await until(() => bob.last('match:left'));
    bob.send('match:bot', { yes: false });
    await until(() => bob.last('table:closed'));
    for (const player of [ann, bob]) player.send('table:join');
    await until(() => ann.last('server:move') && bob.last('server:move'));
    assert.ok([ann, bob].every((p) => p.last('server:move').url.startsWith(fresh.url)));
    await wait(async () => old.child.exitCode !== null);
    assert.equal(old.child.exitCode, 0, old.log());
    await wait(async () => !('old' in (await states())));
    assert.deepEqual(await states(), { new: 'active' });
    // operators know only the hub's address: its page asks where the ticket is good
    const page = await fetch(`http://127.0.0.1:${ports.gateway}/games/tic-tac-toe/enter`);
    assert.match(await page.text(), /\/games\/tic-tac-toe\/place/);
    const one = (await ticket('kim')).split('#')[1];
    const { body: placed } = await hub('/games/tic-tac-toe/place', null, { ticket: one });
    assert.equal(placed.url, fresh.url + 'games/tic-tac-toe/enter#' + one);
    assert.equal((await hub('/fleet/auth/inspect', key('x'), {})).status, 401);
    assert.equal((await hub('/fleet/auth/sessions', key('l'), { operator: 'gamuko' })).status, 404, 'only what an instance needs');
});
