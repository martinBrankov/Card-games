// The services as they run on the server (serve.mjs <name>, one process each): when one of them is away the others go
// on, and it comes back alone, with the same keys.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { PARTS } from '../../platform/services.mjs';
import { folder, freePort, PLATFORM, until } from '../../platform/test/service.mjs';

test('one service stops: the others go on, its callers wait for it, and nobody else has to start anew', async (t) => {
    const state = folder(t);
    let base;
    // all their ports in a row, below those that the system gives away
    do base = 12000 + 20 * Math.floor(Math.random() * 900); while (Math.abs(base - (await freePort())) < 20);
    const names = Object.keys(PARTS).filter((name) => name !== 'bots');
    const run = {};
    const start = async (name) => {
        const child = spawn(process.execPath, ['serve.mjs', name], { cwd: PLATFORM, stdio: ['ignore', 'pipe', 'inherit'],
            env: { ...process.env, PLATFORM_STATE: state, BASE_PORT: String(base), PUBLIC_URL: 'http://127.0.0.1/', GAMES: 'chess', SITE_SQLITE: join(state, 'site.sqlite'), DATABASE_RETRY_MS: '100000' } });
        run[name] = child;
        let ready = false;
        child.stdout.on('data', (chunk) => (ready ||= String(chunk).includes('Ready')));
        await until(() => ready || child.exitCode !== null);
        assert.ok(ready, name);
    };
    const stop = async (name) => {
        const gone = new Promise((done) => run[name].once('exit', done));
        run[name].kill();
        await gone;
    };
    t.after(async () => {
        for (const name of names) if (run[name].exitCode === null && run[name].signalCode === null) await stop(name);
    });
    await start(names[0]); // the first one makes the keys
    await Promise.all(names.slice(1).map(start));

    const guest = 'a'.repeat(64);
    const get = async (path) => (await fetch('http://127.0.0.1:' + base + path)).status;
    const check = async () => (await fetch('http://127.0.0.1:' + base + '/v1/guest', { method: 'POST', body: JSON.stringify({ action: 'check', game: 'chess', guest }) })).status;
    assert.deepEqual([await get('/site/flags.json'), await check(), await get('/games/chess/enter')], [200, 200, 200]);

    await stop('settings');
    assert.deepEqual([await get('/site/flags.json'), await check(), await get('/games/chess/enter')], [200, 200, 200], 'with what the settings said last');
    const waits = get('/site/lobby.json'); // nobody has asked for it yet
    await start('settings');
    assert.equal(await waits, 200);

    await stop('friends');
    assert.equal(await get('/site/flags.json'), 200);
    const friends = check();
    await start('friends');
    assert.equal(await friends, 200, 'the same keys');

    for (const name of ['dispatcher', 'players', 'auth']) await stop(name);
    assert.deepEqual([await get('/site/flags.json'), await check()], [200, 200]);
    assert.ok(['gateway', 'settings', 'friends'].every((name) => run[name].exitCode === null));
});
