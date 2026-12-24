// The players of the online games (players-store.mjs, in memory) and what happens when the database cannot be reached.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { playersStore } from '../players-store.mjs';
import { GLOBAL, siteStore } from '../site-store.mjs';
import { folder } from './service.mjs';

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
    assert.deepEqual((await store.list({ query: 'a_b' })).rows[0].ratings, { chess: { rating: 1225, games: 2, wins: 1, draws: 0, losses: 0 } });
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

// Known bugs of docs/agents/review-2026-12-23.md that wait for Martin's decision: shown, not counted as failures.
test('A1: after a start without the database the settings store tries again', { todo: 'review A1' }, async (t) => {
    const down = unreachable(t);
    const store = siteStore(down);
    await store.start(['gamuko']);
    const before = down.tries;
    await store.refresh();
    assert.ok(down.tries > before, 'refresh() did not try to connect');
});

test('A2: the bots` service does not start a second crowd in SQLite when the database is down', { todo: 'review A2' }, async (t) => {
    await assert.rejects(playersStore(unreachable(t)));
});
