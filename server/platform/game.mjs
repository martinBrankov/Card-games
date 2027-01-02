import { matchmaker, tablePersonas, allowed, botSeats, fillLobby } from './seats.mjs';
import { ratings } from './ratings.mjs';
import { addressOf, isGuest, limiter } from './guests.mjs';
import { flightWallet } from './flight-wallet.mjs';
import { createHmac, randomFillSync, randomInt } from 'node:crypto';
import { acceptUpgrade } from '../associations/ws.ts';
import { engines } from 'selected-engine';
import { listen, matches, requireThat, secret } from './http.mjs';
import { ask, inFleet } from './hub.mjs';
import { seatHash } from './seat-hash.mjs';
import { TABLE_GAMES, processOf, socketUrl } from './games.mjs';

// The games of this process (games.mjs, build.mjs): some with a server of their own, the others at the common tables.
const GAMES = Object.keys(engines);
/** At the common tables (app/src/game/online)? */
const atTables = (game) => TABLE_GAMES.includes(game);
/** Messages of one player: in 10 s, and waiting. A moving game at the tables sends many. */
const limitOf = (game) => (!atTables(game) ? { messages: 40, pending: 16 } : processOf(game) === 'arcade' ? { messages: 700, pending: 80 } : { messages: 150, pending: 30 });
/** A session is asked about this often, ms: so long may a stopped game or operator go on for whoever plays already. */
const CHECK_MS = Number(process.env.SESSION_CHECK_MS || 30000);
/** With money at stake: this often and before every message. */
const WALLET_CHECK_MS = 3000;
/** A check without an answer (slow, down) is no refusal: the player stays this long after the last good one, ms. */
const GRACE_MS = 120000;
/** Writes that the checks get no answer, at most every 10 s: with many players each would say it. */
let complained = 0;
function complain(error) {
    if (Date.now() - complained < 10000) return;
    complained = Date.now();
    console.error('session check without an answer, the players stay:', error.status || error.message);
}
/** The bots of a pool's tables: asked again this often, ms. */
const BOTS_MS = 10000;
if (GAMES.some(atTables)) {
    // Shuffles and dice of every game, also where its rules take the default: from the system's random source.
    const numbers = new Uint32Array(2048);
    let next = numbers.length;
    Math.random = () => {
        if (next === numbers.length) {
            randomFillSync(numbers);
            next = 0;
        }
        return numbers[next++] / 2 ** 32;
    };
}
/** Whose players have profiles on the site (friends, invitations): the operator of the site itself, as in server/gateway. */
const SITE_OPERATOR = process.env.SITE_OPERATOR || 'gamuko';
/** The path of a game as the browser sees it: an instance has a prefix of its own (`/s92/games/chess`). */
const pathOf = (game) => (process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).pathname : '/') + 'games/' + game;
const port = Number(process.env.GAME_PORT);
const service = secret('SERVICE_KEY');
const auth = (action, token, game) => ask('auth', '/' + action, { game, token });
const client = new URL('play.html', process.env.CLIENT_URL);
/** The site's pages, and the same pages on an iPhone: there the app has them at capacitor://<site>. */
const ORIGINS = [client.origin, client.origin.replace(/^https:/, 'capacitor:')];
/** Behind https (the real server) the session's cookie never travels without it; the local demo has only http. */
const secure = process.env.PUBLIC_URL?.startsWith('https:') ? '; Secure' : '';
/** Per game: its pools, its ratings, the page that plays it. */
const played = new Map(
    GAMES.map((game) => {
        const url = new URL(client);
        url.searchParams.set('game', game);
        url.searchParams.set('server', socketUrl(port, game));
        const pools = new Map();
        matchmaker(game, pools, (operator) => ask('settings', '/resolve', { game, operator, table: true }));
        if (atTables(game)) tablePersonas(game, pools);
        return [game, { game, pools, rated: ratings(game), url: url.href }];
    }),
);

/** Which bots the operators of a pool allow at its tables. */
async function refreshBots(game, group) {
    const members = [...new Set(group.members.values())];
    if (!group.private && members.length) group.bots = await allowed(game, members);
}
if (GAMES.some(atTables))
    setInterval(() => {
        for (const { game, pools } of played.values()) if (atTables(game)) for (const group of pools.values()) void refreshBots(game, group);
    }, BOTS_MS).unref();

const sessionOf = (req) => /(?:^|; *)session=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
const poolOf = (identity) => identity.room || identity.variant ? JSON.stringify([identity.pool, identity.room, identity.variant]) : identity.pool;

