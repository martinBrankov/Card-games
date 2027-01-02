import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';

export function requireThat(condition, status = 400) {
    if (!condition) throw Object.assign(new Error('Request refused'), { status });
}

export function matches(a, b) {
    if (!a || !b) return false;
    const left = Buffer.from(a),
        right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
}

export function secret(key) {
    const value = process.env[key];
    if (!value || value.length < 32) throw new Error('Missing or short ' + key);
    return value;
}

export const address = (port) => 'http://127.0.0.1:' + port;

/** `limit`: the longest body, in characters. */
export function listen(port, handler, { limit = 65536 } = {}) {
    const server = createServer(async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', 'application/json');
        try {
            requireThat(req.headers.host === '127.0.0.1:' + port, 403);
            let raw = '';
            req.setEncoding('utf8');
            for await (const chunk of req) {
                raw += chunk;
                requireThat(raw.length <= limit, 413);
            }
            const data = raw ? JSON.parse(raw) : {};
            requireThat(data && typeof data === 'object' && !Array.isArray(data));
            // The route is the path without its query: a proxy may add one (Vercel's rewrite on admin.gamuko.com adds
            // ?host=…), and no service reads one.
            const result = await handler(req.method + ' ' + req.url.split('?')[0], req.headers.authorization, data, res, req);
            if (!res.writableEnded) res.end(JSON.stringify(result));
        } catch (error) {
            const status = error.status || (error instanceof SyntaxError ? 400 : 503);
            if (status === 503) console.error(error.message);
            res.writeHead(status).end(JSON.stringify({ error: status }));
        }
    });
    server.listen(port, '127.0.0.1', () => console.log('Ready ' + address(port)));
    return server;
}

/** A service starts anew within seconds (an update): who finds its door shut (nothing was sent) knocks again. */
const KNOCKS = 16;
export async function knock(call) {
    for (let i = 1; ; i++) {
        try {
            return await call();
        } catch (error) {
            if (error.cause?.code !== 'ECONNREFUSED' || i === KNOCKS) throw error;
            await new Promise((done) => setTimeout(done, 500));
        }
    }
}

/** A call to another service with the caller's own `authorization`; its refusal (HTTP status) is thrown as it is. */
export async function send(method, url, authorization, data, timeout = 2000) {
    const res = await fetch(url, {
        method,
        headers: { ...(authorization ? { authorization } : {}), 'content-type': 'application/json' },
        ...(method === 'GET' ? {} : { body: JSON.stringify(data ?? {}) }),
        signal: AbortSignal.timeout(timeout),
    });
    requireThat(res.ok, res.status);
    return res.json();
}

/** A call to another service of the platform; `timeout` ms (a bot-player's chess move may search for a second or two). */
export const post = (url, key, data, timeout = 2000) => send('POST', url, 'Bearer ' + key, data, timeout);
