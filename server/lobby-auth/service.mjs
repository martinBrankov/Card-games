import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { credentials, SESSION_MS } from '../../lobby/src/model/account.ts';

const derive = promisify(scrypt);
const digest = token => createHash('sha256').update(token).digest('hex');
const MAX_BODY = 4096;

/** Single-process service behind the lobby's same-origin reverse proxy. */
export function createAuth({ file, origin, now = Date.now }) {
    const site = new URL(origin);
    const secure = site.protocol === 'https:';
    if (site.origin !== origin || (!secure && !['http://127.0.0.1', 'http://localhost'].includes(site.protocol + '//' + site.hostname))) {
        throw new Error('Set LOBBY_ORIGIN to an HTTPS origin or a loopback HTTP origin, without a trailing slash');
    }
    const cookie = secure ? '__Host-lobby' : 'lobby-dev';
    const db = new DatabaseSync(file);
    db.exec(`
        CREATE TABLE IF NOT EXISTS players (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, salt BLOB NOT NULL, verifier BLOB NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
            hash TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id), expires INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
    `);
    const lookup = db.prepare('SELECT * FROM players WHERE id = ?');
    const insert = db.prepare('INSERT INTO players VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING');
    const active = db.prepare('SELECT name, expires FROM sessions JOIN players ON player = id WHERE hash = ? AND expires > ?');
    const drop = db.prepare('DELETE FROM sessions WHERE hash = ? OR expires <= ?');
    const issue = db.prepare('INSERT INTO sessions VALUES (?, ?, ?)');
    const attempts = new Map();
    let reset = 0;
    let pending = 0;

    async function handle(req, res) {
        const send = (status, data = null) => {
            res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(data));
        };
        const setCookie = token => {
            const age = token ? SESSION_MS / 1000 : 0;
            res.setHeader('Set-Cookie', `${cookie}=${token}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`);
        };
        const token = (req.headers.cookie ?? '').split(/;\s*/).find(c => c.startsWith(cookie + '='))?.slice(cookie.length + 1);
        const previous = digest(token ?? '');
        if (req.method === 'GET' && req.url === '/session') return send(200, active.get(previous, now()));
        if (req.method !== 'POST' || !['/logout', '/login', '/register'].includes(req.url)) return send(404);
        if (req.headers.origin !== origin) return send(403);
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415);
        if (req.url === '/logout') {
            drop.run(previous, now());
            setCookie('');
            return send(200);
        }
        // Only the loopback proxy can connect. It overwrites X-Real-IP on every request.
        const ip = req.headers['x-real-ip'] ?? req.socket.remoteAddress;
        if (now() >= reset) {
            attempts.clear();
            reset = now() + 60_000;
        }
        if (pending >= 4 || attempts.size >= 10000 || (attempts.get(ip) ?? 0) >= 12) return send(429);
        attempts.set(ip, (attempts.get(ip) ?? 0) + 1);
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
            size += chunk.length;
            if (size > MAX_BODY) return send(413);
            chunks.push(chunk);
        }
        let input;
        try {
            input = JSON.parse(Buffer.concat(chunks).toString());
        } catch {
            return send(400);
        }
        const user = credentials(input?.username, input?.password);
        if (!user) return send(400);
        if (pending >= 4) return send(429);
        const register = req.url === '/register';
        const player = register ? null : lookup.get(user.key);
        const salt = player?.salt ?? randomBytes(16);
        let verifier;
        pending++;
        try {
            verifier = await derive(user.password, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 ** 2 });
        } finally {
            pending--;
        }
        if (!register && (!player || !timingSafeEqual(verifier, player.verifier))) return send(401);
        const next = randomBytes(32).toString('hex');
        const expires = now() + SESSION_MS;
        db.exec('BEGIN IMMEDIATE');
        try {
            if (register && !insert.run(user.key, user.name, salt, verifier).changes) {
                db.exec('ROLLBACK');
                return send(409);
            }
            drop.run(previous, now());
            issue.run(digest(next), user.key, expires);
            db.exec('COMMIT');
        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }
        setCookie(next);
        return send(register ? 201 : 200, { name: player?.name ?? user.name, expires });
    }

    const server = createServer({ requestTimeout: 15000 }, (req, res) => {
        handle(req, res).catch(() => {
            if (!res.headersSent) res.writeHead(500);
            res.end();
        });
    });
    server.on('close', () => db.close());
    return server;
}
