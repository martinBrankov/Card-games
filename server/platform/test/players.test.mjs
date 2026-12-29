// The players of the online games (players-store.mjs, in memory) and what happens when the database cannot be reached.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { playersStore } from '../players-store.mjs';
import { GLOBAL, siteStore } from '../site-store.mjs';
import { bundle, folder, freePort, key, service } from './service.mjs';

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

test('the bots` service answers while the database is away: plain bots, no bot-players, no ratings', async (t) => {
    const down = unreachable(t);
    const port = await freePort();
    const [admin, bots] = [key('a'), key('b')];
    const ask = await service(t, bundle(t, 'bots'), port, {
        BOT_PORT: port, BOT_ADMIN: admin, BOT_KEY: bots, OPERATORS: '["X"]', BOT_DB: join(folder(t), 'bots.sqlite'), SITE_DATABASE: down.file,
        SITE_PG: JSON.stringify({ host: '127.0.0.1', port: 1, user: 'x', database: 'x' }), PERSONAS: '5',
    });
    const { settings } = (await ask('/settings', admin, { operator: 'X' })).body;
    assert.equal((await ask('/settings', admin, { operator: 'X', game: 'chess', enabled: true, delay: 5, version: settings[0].version })).status, 200);
    // Which games bot-players sit at comes from the registry; the backoffice shows their switch there.
    assert.ok((await ask('/settings', admin, { operator: 'X' })).body.personas.includes('chess'));
    const admit = await ask('/admit', bots, { game: 'chess', members: ['X'] });
    assert.deepEqual([admit.body.enabled, admit.body.persona], [true, false]);
    for (const [path, body] of [['/seat', { game: 'chess', count: 1 }], ['/player', { game: 'chess', operator: 'X', player: 'p' }]])
        assert.equal((await ask(path, bots, body)).status, 503, path);
    assert.equal((await ask('/roster', admin, {})).status, 503);
});
