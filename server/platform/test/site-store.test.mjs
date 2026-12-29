// The platform's settings (site-store.mjs): without a database the files of the code, read-only; with one (SQLite in
// memory here; PostgreSQL in production) the global and the operators' documents with versions, conflicts and the
// operators' admins. Run: node --test server/platform/test/site-store.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkValue, GLOBAL, siteStore } from '../site-store.mjs';

const lobby = JSON.parse(readFileSync(new URL('../../../lobby/data/lobby.json', import.meta.url), 'utf8'));
const flags = JSON.parse(readFileSync(new URL('../../../shared/flags.json', import.meta.url), 'utf8'));

test('without a database: the files of the code, version 0, no saving', async () => {
    const store = siteStore({});
    assert.equal(store.connected(), false);
    assert.deepEqual(store.read(GLOBAL, 'lobby'), { value: lobby, version: 0, updatedAt: null, updatedBy: 'files' });
    assert.deepEqual(store.read(GLOBAL, 'flags').value, flags, 'the global flags start from shared/flags.json');
    assert.deepEqual(store.read(GLOBAL, 'rules').value, { games: {}, categories: {} });
    assert.deepEqual(store.read('gamuko', 'lobby').value, lobby, 'an operator starts from the template');
    assert.deepEqual(store.read('gamuko', 'flags').value, { flags: {}, groups: {} }, 'and with no flags of its own');
    await assert.rejects(store.save(GLOBAL, 'lobby', lobby, 0, 'x'), (error) => error.status === 503);
    await assert.rejects(store.connect('short'), (error) => error.status === 400);
});

test('with a database: seeds, versions, conflicts, new operators, operators\' admins', async () => {
    const store = siteStore({ sqlite: ':memory:' });
    await store.start(['gamuko']);
    assert.equal(store.connected(), true);
    assert.equal(store.read(GLOBAL, 'rules').version, 1, 'seeded');
    assert.equal(store.read('gamuko', 'lobby').version, 1);
    const rules = { games: { belot: { all: true, operators: { gogamuko: false } } }, categories: {} };
    assert.equal(await store.save(GLOBAL, 'rules', rules, 1, 'admin'), 2);
    assert.deepEqual(store.read(GLOBAL, 'rules').value, rules);
    await assert.rejects(store.save(GLOBAL, 'rules', rules, 1, 'admin'), (error) => error.status === 409, 'a stale version');
    await assert.rejects(store.save('gamuko', 'rules', rules, 1, 'admin'), (error) => error.status === 400, 'operators have no limits of their own');
    const template = structuredClone(lobby);
    template.categories[0].name = 'Карти (шаблон)';
    await store.save(GLOBAL, 'lobby', template, 1, 'admin');
    await store.addOperator('gogamuko');
    assert.equal(store.read('gogamuko', 'lobby').value.categories[0].name, 'Карти (шаблон)', 'a new operator copies the template');
    assert.equal(store.read('gamuko', 'lobby').value.categories[0].name, lobby.categories[0].name, 'the others keep their own');
    await store.addAdmin('gogamuko', 'p1@players.gamuko.com', 'go_admin', 'admin');
    await store.addAdmin('gogamuko', 'p1@players.gamuko.com', 'go_admin', 'admin');
    assert.deepEqual(store.admins(), [{ operator: 'gogamuko', email: 'p1@players.gamuko.com', name: 'go_admin' }], 'once');
    await store.removeAdmin('gogamuko', 'p1@players.gamuko.com');
    assert.deepEqual(store.admins(), []);
});

test('only a lobby of kinds with games, flags and limits as parsed', () => {
    assert.equal(checkValue('lobby', lobby), lobby);
    for (const bad of [null, [], { categories: 'x' }, { categories: [{ id: 'a', name: 'A' }] }, { categories: [{ id: 'a', name: 'A', games: [{}] }] }]) {
        assert.throws(() => checkValue('lobby', bad), (error) => error.status === 400, JSON.stringify(bad));
    }
    assert.throws(() => checkValue('keys', {}), (error) => error.status === 400);
    assert.throws(() => checkValue('lobby', { categories: [], big: 'x'.repeat(70000) }), (error) => error.status === 413);
    const parsed = checkValue('flags', { flags: { ads: { all: false } }, groups: {}, categoryOf: { belot: 'cards' }, extra: [{}], other: 1 });
    assert.equal(parsed.flags.ads.all, false);
    assert.equal('categoryOf' in parsed || 'extra' in parsed || 'other' in parsed, false, 'served parts and unknown keys are not stored');
    assert.deepEqual(checkValue('rules', { games: { go: { all: false } }, x: 1 }), { games: { go: { all: false, operators: {} } }, categories: {} });
});

test('campaigns are validated and saved only for the chosen operator', async () => {
    const store = siteStore({ sqlite: ':memory:' });
    await store.start(['gamuko', 'other']);
    const site = { name: 'Test', title: 'Title', url: 'https://example.org/', enabled: true, action: 'Open' };
    const houseAds = { googlePercent: 25, sites: [site] };
    await store.save('gamuko', 'lobby', { ...lobby, houseAds }, 1, 'admin');
    assert.deepEqual(store.read('gamuko', 'lobby').value.houseAds, houseAds);
    assert.deepEqual(store.read('other', 'lobby').value, lobby);
    for (const bad of [{ googlePercent: 101, sites: [] }, { ...houseAds, sites: [{ ...site, url: 'javascript:alert(1)' }] }]) {
        assert.throws(() => checkValue('lobby', { ...lobby, houseAds: bad }), { status: 400 });
    }
});

test('existing site lobby upgrades old categories on read without changing other operators', async () => {
    const store = siteStore({ sqlite: ':memory:' });
    await store.start(['gamuko', 'partner']);
    const old = {
        categories: [
            {id:'more', name:'Други', games:[{id:'sky-bridges', hidden:true}]},
            {id:'adventures', name:'3D приключения', games:[]},
        ],
    };
    for (const scope of ['gamuko', 'partner']) await store.save(scope, 'lobby', old, 1, 'admin');
    const site = store.read('gamuko', 'lobby');
    assert.equal(site.version, 2);
    assert.deepEqual(site.value.categories[1].games, old.categories[0].games);
    assert.deepEqual(site.value.categories[0].games, []);
    assert.deepEqual(store.read('partner','lobby').value, old);
    await store.close();
});
