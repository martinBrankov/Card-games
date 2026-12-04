/**
 * „Съзвучия“ authoritative WebSocket server.
 *
 *   node --experimental-strip-types server/associations/server.mjs      (Node ≥ 22.6; plain `node` from 24)
 *   PORT=8787  ALLOWED_ORIGINS=https://martinbrankov.github.io  (comma list; empty = any origin, for local use)
 *
 * It validates identity (session token), room, round, phase and move, computes points once and sends every
 * client its own `assoc:view` – the target and other answers are only in the view after the reveal.
 * The rules live in app/src/game/associations/engine.ts (the same file the offline game uses).
 */
import { createServer as httpServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as E from '../../app/src/game/associations/engine.ts';
import { accept } from './ws.mjs';

const ROOM_TTL = 2 * 60 * 60_000;
const MAX_ROOMS = 500;
const RATE = { window: 5000, max: 40 };
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function createAssociationsServer({ now = () => Date.now(), allowedOrigins = [], random = Math.random } = {}) {
    /** @type {Map<string, {room: any, conns: Map<string, Set<any>>, touched: number}>} */
    const rooms = new Map();

    const newCode = () => {
        for (;;) {
            const code = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');
            if (!rooms.has(code)) return code;
        }
    };
    const reply = (conn, msg, patch) => conn.send(JSON.stringify({ type: msg.type, replyTo: msg.id, ts: now(), ...patch }));
    const fail = (conn, msg, error) => reply(conn, msg, { error });

    function push(entry) {
        for (const [playerId, set] of entry.conns) {
            const view = E.viewFor(entry.room, playerId, now());
            const text = JSON.stringify({ type: 'assoc:view', payload: view, ts: now() });
            for (const c of set) c.send(text);
        }
    }

    function attach(entry, playerId, conn) {
        const set = entry.conns.get(playerId) ?? new Set();
        set.add(conn);
        entry.conns.set(playerId, set);
        conn.session = { entry, playerId };
        E.setConnected(entry.room, playerId, true);
    }

    function detach(conn) {
        const s = conn.session;
        if (!s) return;
        conn.session = null;
        const set = s.entry.conns.get(s.playerId);
        set?.delete(conn);
        if (set && set.size === 0) {
            s.entry.conns.delete(s.playerId);
            E.setConnected(s.entry.room, s.playerId, false);
            push(s.entry);
        }
    }

    const str = (v, max) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

    function handle(conn, raw) {
        // rate limit per connection
        const t = now();
        conn.hits = (conn.hits ?? []).filter((x) => t - x < RATE.window);
        if (conn.hits.push(t) > RATE.max) return conn.close(1008, 'rate limit');
        let msg;
        try { msg = JSON.parse(raw); } catch { return; }
        if (!msg || typeof msg.type !== 'string' || msg.type.length > 40) return;
        const p = msg.payload && typeof msg.payload === 'object' ? msg.payload : {};
        const s = conn.session;

        switch (msg.type) {
            case 'assoc:create': {
                if (conn.session) return fail(conn, msg, 'Вече си в стая.');
                const token = str(p.token, 80);
                if (!token) return fail(conn, msg, E.ERRORS.badToken);
                if (rooms.size >= MAX_ROOMS) return fail(conn, msg, 'Сървърът е зает. Опитай по-късно.');
                const made = E.createRoom(newCode(), p.name, token, random);
                if (!made.ok) return fail(conn, msg, made.error);
                const entry = { room: made.room, conns: new Map(), touched: t };
                rooms.set(made.room.code, entry);
                attach(entry, made.playerId, conn);
                reply(conn, msg, { payload: { code: made.room.code, playerId: made.playerId } });
                return push(entry);
            }
            case 'assoc:join':
            case 'assoc:resume': {
                if (conn.session) return fail(conn, msg, 'Вече си в стая.');
                const code = str(p.code, 12)?.toUpperCase();
                const token = str(p.token, 80);
                const entry = code ? rooms.get(code) : null;
                if (!entry) return fail(conn, msg, E.ERRORS.notFound);
                if (!token) return fail(conn, msg, E.ERRORS.badToken);
                entry.touched = t;
                if (msg.type === 'assoc:resume' && !entry.room.players.some((x) => x.token === token)) return fail(conn, msg, E.ERRORS.badToken);
                const joined = E.join(entry.room, p.name, token);
                if (!joined.ok) return fail(conn, msg, joined.error);
                attach(entry, joined.playerId, conn);
                reply(conn, msg, { payload: { code, playerId: joined.playerId } });
                return push(entry);
            }
        }

        if (!s) return fail(conn, msg, E.ERRORS.notFound);
        const { entry, playerId } = s;
        entry.touched = t;
        let res;
        switch (msg.type) {
            case 'assoc:start': res = E.start(entry.room, playerId, t); break;
            case 'assoc:hints': res = E.submitHints(entry.room, playerId, p.round, p.cards, p.hints, t); break;
            case 'assoc:answer': res = E.submitAnswer(entry.room, playerId, p.round, p.cards, t); break;
            case 'assoc:leave': E.leave(entry.room, playerId); detach(conn); reply(conn, msg, { payload: {} }); return push(entry);
            case 'assoc:sync': res = { ok: true }; break;
            default: return fail(conn, msg, 'Непозната заявка.');
        }
        if (!res.ok) fail(conn, msg, res.error);
        else reply(conn, msg, { payload: {} });
        push(entry);
    }

    const http = httpServer((req, res) => {
        if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
        res.writeHead(404); res.end();
    });
    accept(http, {
        verifyOrigin: (origin) => allowedOrigins.length === 0 || (origin !== undefined && allowedOrigins.includes(origin)),
        onConnection(conn) {
            conn.onMessage = (raw) => handle(conn, raw);
            conn.onClose = () => detach(conn);
        },
    });

    /** Deadlines and room expiry; call from a timer (the server does it every 500 ms). */
    function sweep() {
        const t = now();
        for (const [code, entry] of rooms) {
            if (t - entry.touched > ROOM_TTL && entry.conns.size === 0) { rooms.delete(code); continue; }
            if (E.tick(entry.room, t)) push(entry);
        }
    }
    const timer = setInterval(sweep, 500);
    timer.unref?.();

    return { http, rooms, sweep, close: () => { clearInterval(timer); http.close(); http.closeAllConnections?.(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const port = Number(process.env.PORT ?? 8787);
    const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const server = createAssociationsServer({ allowedOrigins, random: () => randomBytes(4).readUInt32BE() / 4294967296 });
    server.http.listen(port, () => console.log(`Съзвучия server on :${port}${allowedOrigins.length ? ` (origins: ${allowedOrigins.join(', ')})` : ' (any origin)'}`));
}
