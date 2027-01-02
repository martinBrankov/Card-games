// The platform's policy: which operator has which game (the game servers and the tickets ask here), the settings of the
// lobbies and the flags, and the API of the backoffice (/v1/…) with its page. The registry of the operators is in
// operators.mjs, their games and shared tables in networks.mjs, the settings in site-store.mjs.
import { randomBytes } from 'node:crypto';
import { readGames } from '../../app/scripts/games.mjs';
import { socialStore, variantOf } from './social.mjs';
import { isOn, forOperator, parseFlags, withCategories } from '../../shared/flags.ts';
import { bannedGames, categoryAllowed, categoryMap, gameAllowed, operatorView, parseRules } from '../../shared/siteRules.ts';
import { emailFor } from './account-email.mjs';
import { serveBackoffice } from './backoffice-files.mjs';
import { TABLE_GAMES, engineRegistry, launchUrl } from './games.mjs';
import { fleetStore } from './fleet.mjs';
import { hetzner, ZONE } from './hetzner.mjs';
import { post, address, listen, matches, requireThat, secret } from './http.mjs';
import { guestOf, limiter } from './guests.mjs';
import { networkStore } from './networks.mjs';
import { operatorRegistry } from './operators.mjs';
import { GLOBAL, NAMES, siteStore } from './site-store.mjs';
import { supabaseAccounts } from './supabase-admin.mjs';

const admin = secret('ADMIN_KEY'),
    service = secret('SERVICE_KEY');
// The backoffice on the site's own domain signs in with a Supabase account instead of the key (SUPABASE_ADMINS=1):
// the project's main admins see everything, an operator's own admins (site-store.mjs) only their operator.
const supabaseAccount = process.env.SUPABASE_ADMINS === '1' ? supabaseAccounts() : async () => null;
/** The operator whose lobby and flags the site serves at /site/lobby.json and /site/flags.json (gamuko.com). */
const SITE_OPERATOR = process.env.SITE_OPERATOR || 'gamuko';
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
const registry = operatorRegistry(process.env.OPERATOR_DB || process.env.POLICY_DB + '.operators', JSON.parse(process.env.OPERATORS));
const networks = networkStore(process.env.POLICY_DB);
const list = registry.ids;
const enabled = new Set(process.env.GAMES.split(','));
const CATALOG = readGames();
const CATALOG_IDS = CATALOG.map((g) => g.id);
const NAMES_OF = new Map(CATALOG.map((g) => [g.id, g.name]));
// The platform's settings (site-store.mjs): the global ones and each operator's. SITE_SQLITE (the demo, the checks)
// or the Supabase database whose login SITE_DATABASE keeps (serve.mjs), with the settings it gave last in SITE_SNAPSHOT.
const site = siteStore({
    file: process.env.SITE_DATABASE,
    snapshot: process.env.SITE_SNAPSHOT,
    sqlite: process.env.SITE_SQLITE,
});

/** What only this server has: a copy goes to the database, every day and after a change. */
const OWN = { operators: registry, networks };
const copied = {};
/** Keeps the copies; on a server that starts from nothing they come back first. */
async function keepCopies() {
    if (!site.connected()) return;
    try {
        for (const [name, store] of Object.entries(OWN)) {
            if (!(name in copied) && store.untouched()) {
                const last = await site.lastCopy(name);
                if (last && store.untouched()) store.restore(last);
            }
            const value = store.copy();
            const text = new Date().toISOString().slice(0, 10) + JSON.stringify(value);
            if (text !== copied[name] && !store.untouched()) await site.copy(name, value);
            copied[name] = text;
        }
    } catch (error) {
        console.error('copies in the database', error.code || error.message);
    }
}

/** Everything from the database again; without a connection, one more attempt. */
async function refreshAll() {
    await site.refresh(list());
    await keepCopies();
    offerTables();
    games = loadCatalog();
}
/** The site plays every game of the common tables, also one that came after its settings were saved. */
function offerTables() {
    if (list().includes(SITE_OPERATOR) && !networks.untouched()) networks.offer(SITE_OPERATOR, TABLE_GAMES.filter((g) => enabled.has(g)));
}
await site.start(list());
await keepCopies();
offerTables();
setInterval(() => void refreshAll(), Number(process.env.REFRESH_MS || 60000)).unref();

