import { engineRegistry, launchUrl } from './games.mjs';
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { readGames } from '../../app/scripts/games.mjs';
import { DatabaseSync } from 'node:sqlite';
import { post, address, listen, matches, requireThat, secret } from './http.mjs';
import { supabaseAccounts } from './supabase-admin.mjs';
import { GLOBAL, NAMES, siteStore } from './site-store.mjs';
import { forOperator, parseFlags, withCategories } from '../../shared/flags.ts';
import { bannedGames, categoryAllowed, categoryMap, gameAllowed, operatorView, parseRules } from '../../shared/siteRules.ts';

const admin = secret('ADMIN_KEY'),
    service = secret('SERVICE_KEY');
// The backoffice on the site's own domain signs in with a Supabase account instead of the key (SUPABASE_ADMINS=1):
// the project's main admins see everything, an operator's own admins (site-store.mjs) only their operator.
const supabaseAccount = process.env.SUPABASE_ADMINS === '1' ? supabaseAccounts() : async () => null;
/** The operator whose lobby and flags the site serves at /site/lobby.json and /site/flags.json (gamuko.com). */
const SITE_OPERATOR = process.env.SITE_OPERATOR || 'gamuko';
/** The site's pages that may ask for a game ticket for their signed-in player (POST /v1/play). */
const PLAY_ORIGINS = (process.env.PLAY_ORIGINS || 'https://gamuko.com,https://www.gamuko.com').split(',');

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
const initial = JSON.parse(process.env.OPERATORS);
const registry = new DatabaseSync(process.env.OPERATOR_DB || process.env.POLICY_DB + '.operators');
registry.exec(`PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS operators (
        id TEXT PRIMARY KEY COLLATE NOCASE, name TEXT NOT NULL, normalized TEXT UNIQUE, digest TEXT UNIQUE NOT NULL
    )`);
const directory = registry.prepare('SELECT id,name FROM operators ORDER BY rowid');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const lookup = registry.prepare('SELECT id FROM operators WHERE digest=?');
const insert = registry.prepare('INSERT OR IGNORE INTO operators VALUES(?,?,?,?)');
const list = () => [...initial, ...directory.all().map((r) => r.id)];
const enabled = new Set(process.env.GAMES.split(','));
const CATALOG = readGames();
const CATALOG_IDS = CATALOG.map((g) => g.id);
const NAMES_OF = new Map(CATALOG.map((g) => [g.id, g.name]));
// The platform's settings (site-store.mjs): the global ones and each operator's. SITE_SQLITE (the demo, the checks)
// or the Supabase database whose password SITE_DATABASE keeps (serve.mjs); SITE_PG (tests): another PostgreSQL.
const sitePg = process.env.SITE_PG ? JSON.parse(process.env.SITE_PG) : null;
const site = siteStore({
    file: process.env.SITE_DATABASE,
    sqlite: process.env.SITE_SQLITE,
    ...(sitePg ? { connection: (password) => ({ ...sitePg, password }) } : {}),
});
await site.start(list());
setInterval(() => void site.refresh(), 60000).unref();

/** The global limits and the categories of the games in the template lobby (shared/siteRules.ts). */
function limits() {
    return { rules: parseRules(site.read(GLOBAL, 'rules').value), categoryOf: categoryMap(site.read(GLOBAL, 'lobby').value, CATALOG_IDS) };
}

