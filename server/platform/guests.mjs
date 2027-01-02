// Guests of the site: online games without an account (POST /v1/guest in server/gateway). A guest's browser keeps a random
// secret; its id and name are made from it here, so nobody can sit down as another guest or as an account (whose ids
// are Supabase's UUIDs). Guests play unrated games, are not kept in the players' database and cannot be befriended.
import { createHash } from 'node:crypto';
import { requireThat } from './http.mjs';

const PREFIX = 'guest-';

/** The guest of a browser's secret: `{ id, name }`, always the same for the same secret. */
export function guestOf(secret) {
    requireThat(typeof secret === 'string' && /^[a-f0-9]{64}$/.test(secret));
    const digest = createHash('sha256').update('gamuko guest ' + secret).digest();
    return { id: PREFIX + digest.toString('hex').slice(0, 32), name: 'Гост_' + (1000 + digest.readUInt32BE(16) % 9000) };
}

export const isGuest = (player) => typeof player === 'string' && player.startsWith(PREFIX);

/** Where a request comes from: the address our proxy (Caddy) saw, the last it adds. */
export const addressOf = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim() || req.socket?.remoteAddress;

/** At most `count` requests per address in `ms`. */
export function limiter(count, ms, clock = Date.now) {
    const calls = new Map();
    let since = clock();
    return (req) => {
        if (clock() - since >= ms) {
            calls.clear();
            since = clock();
        }
        const from = addressOf(req);
        const n = (calls.get(from) ?? 0) + 1;
        calls.set(from, n);
        requireThat(n <= count, 429);
    };
}
