// Tickets and sessions. A ticket is good once, for 30 s; it becomes a session, which lasts as long as its player is there.
// The sessions are kept in a file (AUTH_DB), so this service may start anew while people play. Who has to go to another
// instance gets a new ticket for it from their session (POST /move): nobody signs in again.
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { address, knock, listen, matches, post, requireThat, secret } from '../platform/http.mjs';

const service = secret('SERVICE_KEY');
const keys = Object.entries(JSON.parse(process.env.OPERATOR_KEYS));
// Operators come from OPERATOR_KEYS (the demo's .local/keys.json) and from the backoffice's registry (POST /identify).
if (
    keys.some(([op, key]) => !/^[\w-]{1,48}$/.test(op) || typeof key !== 'string' || key.length < 32) ||
    new Set(keys.map(([, k]) => k)).size !== keys.length
)
    throw Error('Invalid operator keys');
const tickets = new Map();
/** A session ends this long after its player was seen last. */
const SESSION_MS = 3600000;
/** …and is written down again at most this often. */
const TOUCH_MS = 600000;
/** The sessions by their token; the file has only its hash. */
const sessions = (() => {
    const db = new DatabaseSync(process.env.AUTH_DB || ':memory:');
    db.exec(`PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, operator TEXT NOT NULL, expires INTEGER NOT NULL, value TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS sessions_operator ON sessions(operator, expires);`);
    const hash = (token) => createHash('sha256').update(String(token)).digest('hex');
    const read = (row) => row && { ...JSON.parse(row.value), expires: row.expires };
    const [get, set, touch, drop, of] = ['SELECT * FROM sessions WHERE id=?', 'INSERT INTO sessions(id,operator,expires,value) VALUES(?,?,?,?)',
        'UPDATE sessions SET expires=? WHERE id=?', 'DELETE FROM sessions WHERE expires<=?', 'SELECT * FROM sessions WHERE operator=? AND expires>?'].map((sql) => db.prepare(sql));
    return {
        get: (token) => read(get.get(hash(token))),
        set: (token, { expires, ...value }) => set.run(hash(token), value.operator, expires, JSON.stringify(value)),
        touch: (token, expires) => touch.run(expires, hash(token)),
        sweep: () => drop.run(Date.now()),
        of: (operator) => of.all(operator, Date.now()).map(read),
    };
})();
const resolve = (data) => knock(() => post(address(process.env.SETTINGS_PORT) + '/resolve', service, data));
const random = () => randomBytes(32).toString('base64url');
const active = new Set(process.env.GAMES.split(','));

setInterval(() => {
    for (const [id, value] of tickets) if (value.expires <= Date.now()) tickets.delete(id);
    sessions.sweep();
}, 30000).unref();

listen(Number(process.env.AUTH_PORT), async (route, auth, body) => {
    const preview = route === 'POST /preview' && process.env.PREVIEW_KEY && matches(auth, 'Bearer ' + process.env.PREVIEW_KEY);
    if (route === 'POST /v1/launch' || preview) {
        let operator = preview ? body.operator : keys.find(([, key]) => matches(auth, 'Bearer ' + key))?.[0];
        if (!preview && !operator && auth?.startsWith('Bearer ')) {
            const result = await knock(() => post(address(process.env.SETTINGS_PORT) + '/identify', service, { key: auth.slice(7) }));
            operator = result.operator;
        }
        requireThat(operator, 401);
        const { player, game } = body;
        requireThat(typeof player === 'string' && /^[\w-]{1,80}$/.test(player));
        requireThat(active.has(game) && (!body.mode || body.mode === 'demo'), 403);
        // A display name for the other players (the site's lobby name), optional.
        const name = typeof body.name === 'string' && /^[\p{L}\p{N}_-]{1,24}$/u.test(body.name) ? body.name : undefined;
        const identity = { operator, player, game, ...(name ? { name } : {}) };
        if (preview && typeof body.room === 'string' && /^[a-f0-9-]{36}$/.test(body.room)) identity.room = body.room;
        if (identity.room && Number.isInteger(body.privateBots) && body.privateBots > 0) identity.privateBots = body.privateBots;
        if (identity.room && Number.isInteger(body.privatePlayers) && body.privatePlayers >= 2) identity.privatePlayers = body.privatePlayers;
        // A table nickname is presentation only, never the name used by access checks.
        if (identity.room && typeof body.display === 'string' && body.display.length <= 24) identity.display = body.display;
        if (preview && game === 'tabla' && ['dilbara','tapa'].includes(body.variant)) identity.variant = body.variant;
        const { pool } = await resolve(identity);
        const ticket = random();
        tickets.set(ticket, { ...identity, pool, expires: Date.now() + 30000 });
        return { ticket, game, mode: 'demo', expiresIn: 30 };
    }
    requireThat(matches(auth, 'Bearer ' + service), 401);
    if (route === 'POST /sessions') {
        requireThat(typeof body.operator === 'string');
        return { sessions: sessions.of(body.operator).map(({ player, game, expires }) => ({ player, game, expires })) };
    }
    // Who holds a ticket, without using it up: the dispatcher picks the instance by it.
    if (route === 'POST /peek') {
        const record = tickets.get(body.token);
        requireThat(record && record.expires > Date.now() && record.game === body.game, 403);
        return { operator: record.operator, player: record.player, room: record.room };
    }
    // A player whose instance drains: the same identity, a new ticket.
    if (route === 'POST /move') {
        const record = sessions.get(body.token);
        requireThat(record && record.expires > Date.now() && record.game === body.game, 403);
        const ticket = random();
        tickets.set(ticket, { ...record, expires: Date.now() + 30000 });
        return { ticket, operator: record.operator, player: record.player, room: record.room };
    }
    const redeem = route === 'POST /redeem';
    requireThat(redeem || route === 'POST /inspect', 404);
    const record = (redeem ? tickets : sessions).get(body.token);
    requireThat(record && record.expires > Date.now() && record.game === body.game, 403);
    if (redeem) tickets.delete(body.token);
    const { pool } = await resolve({ operator: record.operator, game: record.game, name:record.name });
    requireThat(pool === record.pool, 403);
    if (!redeem) {
        // whoever plays keeps the session, however long the game is
        const expires = Date.now() + SESSION_MS;
        if (expires - record.expires > TOUCH_MS) {
            sessions.touch(body.token, expires);
            record.expires = expires;
        }
        return record;
    }
    const token = random();
    sessions.set(token, { ...record, expires: Date.now() + SESSION_MS });
    return { token, room:record.room, variant:record.variant };
});