/** The global limits and the categories of the games in the template lobby (shared/siteRules.ts). */
function limits() {
    return { rules: parseRules(site.read(GLOBAL, 'rules').value), categoryOf: categoryMap(site.read(GLOBAL, 'lobby').value, CATALOG_IDS) };
}

/** True if the global limits let `operator` have `game`; without known limits (no answer from the database yet) none has. */
function allowed(operator, game) {
    if (!site.known()) return false;
    const { rules, categoryOf } = limits();
    return gameAllowed(rules, operator, game, categoryOf);
}

/** An operator's lobby as its players get it: its own, with what the global limits switch off for it hidden. */
function operatorLobby(operator) {
    const { rules, categoryOf } = limits();
    return operatorView(site.read(operator, 'lobby').value, rules, operator, categoryOf, CATALOG_IDS);
}

/** An operator's flags as the game pages get them: its own, limited by the global flags as they apply to it. */
function operatorFlags(operator) {
    const own = withCategories(parseFlags(site.read(operator, 'flags').value), operatorLobby(operator), CATALOG_IDS);
    const global = { ...forOperator(parseFlags(site.read(GLOBAL, 'flags').value), operator), categoryOf: limits().categoryOf };
    return { ...own, extra: [global] };
}

/**
 * Who signs in: the admin key and the project's main admins → everything (`global`); an operator's own admin → only
 * its operators. Null: nobody the backoffice knows.
 */
async function access(auth) {
    if (matches(auth, 'Bearer ' + admin)) return { by: 'admin-key', global: true, operators: list() };
    const account = await supabaseAccount(auth);
    if (!account) return null;
    if (account.admin) return { by: account.id, global: true, operators: list() };
    const own = site.admins().filter((a) => account.email && a.email === account.email).map((a) => a.operator);
    const operators = list().filter((id) => own.includes(id));
    return operators.length ? { by: account.id, global: false, operators } : null;
}

/** The games of the platform with their category in the template lobby (the operator sections list them). */
function loadCatalog() {
    const catalog = site.read(GLOBAL, 'lobby').value;
    return catalog.categories.flatMap((c) =>
        c.games.map((g) => ({
            id: g.id,
            name: NAMES_OF.get(g.id) || g.id,
            category: c.id,
            label: c.name,
            hidden: false,
            online: enabled.has(g.id),
            bots: enabled.has(g.id) && !!engineRegistry[g.id]?.bots,
        })),
    );
}
let games = loadCatalog();
const seats = new Map(CATALOG.filter(g => g.online).map(g => [g.id,g.online]));
const fewest = new Map(CATALOG.filter(g => g.onlineMin).map(g => [g.id,g.onlineMin]));
function multiplayer(operator, game, name) {
    return isOn(operatorFlags(operator), 'multiplayer', name, game);
}
const social = socialStore(process.env.POLICY_DB + '.social.sqlite', seats, (game,name) =>
    enabled.has(game) && allowed(SITE_OPERATOR,game) && multiplayer(SITE_OPERATOR,game,name)
    && !registry.stopped(SITE_OPERATOR) && networks.read().rows.some(r => r.operator === SITE_OPERATOR && r.game === game), Date.now, Math.random, fewest);

/** Guests have no sign-in that would slow a flood down. */
const guestCalls = limiter(60, 60000);
// Several guests at the same table often share a Wi-Fi address.
const guestPresence = limiter(240, 60000);

