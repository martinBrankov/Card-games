// The players of the online games (store.mjs, in memory) and what happens when the database cannot be reached.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { expected, rate } from '../rating.mjs';
import { playersStore } from '../store.mjs';
import { GLOBAL, siteStore } from '../../platform/site-store.mjs';
import { bundle, folder, freePort, key, service } from '../../platform/test/service.mjs';

const person = (id, name, more = {}) => ({ id, operator: 'gamuko', external: 'x' + id, name, nameKey: name.toLowerCase(), bot: false, ...more });

test('players: found by the operator`s own id, one row each, a taken name stays with its owner', async () => {
    const store = await playersStore();
    assert.equal(store.kind, 'sqlite');
    await store.insert(person('1', 'Мария'));
    await store.insert(person('1b', 'Друга', { external: 'x1' })); // the same player again
    await store.insert(person('2', 'МАРИЯ', { operator: 'other' }));
    assert.equal((await store.find('gamuko', 'x1')).name, 'Мария');
    assert.equal((await store.find('other', 'x2')).name, 'МАРИЯ');
    assert.equal(await store.find('other', 'x1'), null);
    assert.equal(await store.nameFree('мария'), false);
    assert.equal(await store.nameFree('иван'), true);
    await store.close();
});

test('the list: people and bots apart, the search takes % and _ as they are, pages, ratings', async () => {
    const store = await playersStore();
    await store.insert(person('1', 'a_b'));
    await store.insert(person('2', 'axb'));
    await store.insert(person('3', '100%'));
    await store.insert(person('4', 'bot', { bot: true, profile: { skill: 0.5 } }));
    const names = async (options) => (await store.list(options)).rows.map((r) => r.name).sort();
    assert.deepEqual(await names({}), ['100%', 'a_b', 'axb', 'bot']);
    assert.deepEqual(await names({ query: 'A_B' }), ['a_b']);
    assert.deepEqual(await names({ query: '%' }), ['100%']);
    assert.deepEqual(await names({ query: "' OR 1=1 --" }), []);
    assert.deepEqual(await names({ bot: true }), ['bot']);
    assert.deepEqual(await names({ bot: false, ids: ['1', '4'] }), ['a_b']);
    assert.deepEqual(await names({ ids: [] }), []);
    const page = await store.list({ limit: 1, offset: 1 });
    assert.deepEqual([page.total, page.rows.length], [4, 1]);
    const rating = { player: '1', game: 'chess', rating: 1210, games: 1, wins: 1, draws: 0, losses: 0 };
    await store.saveRatings([rating, { ...rating, rating: 1225, games: 2 }]);
    assert.deepEqual((await store.list({ query: 'a_b' })).rows[0].ratings, { chess: { rating: 1225, games: 2, wins: 1, draws: 0, losses: 0, leaves: 0, drops: 0 } });
    assert.deepEqual((await store.bots()).map((b) => [b.name, b.bot, b.profile.skill]), [['bot', true, 0.5]]);
    await store.close();
});

/** A server whose database password is kept, and whose database does not answer. */
function unreachable(t) {
    t.mock.method(console, 'error', () => {});
    const file = join(folder(t), 'database.json');
    writeFileSync(file, JSON.stringify({ password: 'long-enough' }));
    const store = { file, tries: 0, connection: () => (store.tries++, { host: '127.0.0.1', port: 1, user: 'x', password: 'x', database: 'x' }) };
    return store;
}

test('without the database the site still has its lobby, and says it is not connected', async (t) => {
    const store = siteStore(unreachable(t));
    await store.start(['gamuko']);
    assert.equal(store.connected(), false);
    assert.ok(store.read('gamuko', 'lobby').value.categories.length > 0);
    await assert.rejects(store.save(GLOBAL, 'rules', {}, 0, 'x'), { status: 503 });
    await assert.rejects(store.connect('another-password'), { status: 502 });
});

test('after a start without the database the settings store tries again', async (t) => {
    const down = unreachable(t);
    const store = siteStore(down);
    await store.start(['gamuko']);
    assert.equal(store.waiting(), true);
    const before = down.tries;
    await Promise.all([store.refresh(['gamuko']), store.refresh(['gamuko'])]);
    assert.ok(down.tries > before, 'refresh() did not try to connect');
});

