import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { address, listen, matches, post, requireThat, secret } from '../http.mjs';
import { adapters } from './adapters.mjs';

const db = new DatabaseSync(process.env.PROVIDER_DB);
const keys = JSON.parse(process.env.PROVIDER_KEYS);
const authorize = (op, data) => post(address(process.env.AUTH_PORT) + '/' + op, secret('SERVICE_KEY'), data);
const casino = (path, data) => post(address(process.env.CASINO_PORT) + path, secret('GAME_KEY'), data);
db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, provider TEXT, token TEXT, operator TEXT, player TEXT
    );
    CREATE TABLE IF NOT EXISTS requests (
        provider TEXT, session TEXT, tx TEXT, fingerprint TEXT NOT NULL, result TEXT,
        PRIMARY KEY(provider,session,tx)
    );
    CREATE TABLE IF NOT EXISTS rounds (
        session TEXT, reference TEXT, PRIMARY KEY(session,reference)
    );`);
listen(Number(process.env.PROVIDER_PORT), async (route, auth, body) => {
    const provider = Object.keys(adapters).find((p) => matches(auth, 'Bearer ' + keys[p]));
    requireThat(provider, 401);
    const adapter = adapters[provider];
    const game = adapter.game;
    if (route === 'POST /launch') {
        const { token } = await authorize('redeem', { game, token: body.ticket });
        const { operator, player } = await authorize('inspect', { game, token });
        const session = randomUUID();
        db.prepare('INSERT INTO sessions VALUES (?,?,?,?,?)').run(session, provider, token, operator, player);
        return { session, game };
    }
    requireThat(route === 'POST /callback', 404);
    const { session } = body;
    requireThat(typeof session === 'string');
    const info = db.prepare('SELECT * FROM sessions WHERE id=? AND provider=?').get(session, provider);
    requireThat(info, 403);
    const { action, reference, amount, transaction } = adapter.normalize(body);
    for (const id of [reference, transaction]) requireThat(typeof id === 'string' && /^[\w-]{1,72}$/.test(id));
    requireThat(
        Number.isSafeInteger(amount) && amount >= 0 && amount <= 100000000 && (action !== 'bet' || (amount > 0 && amount <= 100000))
    );
    const fingerprint = createHash('sha256')
        .update(JSON.stringify([action, reference, amount]))
        .digest('hex');
    const scope = [provider, session, transaction];
    const old = db.prepare('SELECT * FROM requests WHERE provider=? AND session=? AND tx=?').get(...scope);
    if (old) {
        requireThat(old.fingerprint === fingerprint, 409);
        if (old.result) return JSON.parse(old.result);
    }
    if (action === 'bet') await authorize('inspect', { game, token: info.token });
    else requireThat(db.prepare('SELECT 1 FROM rounds WHERE session=? AND reference=?').get(session, reference), 403);
    db.prepare('INSERT OR IGNORE INTO requests VALUES (?,?,?,?,NULL)').run(...scope, fingerprint);
    const claimed = db.prepare('SELECT fingerprint FROM requests WHERE provider=? AND session=? AND tx=?').get(...scope);
    requireThat(claimed.fingerprint === fingerprint, 409);
    const common = { operator: info.operator, player: info.player, game, reference: provider + ':' + session + ':' + reference };
    const result =
        action === 'bet'
            ? await casino('/bet', { ...common, stake: amount, metadata: { provider, transaction, reference } })
            : await casino('/close', { ...common, action, paid: amount, detail: { provider, transaction, reference } });
    if (action === 'bet' && result.status === 'open') db.prepare('INSERT OR IGNORE INTO rounds VALUES (?,?)').run(session, reference);
    const reply = adapter.reply(result);
    db.prepare('UPDATE requests SET result=? WHERE provider=? AND session=? AND tx=?').run(JSON.stringify(reply), ...scope);
    return reply;
});