// ---- the fleet: on the real server the games run in instances, here or on other machines (fleet.mjs, instance.mjs)
const fleet = process.env.FLEET_DB ? fleetStore(process.env.FLEET_DB, { localKey: secret('LOCAL_KEY') }) : null;
const provider = fleet ? hetzner(process.env.HETZNER_FILE) : null;
/** What an instance may ask through /fleet/<service>/<route>. */
const DOORS = {
    auth: { port: process.env.AUTH_PORT, key: service, routes: ['redeem', 'inspect'] },
    policy: { port: process.env.POLICY_PORT, key: service, routes: ['resolve'] },
    bots: { port: process.env.BOT_PORT, key: process.env.BOT_KEY, routes: ['admit', 'move', 'seat', 'release', 'touch', 'rematch'] },
    players: { port: process.env.PLAYERS_PORT, key: process.env.PLAYERS_KEY, routes: ['player', 'outcome', 'quit'] },
};
/** No instance takes players for a moment (the very first start): a ticket waits for one. */
const NOBODY_MS = 8000;

/** The address that takes `ticket`: on the instance that is right for its player. */
async function enterUrl(game, ticket, who) {
    if (!fleet) return launchUrl(Number(process.env.POLICY_PORT), game, ticket);
    for (const end = Date.now() + NOBODY_MS; ; await new Promise((done) => setTimeout(done, 300))) {
        const instance = fleet.place({ game, ...who });
        if (instance) return new URL('games/' + game + '/enter', instance.url).href + '#' + ticket;
        requireThat(Date.now() < end, 503);
    }
}
async function fromInstance(route, auth, body) {
    requireThat(fleet, 404);
    const machine = fleet.machineOf(auth);
    requireThat(machine, 401);
    if (route === 'POST /fleet/beat') return fleet.beat(machine, body);
    if (route === 'POST /fleet/fleet/move') {
        const { game, token, from } = body;
        requireThat(Object.hasOwn(engineRegistry, game));
        // without another instance the player stays: no ticket is made
        requireThat(fleet.place({ game, from }), 409);
        const { ticket, ...who } = await post(address(process.env.AUTH_PORT) + '/move', service, { game, token });
        return { url: await enterUrl(game, ticket, { ...who, from }) };
    }
    const [, name, path] = /^POST \/fleet\/(\w+)\/(\w+)$/.exec(route) ?? [];
    // An instance from before 2.1.2027 asks the bots for the players too (may go once none of them runs).
    const door = name === 'bots' && DOORS.players.routes.includes(path) ? DOORS.players : Object.hasOwn(DOORS, name ?? '') ? DOORS[name] : null;
    requireThat(door?.port && door.routes.includes(path), 404);
    return post(address(door.port) + '/' + path, door.key, body, 8000);
}
/** The machines told to stop go back to their owner once nobody is on them. */
async function giveBack() {
    for (const machine of fleet.emptied()) {
        try {
            await provider.remove(machine);
            fleet.remove(machine.id);
            console.log('machine ' + machine.id + ' is given back');
        } catch (error) {
            console.error('machine ' + machine.id, error.reason || error.message);
        }
    }
}
if (fleet) setInterval(() => void giveBack(), 30000).unref();

