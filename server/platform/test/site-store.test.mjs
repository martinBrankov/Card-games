// The site's settings without a database (site-store.mjs): the files of the code, read-only, and the shapes it accepts.
// The database part is checked against PostgreSQL by hand (docs/agents/status.md, 2026-12-19). Run: node --test server/platform/test/site-store.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkValue, siteStore } from '../site-store.mjs';

const lobby = JSON.parse(readFileSync(new URL('../../../lobby/data/lobby.json', import.meta.url), 'utf8'));

test('without a database: the files of the code, version 0, no saving', async () => {
    const store = siteStore({});
    assert.equal(store.connected(), false);
    assert.deepEqual(store.read('lobby'), { value: lobby, version: 0, updatedAt: null, updatedBy: 'files' });
    assert.equal(store.read('flags').version, 0);
    await assert.rejects(store.save('lobby', lobby, 0, 'x'), (error) => error.status === 503);
    await assert.rejects(store.connect('short'), (error) => error.status === 400);
});

test('only a lobby of kinds with games, and flags as parsed', () => {
    assert.equal(checkValue('lobby', lobby), lobby);
    for (const bad of [null, [], { categories: 'x' }, { categories: [{ id: 'a', name: 'A' }] }, { categories: [{ id: 'a', name: 'A', games: [{}] }] }]) {
        assert.throws(() => checkValue('lobby', bad), (error) => error.status === 400, JSON.stringify(bad));
    }
    assert.throws(() => checkValue('keys', {}), (error) => error.status === 400);
    assert.throws(() => checkValue('lobby', { categories: [], big: 'x'.repeat(70000) }), (error) => error.status === 413);
    const flags = checkValue('flags', { flags: { ads: { all: false } }, groups: {}, categoryOf: { belot: 'cards' }, extra: 1 });
    assert.equal(flags.flags.ads.all, false);
    assert.equal('categoryOf' in flags, false, 'the categories come from the lobby when served');
    assert.equal('extra' in flags, false);
});
