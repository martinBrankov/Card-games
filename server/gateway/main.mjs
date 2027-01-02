// The gateway: the one door of the platform for browsers, the apps and the operators' pages. It knows who knocks (the
// account of a signed-in player, a guest) and asks the service whose work it is; it keeps nothing itself, so it is the
// last thing that changes when a service does.
//
//   /v1/…                     the backoffice: settings' service, or the bots, the players, the tickets, the dispatcher
//   /v1/play, /guest, /social the site's players: a ticket for a game, friends and private tables
//   /v1/coins                 their Gamuko Coins
//   /site/<lobby|flags>.json  the public settings; while the settings' service is away, the last ones
//   /games/<game>/enter       the tickets of operators
//   /fleet/…                  the instances of the game servers, for the dispatcher
//   /lobby/backoffice/        the backoffice's page (the demo; on the real server it is on admin.gamuko.com)
import { emailFor } from '../platform/account-email.mjs';
import { engineRegistry, launchUrl } from '../platform/games.mjs';
import { guestOf, limiter } from '../platform/guests.mjs';
import { address, knock, listen, post, requireThat, secret, send } from '../platform/http.mjs';
import { supabaseAccounts } from '../platform/supabase-admin.mjs';
import { variantOf } from '../friends/variant.mjs';
import { serveBackoffice } from './backoffice-files.mjs';

const service = secret('SERVICE_KEY');
const supabaseAccount = process.env.SUPABASE_ADMINS === '1' ? supabaseAccounts() : async () => null;
/** The operator whose players the site's are (gamuko.com). */
const SITE_OPERATOR = process.env.SITE_OPERATOR || 'gamuko';
const enabled = new Set(process.env.GAMES.split(','));
/** The dispatcher may wait for an instance (8 s), the settings for the database. */
const LONG_MS = 20000;
const call = (port, path, key, body, timeout) => knock(() => post(address(process.env[port]) + path, key, body, timeout));
const inner = (port, path, body, timeout) => call(port, path, service, body, timeout);
/** The site's pages that may ask for a game ticket for their signed-in player (POST /v1/play). */
const PLAY_ORIGINS = (process.env.PLAY_ORIGINS || 'https://gamuko.com,https://www.gamuko.com').split(',')
    // the iPhone app shows the site's pages from the phone
    .flatMap((origin) => [origin, origin.replace(/^https:/, 'capacitor:')]);

/** CORS for the site's pages (POST /v1/play with the player's token). */
function allowSite(req, res) {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    if (!PLAY_ORIGINS.includes(origin)) return;
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    res.setHeader('Access-Control-Allow-Methods', 'POST');
    res.setHeader('Access-Control-Max-Age', '600');
}

/** Guests have no sign-in that would slow a flood down. */
const guestCalls = limiter(60, 60000);
// Several guests at the same table often share a Wi-Fi address.
const guestPresence = limiter(240, 60000);

/** The address that takes `ticket`: on the instance that is right for its player; in the demo the game's own port. */
async function enterUrl(game, ticket, who) {
    if (!process.env.DISPATCHER_PORT) return launchUrl(Number(process.env.GATEWAY_PORT), game, ticket);
    return (await inner('DISPATCHER_PORT', '/url', { game, ticket, ...who }, LONG_MS)).url;
}
/** A ticket for a player of the site, and where it is good. */
async function play(identity, room) {
    requireThat(process.env.PREVIEW_KEY, 503);
    const { game, ticket } = await call('AUTH_PORT', '/preview', process.env.PREVIEW_KEY,
        { operator: SITE_OPERATOR, ...identity, room: room?.id, privateBots: room?.bots, privatePlayers: room?.players });
    return { url: await enterUrl(game, ticket, { operator: SITE_OPERATOR, player: identity.player, room: room?.id }) };
}

/** Operators open `/games/<game>/enter#ticket` at the hub: the page asks where the ticket is good and goes there. */
function enterPage(game, res) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
    res.end(`<!doctype html><meta charset="utf-8"><body>Свързване…
        <script>
        const ticket = location.hash.slice(1);
        history.replaceState(null, '', location.pathname);
        fetch('/games/${game}/place', {method:'POST', body: JSON.stringify({ticket})})
          .then(async r => {if (!r.ok) throw Error(); location.replace((await r.json()).url)})
          .catch(() => document.body.textContent='Невалиден или изтекъл билет.');
        </script>`);
}

