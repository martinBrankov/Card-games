import { matchmaker, allowed, fillLobby, ratings } from './bots/seats.mjs';
import { flightWallet } from './flight-wallet.mjs';
import { createHmac, randomInt } from 'node:crypto';
import { acceptUpgrade } from '../associations/ws.ts';
import { Engine } from 'selected-engine';
import { address, listen, matches, post, requireThat, secret } from './http.mjs';
import { socketUrl } from './games.mjs';

const game = GAME_ID; // compile-time constant, one engine per artifact
const path = '/games/' + game;
const port = Number(process.env.GAME_PORT);
const service = secret('SERVICE_KEY');
const auth = (action, token) => post(address(process.env.AUTH_PORT) + '/' + action, service, { game, token });
const client = new URL('play.html', process.env.CLIENT_URL);
/** Behind https (the real server) the session's cookie never travels without it; the local demo has only http. */
const secure = process.env.PUBLIC_URL?.startsWith('https:') ? '; Secure' : '';
client.searchParams.set('game', game);
client.searchParams.set('server', socketUrl(port, game));
const pools = new Map();
const rated = ratings(game);
matchmaker(game, pools, (operator) => post(address(process.env.POLICY_PORT) + '/resolve', service, { game, operator }));

const server = listen(port, async (route, authorization, body, res) => {
    if (route === 'GET /enter') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader(
            'Content-Security-Policy',
            "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
        );
        return res.end(`<!doctype html><meta charset="utf-8"><body>Свързване…
        <script>
        const ticket = location.hash.slice(1);
        history.replaceState(null, '', location.pathname);
        fetch('${path}', {method:'POST', headers:{authorization:'Bearer '+ticket}})
          .then(async r => {if (!r.ok) throw Error(); location.replace((await r.json()).url)})
          .catch(() => document.body.textContent='Невалиден или изтекъл билет.');
        </script>`);
    }
    requireThat(route === 'POST ' + path, 404);
    requireThat(/^Bearer [\w-]{43}$/.test(authorization), 401);
    const { token } = await auth('redeem', authorization.slice(7));
    res.setHeader('Set-Cookie', 'session=' + token + '; HttpOnly; SameSite=Strict; Max-Age=3600; Path=' + path + secure);
    return { url: client.href };
});

// Bind a resume token to the authenticated player even within the same pool.
function seatSignature(identity, token) {
    return createHmac('sha256', service)
        .update(JSON.stringify([game, identity.pool, identity.operator, identity.player, token]))
        .digest('base64url');
}

function attach(ws, identity, token) {
    if (!pools.has(identity.pool))
        pools.set(identity.pool, { engine: new Engine({ random: () => randomInt(2 ** 40) / 2 ** 40 }), connections: 0 });
    const group = pools.get(identity.pool);
    rated.watch(group.engine);
    group.connections++;
    let closed = false,
        queue = Promise.resolve(),
        pending = 0;
    let windowStart = Date.now(),
        messages = 0;
    const wallet =
        game === 'flight' && process.env.CASINO_PORT ? flightWallet(identity, (frame) => ws.send(JSON.stringify(frame))) : null;
    const session = group.engine.connect(
        {
            send(frame) {
                wallet?.onFrame(frame);
                if (closed) return;
                if (game === 'associations' && process.env.BOT_PORT && frame.type === 'room:create' && frame.payload?.code) {
                    const { code, player } = frame.payload;
                    fillLobby(group.engine.room(code), player, identity.operator, () => !closed);
                }
                const seat = frame.payload?.token;
                if (seat) frame = { ...frame, payload: { ...frame.payload, token: seat + '.' + seatSignature(identity, seat) } };
                ws.send(JSON.stringify(frame));
            },
        },
        identity,
    );
    function stop() {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        group.connections--;
        if (wallet) wallet.disconnect(() => session.close());
        else session.close();
        ws.close(1008, 'Session closed');
    }
    function enqueue(text) {
        if (closed) return;
        if (++pending > 16) return stop();
        queue = queue
            .then(async () => {
                if (closed) return;
                await auth('inspect', token);
                if (closed || !text) return;
                const { type, payload, id } = JSON.parse(text);
                requireThat(typeof type === 'string' && type.length <= 40);
                requireThat(id === undefined || (typeof id === 'string' && id.length <= 40));
                if (type === 'room:resume') {
                    const [seat, signature, extra] = String(payload?.token).split('.');
                    if (extra !== undefined || !matches(signature, seatSignature(identity, seat))) {
                        return ws.send(JSON.stringify({ type, replyTo: id, error: 'expired', ts: Date.now() }));
                    }
                    payload.token = seat;
                }
                if (
                    game === 'associations' &&
                    type === 'room:bot' &&
                    process.env.BOT_PORT &&
                    !(await allowed(game, [identity.operator])).enabled
                ) {
                    return ws.send(JSON.stringify({ type, replyTo: id, error: 'forbidden', ts: Date.now() }));
                }
                if (wallet && !(await wallet.before({ type, payload, id }))) return;
                if (!closed) session.receive({ type, payload, id, ts: Date.now() });
            })
            .catch(stop)
            .finally(() => pending--);
    }
    const timer = setInterval(() => enqueue(null), 3000);
    ws.onMessage((text) => {
        if (Date.now() - windowStart >= 10000) {
            messages = 0;
            windowStart = Date.now();
        }
        if (++messages > 40) return stop();
        enqueue(text);
    });
    ws.onClose(stop);
}

server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    try {
        requireThat(req.headers.host === '127.0.0.1:' + port && req.url === path && !head.length);
        requireThat(!req.headers.origin || req.headers.origin === client.origin);
        const token = /(?:^|; *)session=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
        requireThat(token);
        const identity = await auth('inspect', token);
        // The player's rating at this game (chess, Belot): the opponent sees it, the matchmaker seats bots near it.
        const rating = await rated.of(identity);
        if (socket.destroyed) return;
        const ws = acceptUpgrade(req, socket, { maxMessage: 16384, heartbeat: 25000 });
        if (ws) attach(ws, rating === undefined ? identity : { ...identity, rating }, token);
    } catch {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    }
});

setInterval(() => {
    for (const [pool, group] of pools) {
        if (!group.connections && !group.engine.roomCount) {
            group.engine.dispose();
            pools.delete(pool);
        }
    }
}, 30000).unref();
