import { randomBytes } from 'node:crypto';
import { address, listen, matches, post, requireThat, secret } from './http.mjs';

const service = secret('SERVICE_KEY');
const keys = Object.entries(JSON.parse(process.env.OPERATOR_KEYS));
// Operators come from OPERATOR_KEYS (the demo's .local/keys.json) and from the backoffice's registry (POST /identify).
if (
    keys.some(([op, key]) => !/^[\w-]{1,48}$/.test(op) || typeof key !== 'string' || key.length < 32) ||
    new Set(keys.map(([, k]) => k)).size !== keys.length
)
    throw Error('Invalid operator keys');
const tickets = new Map(),
    sessions = new Map();
const resolve = (data) => post(address(process.env.POLICY_PORT) + '/resolve', service, data);
const random = () => randomBytes(32).toString('base64url');
const active = new Set(process.env.GAMES.split(','));

setInterval(() => {
    for (const store of [tickets, sessions]) {
        for (const [id, value] of store) if (value.expires <= Date.now()) store.delete(id);
    }
}, 30000).unref();

listen(Number(process.env.AUTH_PORT), async (route, auth, body) => {
    const preview = route === 'POST /preview' && process.env.PREVIEW_KEY && matches(auth, 'Bearer ' + process.env.PREVIEW_KEY);
    if (route === 'POST /v1/launch' || preview) {
        let operator = preview ? body.operator : keys.find(([, key]) => matches(auth, 'Bearer ' + key))?.[0];
        if (!preview && !operator && auth?.startsWith('Bearer ')) {
            const result = await post(address(process.env.POLICY_PORT) + '/identify', service, { key: auth.slice(7) });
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
        const active = [];
        for (const { operator, player, game, expires } of sessions.values()) {
            if (operator === body.operator && expires > Date.now()) active.push({ player, game, expires });
        }
        return { sessions: active };
    }
    const redeem = route === 'POST /redeem';
    requireThat(redeem || route === 'POST /inspect', 404);
    const record = (redeem ? tickets : sessions).get(body.token);
    requireThat(record && record.expires > Date.now() && record.game === body.game, 403);
    if (redeem) tickets.delete(body.token);
    const { pool } = await resolve({ operator: record.operator, game: record.game, name:record.name });
    requireThat(pool === record.pool, 403);
    if (!redeem) return record;
    const token = random();
    sessions.set(token, { ...record, expires: Date.now() + 3600000 });
    return { token, room:record.room, variant:record.variant };
});