/** The public settings answered last, for the moments the settings' service is away. */
const lastSite = new Map();
async function siteFile(path, res) {
    let value;
    try {
        const ask = () => send('GET', address(process.env.SETTINGS_PORT) + path);
        value = await (lastSite.has(path) ? ask() : knock(ask));
        lastSite.set(path, value);
    } catch (error) {
        value = error.status && error.status < 500 ? undefined : lastSite.get(path);
        if (!value) throw error;
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=15');
    return value;
}

/** The site's players; undefined: another route. */
async function players(route, auth, body, res, req) {
    if (!/^(OPTIONS|POST) \/v1\/(play|social|guest|coins)$/.test(route)) return undefined;
    allowSite(req, res);
    if (route.startsWith('OPTIONS')) {
        res.writeHead(204);
        return res.end();
    }
    if (route === 'POST /v1/social' || route === 'POST /v1/coins') {
        const account = await supabaseAccount(auth);
        requireThat(account?.name && emailFor(account.name) === account.email, 401);
        const [port, path] = route.endsWith('/coins') ? ['COINS_PORT', '/coins'] : ['FRIENDS_PORT', '/social'];
        return inner(port, path, { who: { id: account.id, name: account.name.trim().normalize('NFC') }, body }, 5000);
    }
    // A visitor without an account: may a game be played online (`check`), and a ticket for a public table (`play`).
    // Guests may occupy a shared seat but cannot manage a table or use the social graph.
    if (route === 'POST /v1/guest') {
        if (body.action === 'ready') guestPresence(req);
        else guestCalls(req);
        const guest = guestOf(body.guest);
        if (['linkStatus', 'joinLink', 'ready', 'leave'].includes(body.action)) return inner('FRIENDS_PORT', '/social', { who: guest, body }, 5000);
        requireThat(['check', 'play', 'privatePlay'].includes(body.action));
        const { available } = await inner('FRIENDS_PORT', '/available', { game: body.game });
        if (body.action === 'check') return { available };
        requireThat(available, 403);
        const room = body.action === 'privatePlay' ? await privateRoom(body, guest.id) : null;
        return play({ player: guest.id, game: body.game, name: guest.name, display: room?.display, variant: room?.variant ?? variantOf(body.game, body.variant) }, room);
    }
    // A signed-in player (any Supabase account): the page then opens /games/<game>/enter#ticket of the game's server.
    const account = await supabaseAccount(auth);
    requireThat(account, 401);
    requireThat(Object.hasOwn(engineRegistry, body.game) && enabled.has(body.game), 404);
    // The lobby name goes with the ticket (the opponent sees it), only if it is the name the account was made for.
    const name = account.name && emailFor(account.name) === account.email ? account.name.trim().normalize('NFC') : undefined;
    const room = body.room != null ? await privateRoom(body, account.id) : null;
    return play({ player: account.id, game: body.game, name, variant: variantOf(body.game, room ? room.variant : body.variant) }, room);
}
/** The private table the player may sit at. */
async function privateRoom(body, player) {
    requireThat(typeof body.room === 'string');
    const room = await inner('FRIENDS_PORT', '/room', { room: body.room, player });
    requireThat(room.game === body.game, 403);
    return room;
}

/** The parts of the backoffice that are not settings; undefined: another route. */
async function backoffice(route, auth, body) {
    if (!/^POST \/v1\/(roster|bots|sessions|preview|replay|report|configure)$/.test(route) && !/^(GET|POST) \/v1\/servers(\/\w+)?$/.test(route)) return undefined;
    requireThat(auth, 401);
    const who = await inner('SETTINGS_PORT', '/access', { authorization: auth }, LONG_MS);
    const mine = (operator) => typeof operator === 'string' && who.operators.includes(operator);
    const main = () => requireThat(who.global, 403);
    if (route.includes('/v1/servers')) {
        main();
        requireThat(process.env.DISPATCHER_PORT, 404);
        return inner('DISPATCHER_PORT', '/servers', { route, body }, 60000);
    }
    // Every player of the online games, people and bot-players, with the mark „бот“: the main admins only.
    if (route === 'POST /v1/roster' && process.env.BOT_ADMIN) {
        main();
        return call('BOT_PORT', '/roster', process.env.BOT_ADMIN, body, 6000);
    }
    if (route === 'POST /v1/bots' && process.env.BOT_ADMIN) {
        requireThat(mine(body.operator), 403);
        if (body.game !== undefined) requireThat(enabled.has(body.game));
        return call('BOT_PORT', '/settings', process.env.BOT_ADMIN, body);
    }
    if (route === 'POST /v1/sessions') {
        requireThat(mine(body.operator), 403);
        return inner('AUTH_PORT', '/sessions', { operator: body.operator });
    }
    if (route === 'POST /v1/preview' && process.env.PREVIEW_KEY) {
        requireThat(Object.hasOwn(engineRegistry, body.game) && mine(body.operator), 403);
        const { game, ticket } = await call('AUTH_PORT', '/preview', process.env.PREVIEW_KEY,
            { ...body, room: undefined, privateBots: undefined, privatePlayers: undefined, display: undefined });
        return { url: await enterUrl(game, ticket, { operator: body.operator, player: body.player }) };
    }
    if (process.env.REPORT_KEY) {
        if (route === 'POST /v1/replay') {
            main();
            return post(address(process.env.REPLAY_PORT) + '/replay', process.env.REPORT_KEY, body);
        }
        if (route === 'POST /v1/report' || route === 'POST /v1/configure') {
            requireThat(mine(body.operator), 403);
            return post(address(process.env.FINANCE_PORT) + '/admin/' + route.split('/').pop(), process.env.REPORT_KEY, body);
        }
    }
    requireThat(false, 404);
}
/** Which of these sections there are here. */
const SECTIONS = { bots: !!process.env.BOT_ADMIN, sessions: true, finance: !!process.env.REPORT_KEY, preview: !!process.env.PREVIEW_KEY };

listen(Number(process.env.GATEWAY_PORT), async (route, auth, body, res, req) => {
    // One backoffice for the site and the operators (backoffice/, built into platform/.build/lobby/backoffice/).
    if (route === 'GET /' || route === 'GET /lobby' || route === 'GET /lobby/backoffice') {
        res.writeHead(302, { Location: '/lobby/backoffice/' });
        return res.end();
    }
    if (route.startsWith('GET /lobby/')) return serveBackoffice(route.slice(4), res);
    if (/^GET \/site\/(?:[\w-]+\/)?(?:lobby|flags)\.json$/.test(route)) return siteFile(route.slice(4), res);
    if (route.startsWith('POST /fleet/')) {
        requireThat(process.env.DISPATCHER_PORT, 404);
        return knock(() => send('POST', address(process.env.DISPATCHER_PORT) + route.slice(5), auth, body, LONG_MS));
    }
    const entering = /^(GET|POST) \/games\/([\w-]+)\/(enter|place)$/.exec(route);
    if (process.env.DISPATCHER_PORT && entering && Object.hasOwn(engineRegistry, entering[2])) {
        const [, method, game, step] = entering;
        if (method === 'GET' && step === 'enter') return enterPage(game, res);
        requireThat(method === 'POST' && step === 'place', 404);
        guestCalls(req);
        requireThat(typeof body.ticket === 'string' && /^[\w-]{43}$/.test(body.ticket), 401);
        return { url: await enterUrl(game, body.ticket, await inner('AUTH_PORT', '/peek', { game, token: body.ticket })) };
    }
    const answer = (await players(route, auth, body, res, req)) ?? (await backoffice(route, auth, body));
    if (answer !== undefined) return answer;
    // The rest of the backoffice is the settings': they check the sign-in themselves.
    requireThat(/^(GET|PUT|POST|DELETE) \/v1\/(me|site\/[\w-]+|database|admins|operators(?:\/\w+)?|networks)$/.test(route), 404);
    const [method, path] = route.split(' ');
    const result = await knock(() => send(method, address(process.env.SETTINGS_PORT) + path, auth, body, LONG_MS));
    return route === 'GET /v1/networks' ? { ...result, ...SECTIONS, servers: result.global && !!process.env.DISPATCHER_PORT } : result;
});
