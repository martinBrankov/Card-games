// The tickets and the sessions, as their own process.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fake, freePort, key, service } from '../../platform/test/service.mjs';

test('tickets: one use, for one game, only while the operator may still have it', async (t) => {
    let pool = 'private:X';
    const settings = await fake(t, (path, body) => {
        if (path === '/identify') return body.key === key('r') ? { operator: 'registered' } : { status: 401 };
        return pool ? { pool } : { status: 403 };
    });
    const port = await freePort();
    const [internal, demo] = [key('s'), key('x')];
    const ask = await service(t, '../auth/main.mjs', port, { AUTH_PORT: port, SETTINGS_PORT: settings.port, SERVICE_KEY: internal, PREVIEW_KEY: key('p'), OPERATOR_KEYS: JSON.stringify({ X: demo }), GAMES: 'chess,belot' });
    const launch = (auth, body) => ask('/v1/launch', auth, body);

    for (const [auth, body, status] of [
        [null, { player: 'p1', game: 'chess' }, 401], ['wrong', { player: 'p1', game: 'chess' }, 401],
        [demo, { player: '../p1', game: 'chess' }, 400], [demo, { player: 5, game: 'chess' }, 400],
        [demo, { player: 'p1', game: 'flight' }, 403], [demo, { player: 'p1', game: 'chess', mode: 'real' }, 403],
        [internal, { player: 'p1', game: 'chess' }, 401],
    ]) assert.equal((await launch(auth, body)).status, status, JSON.stringify(body));
    assert.equal((await launch(key('r'), { player: 'p1', game: 'chess' })).status, 200, 'an operator from the backoffice');

    const { ticket } = (await launch(demo, { player: 'p1', game: 'chess', name: 'Мария' })).body;
    const redeem = (token, game = 'chess') => ask('/redeem', internal, { token, game });
    assert.equal((await ask('/redeem', demo, { token: ticket, game: 'chess' })).status, 401, 'an operator`s key opens no sessions');
    assert.equal((await redeem(ticket, 'belot')).status, 403);
    const { token } = (await redeem(ticket)).body;
    assert.equal((await redeem(ticket)).status, 403, 'a second time');
    const { body: who } = await ask('/inspect', internal, { token, game: 'chess' });
    assert.deepEqual([who.operator, who.player, who.name, who.pool], ['X', 'p1', 'Мария', 'private:X']);
    assert.equal((await ask('/inspect', internal, { token: ticket, game: 'chess' })).status, 403, 'a ticket is not a session');
    assert.equal((await launch(demo, { player: 'p2', game: 'chess', name: '<b>' })).status, 200, 'a bad name is dropped, not refused');
    assert.deepEqual((await ask('/sessions', internal, { operator: 'X' })).body.sessions.map((s) => s.player), ['p1']);
    assert.deepEqual((await ask('/sessions', internal, { operator: 'Y' })).body.sessions, []);

    pool = 'shared:other'; // moved to another network
    assert.equal((await ask('/inspect', internal, { token, game: 'chess' })).status, 403);
    pool = null; // the game was switched off
    assert.equal((await ask('/inspect', internal, { token, game: 'chess' })).status, 403);
    assert.equal((await launch(demo, { player: 'p1', game: 'chess' })).status, 403);
});
