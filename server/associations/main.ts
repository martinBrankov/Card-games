/**
 * The real „Съзвучия“ server: the same AssociationsServer the page runs for the demo, behind a WebSocket.
 * Start: `node server/associations/start.mjs` (see README.md). Settings come from the environment:
 *
 *   PORT=8787  HOST=0.0.0.0
 *   TLS_CERT=…/fullchain.pem TLS_KEY=…/privkey.pem   → wss:// directly (else run it behind an HTTPS proxy)
 *   ALLOWED_ORIGINS=https://martinbrankov.github.io,http://localhost:5173   (pages that may connect; "*" = any)
 */
import { readFileSync } from 'node:fs';
import { createServer as createHttp, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { AssociationsServer } from '../../app/src/game/associations/server';
import type { WireMessage } from '../../app/src/game/base/GameNetwork';
import { whenQuiet } from '../quiet.mjs';
import { acceptUpgrade } from './ws';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '0.0.0.0';
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://martinbrankov.github.io,http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
/** Messages a connection may send per window before it is closed (a game needs a few per minute). */
const RATE = { messages: 40, window: 10_000 };

/** Tests only: all phase times × this (e.g. 0.01). */
const SCALE = Number(process.env.TIME_SCALE ?? 1);

const log = (line: string) => console.log(`${new Date().toISOString()} ${line}`);
const rules = SCALE === 1 ? undefined : { clueTime: 60_000 * SCALE, guessTime: 45_000 * SCALE, revealTime: 8_000 * SCALE };
const game = new AssociationsServer({ log, rules, botDelay: SCALE === 1 ? undefined : [50, 100] });

function originAllowed(origin: string | undefined): boolean {
    if (ORIGINS.includes('*')) return true;
    return !origin || ORIGINS.includes(origin);
}

/** A frame from the client: an object with a type, small payload; anything else is ignored. */
function parse(text: string): WireMessage | null {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        return null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const msg = data as Partial<WireMessage>;
    if (typeof msg.type !== 'string' || msg.type.length > 40) return null;
    if (msg.id !== undefined && (typeof msg.id !== 'string' || msg.id.length > 40)) return null;
    return { type: msg.type, payload: msg.payload, id: msg.id, ts: Date.now() };
}

function onRequest(req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' });
    res.end(`Съзвучия – сървър работи (${game.roomCount} стаи)\n`);
}

const tls = process.env.TLS_CERT && process.env.TLS_KEY ? { cert: readFileSync(process.env.TLS_CERT), key: readFileSync(process.env.TLS_KEY) } : null;
const http = tls ? createHttps(tls, onRequest) : createHttp(onRequest);

let people = 0;
http.on('upgrade', (req, socket) => {
    if (!originAllowed(req.headers.origin)) {
        log(`refused origin ${req.headers.origin}`);
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        return;
    }
    const ws = acceptUpgrade(req, socket, { maxMessage: 16 * 1024, heartbeat: 25_000 });
    if (!ws) return;
    people++;
    const session = game.connect({ send: (msg) => ws.send(JSON.stringify(msg)) });
    let windowStart = Date.now();
    let count = 0;
    ws.onMessage((text) => {
        const now = Date.now();
        if (now - windowStart > RATE.window) {
            windowStart = now;
            count = 0;
        }
        if (++count > RATE.messages) return ws.close(1008, 'Too many messages');
        const msg = parse(text);
        if (msg) session.receive(msg);
    });
    ws.onClose(() => {
        people--;
        session.close();
    });
});

http.listen(PORT, HOST, () => log(`Съзвучия: ${tls ? 'wss' : 'ws'}://${HOST}:${PORT} (origins: ${ORIGINS.join(' ')})`));

function stop(): void {
    log('stopping');
    game.dispose();
    http.close();
    process.exit(0);
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, stop);
// A new version (server/deploy/update.sh). A minute: whoever lost the connection comes back to the room.
process.on('SIGUSR2', whenQuiet(() => people, stop, { rounds: 12, log }));