/** The machines for the main admins: `GET /v1/servers`, and what can be done with them. */
async function servers(route, body) {
    requireThat(fleet, 404);
    if (route === 'GET /v1/servers') {
        const [zone, locations] = provider.connected()
            ? await Promise.all([provider.zone(), provider.offer()].map((ask) => ask.catch((error) => (console.error('Hetzner', error.reason || error.message), null)))) : [null, null];
        return { machines: fleet.list(), connected: provider.connected(), domain: ZONE, zone, locations };
    }
    if (route === 'POST /v1/servers/token') {
        if (body.token === null) provider.disconnect();
        else await provider.connect(body.token);
        return { connected: provider.connected() };
    }
    if (route === 'POST /v1/servers') {
        const { location, type, price } = body;
        const place = (await provider.offer()).find((l) => l.id === location);
        const offer = place?.types.find((t) => t.id === type);
        requireThat(offer);
        // the admin agreed to this price
        requireThat(offer.price === price, 409);
        requireThat((await provider.zone()).ready, 412);
        const id = location + '-' + randomBytes(2).toString('hex');
        const host = id + '.' + ZONE;
        const key = fleet.add({ id, name: place.name, location, type, host, price, capacity: 400 * offer.cores });
        try {
            fleet.provided(id, await provider.create({ id, type, location, host, key }));
        } catch (error) {
            fleet.remove(id);
            throw error;
        }
        return { id };
    }
    requireThat(typeof body.id === 'string');
    if (route === 'POST /v1/servers/stop') {
        requireThat(typeof body.stopping === 'boolean');
        fleet.stop(body.id, body.stopping);
        return {};
    }
    if (route === 'POST /v1/servers/capacity') {
        requireThat(Number.isInteger(body.capacity) && body.capacity >= 1 && body.capacity <= 100000);
        requireThat(fleet.setCapacity(body.id, body.capacity), 404);
        return {};
    }
    requireThat(false, 404);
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

function validId(id) {
    return typeof id === 'string' && /^[a-z0-9_-]{1,48}$/i.test(id);
}

export function validate(rows) {
    const operators = list();
    requireThat(Array.isArray(rows));
    const unique = new Set();
    for (const row of rows) {
        requireThat(row && operators.includes(row.operator) && games.some((g) => g.id === row.game));
        requireThat(row.pool === '' || validId(row.pool));
        const key = row.operator + ':' + row.game;
        requireThat(!unique.has(key));
        unique.add(key);
    }
    return rows.map(({ operator, game, pool }) => ({ operator, game, pool }));
}

const server = listen(Number(process.env.POLICY_PORT), async (route, auth, body, res, req) => {
    // One backoffice for the site and the operators (backoffice/, built into .build/lobby/backoffice/).
    if (route === 'GET /' || route === 'GET /lobby' || route === 'GET /lobby/backoffice') {
        res.writeHead(302, { Location: '/lobby/backoffice/' });
        return res.end();
    }
    if (route.startsWith('GET /lobby/')) return serveBackoffice(route.slice(4), res);
    // An operator's lobby and flags for its pages (no sign-in: they are public); without an operator, the site's own.
    const setting = /^GET \/site\/(?:([\w-]+)\/)?(lobby|flags)\.json$/.exec(route);
    if (setting) {
        const operator = setting[1] ?? SITE_OPERATOR;
        requireThat(list().includes(operator) || operator === SITE_OPERATOR, 404);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=15');
        return setting[2] === 'lobby' ? operatorLobby(operator) : operatorFlags(operator);
    }
    if (route.startsWith('POST /fleet/')) return fromInstance(route, auth, body);
    const entering = /^(GET|POST) \/games\/([\w-]+)\/(enter|place)$/.exec(route);
    if (fleet && entering && Object.hasOwn(engineRegistry, entering[2])) {
        const [, method, game, step] = entering;
        if (method === 'GET' && step === 'enter') return enterPage(game, res);
        requireThat(method === 'POST' && step === 'place', 404);
        guestCalls(req);
        requireThat(typeof body.ticket === 'string' && /^[\w-]{43}$/.test(body.ticket), 401);
        const who = await post(address(process.env.AUTH_PORT) + '/peek', service, { game, token: body.ticket });
        return { url: await enterUrl(game, body.ticket, who) };
    }
    if (route === 'POST /identify') {
        requireThat(matches(auth, 'Bearer ' + service), 401);
        requireThat(typeof body.key === 'string' && body.key.length === 64, 401);
        const operator = registry.identify(body.key);
        requireThat(operator, 401);
        return { operator };
    }
    if (route === 'POST /resolve') {
        requireThat(matches(auth, 'Bearer ' + service), 401);
        const { version, rows } = networks.read();
        const game = games.find((g) => g.id === body.game);
        const row = rows.find((r) => r.operator === body.operator && r.game === body.game);
        const running = list().includes(body.operator) && !registry.stopped(body.operator);
        requireThat(game?.online && row && running && allowed(body.operator, body.game), 403);
        // The matchmaker (`table`) asks for players who sit already: each passed the flag with their own name.
        if (seats.has(body.game) && !body.table) requireThat(multiplayer(body.operator,body.game,body.name),403);
        return { version, pool: row.pool ? 'shared:' + row.pool : 'private:' + body.operator };
    }
    // A signed-in player of the site (any Supabase account) gets a one-time ticket for an online game of the site's
    // operator: the page then opens /games/<game>/enter#ticket, which hands it over to the game's server.
    if (['OPTIONS /v1/play', 'OPTIONS /v1/social', 'OPTIONS /v1/guest'].includes(route)) {
        allowSite(req, res);
        res.writeHead(204);
        return res.end();
    }
    if (route === 'POST /v1/social') {
        allowSite(req,res);
        const account = await supabaseAccount(auth);
        requireThat(account?.name && emailFor(account.name) === account.email,401);
        const { action, player } = body;
        if (process.env.BOT_ADMIN) {
            const bots = (path, data) => post(address(process.env.BOT_PORT) + path, process.env.BOT_ADMIN, data);
            if (action === 'request' && typeof player === 'string' && player.length <= 64 && !social.known(player)) {
                const persona = await bots('/persona', { id:player }).catch(error => requireThat(error.status === 404,503));
                if (persona) social.addBot(persona);
            }
            const ids = action === 'sync' ? social.botFriends(account.id) : [];
            // Without an answer they only seem to have been away a little longer.
            if (ids.length) await bots('/presence', { ids }).then(r => social.seen(r.online)).catch(() => undefined);
        }
        if (action === 'addBot' || action === 'start') {
            const room = social.ownedRoom(body.room,account.id);
            if (action === 'addBot' || room.bots) {
                requireThat(process.env.BOT_ADMIN,403);
                const { settings } = await post(address(process.env.BOT_PORT) + '/settings',process.env.BOT_ADMIN,{operator:SITE_OPERATOR});
                requireThat(settings.some(s=>s.game === room.game && s.enabled),403);
            }
        }
        return social.request({ id:account.id, name:account.name.trim().normalize('NFC') },body);
    }
    // A visitor without an account: may a game be played online (`check`), and a ticket for a public table (`play`).
    // Guests may occupy a shared seat but cannot manage a table or use the social graph.
    if (route === 'POST /v1/guest') {
        allowSite(req, res);
        if (body.action === 'ready') guestPresence(req);
        else guestCalls(req);
        const guest = guestOf(body.guest);
        if (['linkStatus','joinLink','ready','leave'].includes(body.action)) return social.request(guest,body);
        requireThat(['check', 'play','privatePlay'].includes(body.action));
        const available = social.available(body.game);
        if (body.action === 'check') return { available };
        requireThat(available, 403);
        const privatePlay = body.action === 'privatePlay';
        requireThat(!privatePlay || typeof body.room === 'string');
        const room = privatePlay ? social.roomFor(body.room,guest.id) : null;
        requireThat(!room || room.game === body.game,403);
        requireThat(process.env.PREVIEW_KEY, 503);
        const { game, ticket } = await post(address(process.env.AUTH_PORT) + '/preview', process.env.PREVIEW_KEY,
            { operator: SITE_OPERATOR, player: guest.id, game: body.game, name: guest.name, display:room?.display, variant: room?.variant ?? variantOf(body.game, body.variant), room: room?.id, privateBots: room?.bots, privatePlayers: room?.players });
        return { url: await enterUrl(game, ticket, { operator: SITE_OPERATOR, player: guest.id, room: room?.id }) };
    }
    if (route === 'POST /v1/play') {
        allowSite(req, res);
        const account = await supabaseAccount(auth);
        requireThat(account, 401);
        requireThat(Object.hasOwn(engineRegistry, body.game) && enabled.has(body.game), 404);
        requireThat(process.env.PREVIEW_KEY, 503);
        // The lobby name goes with the ticket (the opponent sees it), only if it is the name the account was made for.
        const name = account.name && emailFor(account.name) === account.email ? account.name.trim().normalize('NFC') : undefined;
        const privateRoom = body.room != null;
        requireThat(!privateRoom || typeof body.room === 'string');
        const room = privateRoom ? social.roomFor(body.room,account.id) : null;
        requireThat(!room || room.game === body.game,403);
        const variant = variantOf(body.game,room ? room.variant : body.variant);
        if (seats.has(body.game)) requireThat(multiplayer(SITE_OPERATOR,body.game,name),403);
        const { game, ticket } = await post(address(process.env.AUTH_PORT) + '/preview', process.env.PREVIEW_KEY,
            { operator: SITE_OPERATOR, player: account.id, game: body.game, name, variant, room: room?.id, privateBots: room?.bots, privatePlayers: room?.players });
        return { url: await enterUrl(game, ticket, { operator: SITE_OPERATOR, player: account.id, room: room?.id }) };
    }
    const who = await access(auth);
    requireThat(who, 401);
    // Read after the sign-in, which may take a while: a save compares its version with the newest one.
    const operators = list();
    const { version, rows: allRows } = networks.read();
    const rows = allRows.filter((r) => operators.includes(r.operator));
    const mine = (operator) => typeof operator === 'string' && who.operators.includes(operator);
    const main = () => requireThat(who.global, 403);
    if (route === 'GET /v1/me') return { global: who.global, operators: who.operators };

    // Settings: `global` (main admins) or an operator's (its admins).
    const settings = /^(GET|PUT) \/v1\/site\/([\w-]+)$/.exec(route);
    if (settings) {
        const scope = settings[2];
        if (scope === GLOBAL) main();
        else requireThat(mine(scope), 403);
        if (settings[1] === 'PUT') {
            requireThat(scope === GLOBAL ? NAMES.global.includes(body.name) : NAMES.operator.includes(body.name));
            const next = await site.save(scope, body.name, body.value, body.version, who.by);
            if (scope === GLOBAL && body.name === 'lobby') games = loadCatalog();
            return { version: next };
        }
        await refreshAll();
        const connection = { connected: site.connected(), waiting: site.waiting() };
        const documents = Object.fromEntries((scope === GLOBAL ? NAMES.global : NAMES.operator).map((name) => [name, site.read(scope, name)]));
        if (scope === GLOBAL) {
            return { ...connection, ...documents, operators: list().map((id) => ({ id, name: registry.names().get(id) ?? id })) };
        }
        const { rules, categoryOf } = limits();
        const template = site.read(GLOBAL, 'lobby').value;
        return {
            ...connection,
            ...documents,
            // What the global settings switch off for this operator: the backoffice hides it from its lists.
            limits: {
                games: bannedGames(rules, scope, CATALOG_IDS, categoryOf),
                categories: template.categories.map((c) => c.id).filter((id) => !categoryAllowed(rules, scope, id)),
                flags: forOperator(parseFlags(site.read(GLOBAL, 'flags').value), scope),
                categoryOf,
            },
        };
    }
    if (/^(GET|POST) \/v1\/servers(\/\w+)?$/.test(route)) {
        main();
        return servers(route, body);
    }
    if (route === 'POST /v1/database') {
        main();
        await site.connect(body.password, operators);
        await refreshAll();
        return { connected: true };
    }
    // The operators' own admins, by lobby username (main admins only).
    if (route === 'GET /v1/admins') {
        main();
        return { admins: site.admins() };
    }
    if (route === 'POST /v1/admins' || route === 'DELETE /v1/admins') {
        main();
        requireThat(operators.includes(body.operator));
        if (route === 'DELETE /v1/admins') {
            requireThat(typeof body.email === 'string');
            await site.removeAdmin(body.operator, body.email);
        } else {
            const name = typeof body.name === 'string' ? body.name.trim().normalize('NFC') : '';
            requireThat(/^[\p{L}\p{N}_-]{3,24}$/u.test(name));
            await site.addAdmin(body.operator, emailFor(name), name, who.by);
        }
        return { admins: site.admins() };
    }
    if (route === 'POST /v1/operators') {
        main();
        const name = typeof body.name === 'string' ? body.name.trim().normalize('NFC') : '';
        requireThat(name.length >= 1 && name.length <= 64 && !/[\x00-\x1f<>]/.test(name));
        const id = body.id || 'op-' + randomBytes(5).toString('hex');
        requireThat(validId(id) && /^[a-z0-9]/i.test(id) && id !== GLOBAL);
        const taken = [...operators, 'Z', 'N'].map((x) => x.toLowerCase());
        requireThat(!taken.includes(id.toLowerCase()) && !taken.includes(name.toLowerCase()), 409);
        const key = registry.add(id, name);
        requireThat(key, 409);
        // The key is shown only now: a database that does not answer must not swallow it. refreshAll() adds the settings later.
        await site.addOperator(id).catch((error) => console.error('settings of ' + id, error.code || error.message));
        void keepCopies();
        return { id, name, key };
    }
    // Another key (the old one stops working at once), stopping an operator and letting it go on.
    if (route === 'POST /v1/operators/key' || route === 'POST /v1/operators/stop') {
        main();
        requireThat(typeof body.operator === 'string');
        let key;
        if (route === 'POST /v1/operators/key') requireThat((key = registry.renewKey(body.operator)), 404);
        else {
            requireThat(typeof body.stopped === 'boolean');
            requireThat(registry.stop(body.operator, body.stopped), 404);
        }
        void keepCopies();
        return { id: body.operator, ...(key ? { key } : { stopped: body.stopped }) };
    }
    if (route === 'GET /v1/networks') {
        games = loadCatalog();
        const { rules, categoryOf } = limits();
        return {
            operatorNames: Object.fromEntries([...registry.names()].filter(([id]) => mine(id))),
            stopped: who.operators.filter((id) => registry.stopped(id)),
            version,
            rows: rows.filter((r) => mine(r.operator)),
            blocks: [],
            operators: who.operators,
            global: who.global,
            // Games the global settings switch off, per operator: „Спряна глобално“.
            banned: Object.fromEntries(who.operators.map((op) => [op, bannedGames(rules, op, CATALOG_IDS, categoryOf)])),
            games,
            bots: !!process.env.BOT_ADMIN,
            sessions: true,
            finance: !!process.env.REPORT_KEY,
            preview: !!process.env.PREVIEW_KEY,
            servers: who.global && !!fleet,
        };
    }
    // Every player of the online games, people and bot-players, with the mark „бот“: the main admins only.
    if (route === 'POST /v1/roster' && process.env.BOT_ADMIN) {
        main();
        return post(address(process.env.BOT_PORT) + '/roster', process.env.BOT_ADMIN, body, 6000);
    }
    if (route === 'POST /v1/bots' && process.env.BOT_ADMIN) {
        requireThat(mine(body.operator), 403);
        if (body.game !== undefined) requireThat(enabled.has(body.game));
        return post(address(process.env.BOT_PORT) + '/settings', process.env.BOT_ADMIN, body);
    }
    if (route === 'POST /v1/sessions') {
        requireThat(mine(body.operator), 403);
        return post(address(process.env.AUTH_PORT) + '/sessions', service, { operator: body.operator });
    }
    if (route === 'POST /v1/preview' && process.env.PREVIEW_KEY) {
        requireThat(Object.hasOwn(engineRegistry, body.game) && mine(body.operator), 403);
        return post(address(process.env.AUTH_PORT) + '/preview', process.env.PREVIEW_KEY,
            { ...body, room:undefined, privateBots:undefined, privatePlayers:undefined, display:undefined }).then(async ({ game, ticket }) => ({
            url: await enterUrl(game, ticket, { operator: body.operator, player: body.player }),
        }));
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
    if (route === 'PUT /v1/networks') {
        requireThat(body.version === version, 409);
        // An operator's admin changes only its own rows; the others stay as they are.
        const own = validate(body.rows).filter((r) => mine(r.operator));
        const next = [...rows.filter((r) => !mine(r.operator)), ...own];
        return { version: networks.save(next) };
    }
    requireThat(false, 404);
});