test('while the database is away the settings it gave last stay in force', async (t) => {
    const down = unreachable(t);
    const snapshot = join(folder(t), 'settings.json');
    const fresh = siteStore({ ...down, snapshot });
    await fresh.start(['gamuko']);
    assert.equal(fresh.known(), false, 'the limits are not known yet: no tickets');
    const lobby = fresh.read(GLOBAL, 'lobby').value;

    const before = siteStore({ sqlite: ':memory:', snapshot }); // the database, while it answered
    await before.start(['gamuko']);
    await before.save(GLOBAL, 'rules', { games: { chess: { all: false } } }, 1, 'admin');
    await before.save('gamuko', 'lobby', { ...lobby, categories: lobby.categories.slice(0, 1) }, 1, 'admin');
    await before.addAdmin('gamuko', 'p1@players.gamuko.com', 'go_admin', 'admin');

    const after = siteStore({ ...down, snapshot });
    await after.start(['gamuko']);
    assert.deepEqual([after.connected(), after.known(), after.waiting()], [false, true, true]);
    assert.equal(after.read(GLOBAL, 'rules').value.games.chess.all, false);
    assert.equal(after.read('gamuko', 'lobby').value.categories.length, 1);
    assert.equal(after.read('gamuko', 'lobby').version, 2);
    assert.equal(after.admins()[0].name, 'go_admin', 'the operators` admins still sign in');
    await assert.rejects(after.save(GLOBAL, 'rules', {}, 2, 'x'), { status: 503 }, 'read-only');
    writeFileSync(snapshot, '{broken');
    const broken = siteStore({ ...down, snapshot });
    await broken.start(['gamuko']);
    assert.equal(broken.known(), false);
});

test('a database that does not answer is never replaced by the SQLite file', async (t) => {
    const down = unreachable(t);
    const file = join(folder(t), 'players.sqlite');
    await assert.rejects(playersStore({ ...down, sqlite: file }));
    assert.equal(existsSync(file), false);
});

test('ratings: Elo for two players and for teams', () => {
    assert.ok(Math.abs(expected(1500, 1500) - 0.5) < 1e-9);
    const [[a], [b]] = rate([[{ rating: 1500, games: 100 }], [{ rating: 1500, games: 100 }]], 1);
    assert.deepEqual([a, b], [10, -10]);
    const [[newcomer], [old]] = rate([[{ rating: 1200, games: 0 }], [{ rating: 1200, games: 100 }]], 0);
    assert.deepEqual([newcomer, old], [-20, 10]);
    const teams = rate([[{ rating: 1400, games: 50 }, { rating: 1600, games: 50 }], [{ rating: 1500, games: 50 }, { rating: 1500, games: 50 }]], 0.5);
    assert.deepEqual(teams, [[0, 0], [0, 0]]);
});

test('the players` service: two keys, results counted, and no answer while the database is away', async (t) => {
    const port = await freePort();
    const [games, admin] = [key('g'), key('a')];
    const env = { PLAYERS_PORT: port, PLAYERS_KEY: games, PLAYERS_ADMIN: admin };
    const ask = await service(t, '../players/main.mjs', port, env);
    const bot = { id: 'b1', name: 'Гошо', profile: { games: [{ id: 'chess', rating: 1300 }] }, ratings: {}, createdAt: new Date().toISOString() };
    for (const path of ['/bots', '/bots/add', '/list', '/online', '/bots/settings']) assert.equal((await ask(path, games, { bot })).status, 404, 'not for a game server: ' + path);
    assert.equal((await ask('/player', key('x'), {})).status, 401);
    assert.equal((await ask('/bots/add', admin, { bot })).status, 200);
    assert.deepEqual((await ask('/bots/name', admin, { name: 'ГОШО' })).body, { free: false });
    const person = { operator: 'X', player: 'p1' };
    assert.equal((await ask('/player', games, { game: 'chess', ...person, name: 'Ива' })).body.rating, 1200);
    const { records } = (await ask('/outcome', games, { game: 'chess', won: [person], lost: [{ operator: '', player: 'b1' }], drew: [], against: [], rated: true })).body;
    assert.deepEqual(records.map((r) => [r.rating > 1200, r.wins, r.losses]), [[true, 1, 0], [true, 0, 1]], 'the bot began with the rating of its profile');
    assert.deepEqual((await ask('/outcome', games, { game: 'chess', won: [{ operator: '', player: 'p1' }], lost: [person], drew: [], against: [], rated: true })).body.records[0], null, 'a person is no bot');
    assert.deepEqual((await ask('/online', admin)).body.people.map((p) => p.name), ['Ива']);
    assert.equal((await ask('/outcome', games, { game: 'chess', won: 'x' })).status, 400);

    const down = unreachable(t);
    const other = await freePort();
    const closed = await service(t, '../players/main.mjs', other, { ...env, PLAYERS_PORT: other, SITE_DATABASE: down.file, SITE_PG: JSON.stringify({ host: '127.0.0.1', port: 1, user: 'x', database: 'x' }) });
    assert.equal((await closed('/player', games, { game: 'chess', ...person })).status, 503);
});