/** True if the global limits let `operator` have `game`. */
function allowed(operator, game) {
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

/** The account e-mail of a lobby username, as shared/supabaseAuth.ts `emailFor` makes it. */
function emailFor(name) {
    const key = name.trim().normalize('NFC').toLowerCase();
    return 'p' + createHash('sha256').update(key, 'utf8').digest('hex').slice(0, 32) + '@players.gamuko.com';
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
        })),
    );
}
let games = loadCatalog();
const db = new DatabaseSync(process.env.POLICY_DB);
db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS revisions (
        version INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, config TEXT NOT NULL
    )`);
const current = db.prepare('SELECT version, config FROM revisions ORDER BY version DESC LIMIT 1');
const save = db.prepare('INSERT INTO revisions(config) VALUES (?)');
if (!current.get()) save.run('[]');

// The backoffice and the lobby of its preview (server/platform/build.mjs), pictures straight from lobby/banners/.
const SITE = fileURLToPath(new URL('.build/lobby/', import.meta.url));
const BANNERS = fileURLToPath(new URL('../../lobby/banners/', import.meta.url));
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.avif': 'image/avif', '.svg': 'image/svg+xml',
};
// Scripts and styles only from the page's own files; Supabase for the admin's sign-in (the settings go through /v1/).
const BACKOFFICE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
    "connect-src 'self' https://*.supabase.co; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

/** A file of the built lobby under /lobby/. The backoffice gets the platform's API in its <meta name="platform">. */
function serveSite(url, res) {
    let path;
    try {
        path = decodeURIComponent(new URL(url, 'http://local').pathname).slice('/lobby/'.length);
    } catch {
        requireThat(false, 404);
    }
    if (path === '' || path.endsWith('/')) path += 'index.html';
    const [root, rest] = path.startsWith('banners/') ? [BANNERS, path.slice('banners/'.length)] : [SITE, path];
    const file = resolve(root, rest);
    requireThat(file.startsWith(resolve(root) + sep) && statSync(file, { throwIfNoEntry: false })?.isFile(), 404);
    res.setHeader('Content-Type', TYPES[extname(file).toLowerCase()] || 'application/octet-stream');
    if (path === 'backoffice/index.html') {
        res.setHeader('Content-Security-Policy', BACKOFFICE_CSP);
        return res.end(readFileSync(file, 'utf8').replace('<meta name="platform" content="">', '<meta name="platform" content="/v1/">'));
    }
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
    return res.end(readFileSync(file));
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

listen(Number(process.env.POLICY_PORT), async (route, auth, body, res, req) => {
    // One backoffice for the site and the operators (backoffice/, built into .build/lobby/backoffice/).
    if (route === 'GET /' || route === 'GET /lobby' || route === 'GET /lobby/backoffice') {
        res.writeHead(302, { Location: '/lobby/backoffice/' });
        return res.end();
    }
    if (route.startsWith('GET /lobby/')) return serveSite(route.slice(4), res);
    // An operator's lobby and flags for its pages (no sign-in: they are public); without an operator, the site's own.
    const setting = /^GET \/site\/(?:([\w-]+)\/)?(lobby|flags)\.json$/.exec(route);
    if (setting) {
        const operator = setting[1] ?? SITE_OPERATOR;
        requireThat(list().includes(operator) || operator === SITE_OPERATOR, 404);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=15');
        return setting[2] === 'lobby' ? operatorLobby(operator) : operatorFlags(operator);
    }
    const { version, config } = current.get();
    const saved = JSON.parse(config);
    const operators = list();
    const rows = (Array.isArray(saved) ? saved : saved.rows).filter((r) => operators.includes(r.operator));
    if (route === 'POST /identify') {
        requireThat(matches(auth, 'Bearer ' + service), 401);
        requireThat(typeof body.key === 'string' && body.key.length === 64, 401);
        const operator = lookup.get(hash(body.key))?.id;
        requireThat(operator, 401);
        return { operator };
    }
    if (route === 'POST /resolve') {
        requireThat(matches(auth, 'Bearer ' + service), 401);
        const game = games.find((g) => g.id === body.game);
        const row = rows.find((r) => r.operator === body.operator && r.game === body.game);
        requireThat(game?.online && row && operators.includes(body.operator) && allowed(body.operator, body.game), 403);
        return { version, pool: row.pool ? 'shared:' + row.pool : 'private:' + body.operator };
    }
    // A signed-in player of the site (any Supabase account) gets a one-time ticket for an online game of the site's
    // operator: the page then opens /games/<game>/enter#ticket, which hands it over to the game's server.
    if (route === 'OPTIONS /v1/play') {
        allowSite(req, res);
        res.writeHead(204);
        return res.end();
    }
    if (route === 'POST /v1/play') {
        allowSite(req, res);
        const account = await supabaseAccount(auth);
        requireThat(account, 401);
        requireThat(Object.hasOwn(engineRegistry, body.game) && enabled.has(body.game), 404);
        requireThat(process.env.PREVIEW_KEY, 503);
        // The lobby name goes with the ticket (the opponent sees it), only if it is the name the account was made for.
        const name = account.name && emailFor(account.name) === account.email ? account.name.trim().normalize('NFC') : undefined;
        const { game, ticket } = await post(address(process.env.AUTH_PORT) + '/preview', process.env.PREVIEW_KEY,
            { operator: SITE_OPERATOR, player: account.id, game: body.game, name });
        return { url: launchUrl(Number(process.env.POLICY_PORT), game, ticket) };
    }
    const who = await access(auth);
    requireThat(who, 401);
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
        await site.refresh();
        const documents = Object.fromEntries((scope === GLOBAL ? NAMES.global : NAMES.operator).map((name) => [name, site.read(scope, name)]));
        if (scope === GLOBAL) {
            return { connected: site.connected(), ...documents, operators: operators.map((id) => ({ id, name: directory.all().find((r) => r.id === id)?.name ?? id })) };
        }
        const { rules, categoryOf } = limits();
        const template = site.read(GLOBAL, 'lobby').value;
        return {
            connected: site.connected(),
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
    if (route === 'POST /v1/database') {
        main();
        await site.connect(body.password, operators);
        games = loadCatalog();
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
        const normalized = name.toLowerCase();
        const taken = [...operators, 'Z', 'N'].map((x) => x.toLowerCase());
        requireThat(!taken.includes(id.toLowerCase()) && !taken.includes(normalized), 409);
        const key = randomBytes(32).toString('hex');
        requireThat(insert.run(id, name, normalized, hash(key)).changes === 1, 409);
        await site.addOperator(id);
        return { id, name, key };
    }
    if (route === 'GET /v1/networks') {
        games = loadCatalog();
        const { rules, categoryOf } = limits();
        return {
            operatorNames: Object.fromEntries(directory.all().filter((r) => mine(r.id)).map((r) => [r.id, r.name])),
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
        return post(address(process.env.AUTH_PORT) + '/preview', process.env.PREVIEW_KEY, body).then(({ game, ticket }) => ({
            url: launchUrl(Number(process.env.POLICY_PORT), game, ticket),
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
        return { version: save.run(JSON.stringify({ rows: next, blocks: [] })).lastInsertRowid };
    }
    requireThat(false, 404);
});