const server = listen(port, async (route, authorization, body, res, req) => {
    const enter = /^GET \/games\/([\w-]+)\/enter$/.exec(route)?.[1];
    if (enter) {
        requireThat(played.has(enter), 404);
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
        fetch('${pathOf(enter)}', {method:'POST', headers:{authorization:'Bearer '+ticket}})
          .then(async r => {if (!r.ok) throw Error(); location.replace((await r.json()).url)})
          .catch(() => document.body.textContent='Невалиден или изтекъл билет.');
        </script>`);
    }
    // The lobby asks whether the player of this session still has an unfinished game here.
    const asked = /^GET \/games\/([\w-]+)$/.exec(route)?.[1];
    if (asked) {
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Origin', ORIGINS.includes(req.headers.origin) ? req.headers.origin : client.origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        requireThat(played.has(asked), 404);
        const token = sessionOf(req);
        requireThat(token, 401);
        const identity = await auth('inspect', token, asked);
        return { table: played.get(asked).pools.get(poolOf(identity))?.engine.openTable?.(identity) ?? null };
    }
    const game = /^POST \/games\/([\w-]+)$/.exec(route)?.[1];
    requireThat(played.has(game), 404);
    requireThat(/^Bearer [\w-]{43}$/.test(authorization), 401);
    const { token, room, variant } = await auth('redeem', authorization.slice(7), game);
    res.setHeader('Set-Cookie', 'session=' + token + '; HttpOnly; SameSite=Strict; Max-Age=43200; Path=' + pathOf(game) + secure);
    const url = new URL(played.get(game).url);
    if (room) url.searchParams.set('private','1');
    if (variant) url.searchParams.set('variant',variant);
    return { url: url.href };
});

// Bind a resume token to the authenticated player even within the same pool.
function seatSignature(game, identity, token) {
    return createHmac('sha256', service)
        .update(JSON.stringify([game, identity.pool, identity.room, identity.variant, identity.operator, identity.player, token]))
        .digest('base64url');
}

/** Who watches (app/src/game/online/watching.ts) has no session: the code of the link is all they know. */
const WATCH = { connections: 300, perAddress: 40, hello: 8000, slow: 64_000, stuck: 1_000_000, code: /^[a-f0-9-]{36}$/ };
const admit = limiter(90, 60000);
const watchers = new Map(); // open connections by address
let watching = 0;
/** One view goes to many viewers: written once. */
const written = new WeakMap();
const textOf = (frame) => {
    if (!written.has(frame)) written.set(frame, JSON.stringify(frame));
    return written.get(frame);
};

function watch(req, socket, { pools }) {
    const from = addressOf(req);
    requireThat(watching < WATCH.connections && (watchers.get(from) ?? 0) < WATCH.perAddress, 429);
    admit(req);
    const ws = acceptUpgrade(req, socket, { maxMessage: 256, heartbeat: 25000 });
    if (!ws) return;
    let show = null;
    // A slow phone misses pictures between two events of a moving game (the newest one waits); one that takes nothing goes.
    let late = null, later;
    const peer = {
        send: (frame) => {
            if (ws.buffered > WATCH.stuck) return ws.close(1013, 'Too slow');
            const picture = frame.type === 'table:view' && !frame.payload.events?.length && !frame.payload.until;
            clearTimeout(later);
            late = picture && ws.buffered > WATCH.slow ? frame : null;
            if (late) later = setTimeout(() => peer.send(late), 300);
            else ws.send(textOf(frame));
        },
    };
    const over = () => {
        peer.send({ type: 'watch:over', payload: { reason: 'ended' }, ts: Date.now() });
        ws.close(1000, 'No such table');
    };
    watching++;
    watchers.set(from, (watchers.get(from) ?? 0) + 1);
    const hello = setTimeout(() => ws.close(1008, 'No code'), WATCH.hello);
    ws.onMessage((text) => {
        // the code and nothing else: a viewer never reaches the game
        if (show) return ws.close(1008, 'Only watching');
        clearTimeout(hello);
        let code;
        try {
            const { type, payload } = JSON.parse(text);
            if (type === 'watch:join' && WATCH.code.test(payload?.code)) code = payload.code;
        } catch {
            /* not a message of ours */
        }
        if (!code) return ws.close(1008, 'No code');
        for (const { engine } of pools.values()) if ((show = engine.watch?.(code, peer))) return;
        over();
    });
    ws.onClose(() => {
        clearTimeout(hello);
        clearTimeout(later);
        show?.close();
        watching--;
        const left = watchers.get(from) - 1;
        if (left) watchers.set(from, left);
        else watchers.delete(from);
    });
}

// ---- draining (instance.mjs): a newer version runs beside this one. A game that is played goes on to its end; whoever
// looks for one, or asks for the next, gets a ticket for the other instance and the page goes there (`server:move`).
let draining = false;
/** Everybody connected, to send them on. */
const attached = new Set();
/** Messages that begin something new. */
const BEGINS = /^(?:table|chess|belot|flight):join$|^room:create$/;
/** Who only looks at a finished game is sent on after this long. */
const IDLE_MS = 180000;
/** A page that does not know `server:move` stays: then its message is answered here after all. */
const STAYS_MS = 5000;

let sockets = 0;
function attach(ws, identity, token, { game, pools, rated }) {
    // Only the signed-in ticket determines the queue. Never take a room id from a websocket frame.
    const pool = poolOf(identity);
    const limit = limitOf(game);
    if (!pools.has(pool)) {
        const group = { privateBots: identity.privateBots ?? 0, private: !!identity.room, connections: 0, members: new Map(), /** Who came, for `seated`: now connected, and everybody. */ players: new Map(), seats: new Map(), bots: { enabled: false, delay: 10 } };
        group.engine = engines[game]({ private: group.private, privateBots: group.privateBots, players: identity.privatePlayers, variant: identity.variant, random: () => randomInt(2 ** 40) / 2 ** 40, bots: () => ({ enabled: group.bots.enabled, delay: group.bots.delay * 1000 }) });
        pools.set(pool, group);
    }
    const group = pools.get(pool);
    const socket = ++sockets;
    group.members.set(socket, identity.operator);
    group.players.set(socket, identity);
    if (group.engine.openTable) group.seats.set(identity.player + '\n' + identity.operator, identity);
    if (atTables(game)) void refreshBots(game, group);
    rated.watch(group.engine);
    if (process.env.BOT_PORT) botSeats(game, group.engine);
    group.connections++;
    let closed = false,
        queue = Promise.resolve(),
        pending = 0,
        trusted = Date.now(),
        checking = null;
    let windowStart = Date.now(),
        messages = 0;
    const wallet =
        game === 'flight' && process.env.CASINO_PORT ? flightWallet(identity, (frame) => ws.send(JSON.stringify(frame))) : null;
    /** Looks for players now; when the last game ended (or the connection began). */
    let searching = false,
        idle = Date.now(),
        moving = null;
    const unfinished = () => group.engine.openTable?.(identity) ?? null;
    /** Sends the player to another instance. False: there is none, or the page did not go. */
    function move() {
        return (moving ??= ask('fleet', '/move', { token, game, from: process.env.INSTANCE_ID }, 6000)
            .then(({ url }) => {
                if (closed) return true;
                ws.send(JSON.stringify({ type: 'server:move', payload: { url }, ts: Date.now() }));
                return new Promise((done) => setTimeout(() => done(closed), STAYS_MS));
            })
            .catch(() => false)
            .finally(() => (moving = null)));
    }
    /** Called every now and then while the instance drains. */
    function sendOn() {
        if (unfinished()) return void (idle = Date.now());
        if (searching || (group.engine.openTable && Date.now() - idle > IDLE_MS)) void move();
    }
    attached.add(sendOn);
    const session = group.engine.connect(
        {
            send(frame) {
                wallet?.onFrame(frame);
                if (closed) return;
                if (/^(?:table|chess|belot|match):waiting$/.test(frame.type)) searching = true;
                else if (/:(?:start|view|found)$/.test(frame.type)) searching = false;
                // the rooms of this game never end: between two rounds
                if (draining && game === 'flight' && frame.type === 'flight:view' && frame.payload?.phase === 'crashed' && !moving) setTimeout(() => !closed && void move(), 2500);
                if (game === 'associations' && process.env.BOT_PORT && frame.type === 'room:create' && frame.payload?.code) {
                    const { code, player } = frame.payload;
                    fillLobby(group.engine.room(code), player, identity.operator, () => !closed);
                }
                const seat = frame.payload?.token;
                if (seat) frame = { ...frame, payload: { ...frame.payload, token: seat + '.' + seatSignature(game, identity, seat) } };
                ws.send(JSON.stringify(frame));
            },
        },
        identity,
    );
    function stop() {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        attached.delete(sendOn);
        group.connections--;
        group.members.delete(socket);
        group.players.delete(socket);
        if (wallet) wallet.disconnect(() => session.close());
        else session.close();
        ws.close(1008, 'Session closed');
    }
    /** Asks whether the session still holds, one question at a time. Rejects when it is refused, or in doubt for too long. */
    function check() {
        return (checking ??= auth('inspect', token, game)
            .then(
                ({ expires }) => {
                    trusted = Date.now();
                    identity.expires = expires;
                },
                (error) => {
                    const now = Date.now();
                    // with money at stake every doubt ends the session
                    if (wallet || error.status < 500 || now - trusted > GRACE_MS || now >= identity.expires) throw error;
                    complain(error);
                },
            )
            .finally(() => (checking = null)));
    }
    function enqueue(text) {
        if (closed) return;
        if (++pending > limit.pending) return stop();
        queue = queue
            .then(async () => {
                if (closed) return;
                if (wallet) await check();
                if (closed) return;
                const { type, payload, id } = JSON.parse(text);
                requireThat(typeof type === 'string' && type.length <= 40);
                requireThat(id === undefined || (typeof id === 'string' && id.length <= 40));
                if (type === 'room:resume') {
                    const [seat, signature, extra] = String(payload?.token).split('.');
                    if (extra !== undefined || !matches(signature, seatSignature(game, identity, seat))) {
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
                if (draining && BEGINS.test(type) && !Number.isInteger(payload?.resume) && !unfinished() && ((await move()) || closed)) return;
                if (wallet && !(await wallet.before({ type, payload, id }))) return;
                if (!closed) session.receive({ type, payload, id, ts: Date.now() });
            })
            .catch(stop)
            .finally(() => pending--);
    }
    const timer = setInterval(() => check().catch(stop), wallet ? WALLET_CHECK_MS : CHECK_MS);
    ws.onMessage((text) => {
        if (Date.now() - windowStart >= 10000) {
            messages = 0;
            windowStart = Date.now();
        }
        if (++messages > limit.messages) return stop();
        enqueue(text);
    });
    ws.onClose(stop);
}

server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    try {
        const [, game, viewer] = /^\/games\/([\w-]+)(\?watch)?$/.exec(req.url) ?? [];
        const place = played.get(game);
        requireThat(req.headers.host === '127.0.0.1:' + port && place && !head.length);
        requireThat(!req.headers.origin || ORIGINS.includes(req.headers.origin));
        if (viewer) return watch(req, socket, place);
        const token = sessionOf(req);
        requireThat(token);
        const identity = await auth('inspect', token, place.game);
        if (identity.room && isGuest(identity.player) && identity.display) identity.name = identity.display;
        if (identity.operator === SITE_OPERATOR && identity.name && !isGuest(identity.player)) identity.contact = identity.player;
        // The player's games so far at this game: the others see them before they play, the matchmaker seats bots near the rating.
        const known = await place.rated.of(identity);
        if (socket.destroyed) return;
        const ws = acceptUpgrade(req, socket, { maxMessage: 16384, heartbeat: 25000 });
        if (ws) attach(ws, { ...identity, ...known }, token, place);
    } catch {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    }
});

/** For the instance, before a new version starts: the connected players, and the tables that wait for somebody to come back. */
const people = () => [...played.values()].flatMap(({ pools }) => [...pools.values()]).reduce((sum, { connections, engine }) => sum + (connections || engine.roomCount), 0);
/** Who sits at an unfinished game here, also while they are away: the hub sends them back to it. */
const seated = () => [...played.values()].flatMap(({ game, pools }) => [...pools.values()].flatMap((group) =>
    [...group.seats.values()].filter((identity) => {
        if (group.engine.openTable(identity)) return true;
        if (![...group.players.values()].includes(identity)) group.seats.delete(identity.player + '\n' + identity.operator);
        return false;
    }).map(({ operator, player }) => seatHash(operator, player, game))));
const waitingFor = () => Object.fromEntries([...played.values()].map(({ game, pools }) =>
    [game, [...pools.values()].reduce((sum, { private: own, engine }) => sum + (own ? 0 : engine.waitingIds?.length ?? 0), 0)]).filter(([, n]) => n));
process.on('message', (message) => {
    if (message === 'people') process.send(people());
    if (message === 'state') process.send({ people: people() + watching, waiting: waitingFor(), seated: seated() });
    if (message === 'drain' || message === 'open') {
        draining = message === 'drain';
        if (draining) for (const sendOn of attached) sendOn();
    }
});
setInterval(() => {
    if (draining) for (const sendOn of attached) sendOn();
}, 15000).unref();
if (inFleet) server.once('listening', () => process.send('ready'));

setInterval(() => {
    for (const { pools } of played.values())
        for (const [pool, group] of pools) {
            if (!group.connections && !group.engine.roomCount) {
                group.engine.dispose();
                pools.delete(pool);
            }
        }
}, 30000).unref();
