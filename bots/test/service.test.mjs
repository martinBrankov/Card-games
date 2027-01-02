// The bots' service as a process, with and without the players' service.
// node --test bots/test/service.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { bundle, folder, freePort, key, service, until } from '../../server/platform/test/service.mjs';

test('the bots` service answers while the players` service is away: plain bots, no bot-players; then it has its crowd', async (t) => {
    const [port, players] = [await freePort(), await freePort()];
    const [admin, bots] = [key('a'), key('b')];
    const ask = await service(t, bundle(t, 'bots'), port, {
        BOT_PORT: port, BOT_ADMIN: admin, BOT_KEY: bots, OPERATORS: '["X"]', BOT_DB: join(folder(t), 'bots.sqlite'), 
        PLAYERS_PORT: players, PLAYERS_ADMIN: key('p'), PLAYERS_RETRY_MS: 50, PERSONAS: '5',
    });
    const { settings } = (await ask('/settings', admin, { operator: 'X' })).body;
    assert.equal((await ask('/settings', admin, { operator: 'X', game: 'chess', enabled: true, delay: 5, version: settings[0].version })).status, 200);
    // Which games bot-players sit at comes from the registry; the backoffice shows their switch there.
    assert.ok((await ask('/settings', admin, { operator: 'X' })).body.personas.includes('chess'));
    const admit = await ask('/admit', bots, { game: 'chess', members: ['X'] });
    assert.deepEqual([admit.body.enabled, admit.body.persona], [true, false]);
    assert.equal((await ask('/seat', bots, { game: 'chess', count: 1 })).status, 503);
    assert.equal((await ask('/roster', admin, {})).status, 503);
    await service(t, '../players/main.mjs', players, { PLAYERS_PORT: players, PLAYERS_KEY: key('g'), PLAYERS_ADMIN: key('p') });
    let list = {};
    const timer = setInterval(async () => (list = await ask('/roster', admin, {})), 100);
    await until(() => list.body?.stats?.bots === 5);
    clearInterval(timer);
    assert.deepEqual([list.status, list.body.stats.bots, list.body.stats.store], [200, 5, 'sqlite']);
});
