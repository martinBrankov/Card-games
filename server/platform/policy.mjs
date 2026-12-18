import { engineRegistry, launchUrl } from './games.mjs';
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { readGames } from '../../app/scripts/games.mjs';
import { DatabaseSync } from 'node:sqlite';
import { post, address, listen, matches, requireThat, secret } from './http.mjs';
import { supabaseAdmins } from './supabase-admin.mjs';
import { SITE_NAMES, siteStore } from './site-store.mjs';
import { withCategories } from '../../shared/flags.ts';

const admin = secret('ADMIN_KEY'),
    service = secret('SERVICE_KEY');
// The backoffice on the site's own domain signs in with a Supabase admin account instead of the key (SUPABASE_ADMINS=1).
const supabaseAdmin = process.env.SUPABASE_ADMINS === '1' ? supabaseAdmins() : async () => null;
// The site's settings (lobby, flags) in the database; SITE_DATABASE keeps its password (serve.mjs). Until it is set,
// the files of the deployed code, read-only.
// SITE_PG (tests, a local database): {host, port, user, database} instead of the Supabase project's.
const sitePg = process.env.SITE_PG ? JSON.parse(process.env.SITE_PG) : null;
const site = siteStore({ file: process.env.SITE_DATABASE, ...(sitePg ? { connection: (password) => ({ ...sitePg, password }) } : {}) });
await site.start();
setInterval(() => void site.refresh(), 60000).unref();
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
function loadCatalog() {
    const catalog = site.read('lobby').value;
    const names = new Map(readGames().map((g) => [g.id, g.name]));
    return catalog.categories.flatMap((c) =>
        c.games.map((g) => ({
            id: g.id,
            name: names.get(g.id) || g.id,
            category: c.id,
            label: c.name,
            hidden: !!(c.hidden || g.hidden),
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

listen(Number(process.env.POLICY_PORT), async (route, auth, body, res) => {
    // One backoffice for the site and the operators (backoffice/, built into .build/lobby/backoffice/).
    if (route === 'GET /' || route === 'GET /lobby' || route === 'GET /lobby/backoffice') {
        res.writeHead(302, { Location: '/lobby/backoffice/' });
        return res.end();
    }
    if (route.startsWith('GET /lobby/')) return serveSite(route.slice(4), res);
    // The live settings for the lobby and the game pages of every site (no sign-in: they are public).
    const setting = /^GET \/site\/(\w+)\.json$/.exec(route)?.[1];
    if (setting) {
        requireThat(SITE_NAMES.includes(setting), 404);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=15');
        const value = site.read(setting).value;
        if (setting !== 'flags') return value;
        const lobby = site.read('lobby').value;
        return withCategories(value, lobby, readGames().map((g) => g.id));
    }
    const { version, config } = current.get();
    const saved = JSON.parse(config);
    const operators = list();
    const rows = (Array.isArray(saved) ? saved : saved.rows).filter((r) => operators.includes(r.operator));
    const blocks = (saved.blocks || []).filter((r) => operators.includes(r.operator));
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
        requireThat(game?.online && !game.hidden && row && operators.includes(body.operator), 403);
        requireThat(!blocks.some((b) => b.operator === body.operator && (b.category === '*' || b.category === game.category)), 403);
        return { version, pool: row.pool ? 'shared:' + row.pool : 'private:' + body.operator };
    }
    const by = matches(auth, 'Bearer ' + admin) ? 'admin-key' : await supabaseAdmin(auth);
    requireThat(by, 401);
    if (route === 'GET /v1/site') {
        await site.refresh();
        return { connected: site.connected(), ...Object.fromEntries(SITE_NAMES.map((name) => [name, site.read(name)])) };
    }
    if (route === 'PUT /v1/site') {
        const version = await site.save(body.name, body.value, body.version, by);
        if (body.name === 'lobby') games = loadCatalog();
        return { version };
    }
    if (route === 'POST /v1/database') {
        await site.connect(body.password);
        games = loadCatalog();
        return { connected: true };
    }
    if (route === 'POST /v1/operators') {
        const name = typeof body.name === 'string' ? body.name.trim().normalize('NFC') : '';
        requireThat(name.length >= 1 && name.length <= 64 && !/[\x00-\x1f<>]/.test(name));
        const id = body.id || 'op-' + randomBytes(5).toString('hex');
        requireThat(validId(id) && /^[a-z0-9]/i.test(id));
        const normalized = name.toLowerCase();
        const taken = [...operators, 'Z', 'N'].map((x) => x.toLowerCase());
        requireThat(!taken.includes(id.toLowerCase()) && !taken.includes(normalized), 409);
        const key = randomBytes(32).toString('hex');
        requireThat(insert.run(id, name, normalized, hash(key)).changes === 1, 409);
        return { id, name, key };
    }
    if (route === 'GET /v1/networks') {
        games = loadCatalog();
        return {
            operatorNames: Object.fromEntries(directory.all().map((r) => [r.id, r.name])),
            version,
            rows,
            blocks,
            operators,
            games,
            bots: !!process.env.BOT_ADMIN,
            sessions: true,
            finance: !!process.env.REPORT_KEY,
            preview: !!process.env.PREVIEW_KEY,
        };
    }
    if (route === 'POST /v1/bots' && process.env.BOT_ADMIN) {
        requireThat(operators.includes(body.operator));
        if (body.game !== undefined) requireThat(enabled.has(body.game));
        return post(address(process.env.BOT_PORT) + '/settings', process.env.BOT_ADMIN, body);
    }
    if (route === 'POST /v1/sessions') {
        requireThat(operators.includes(body.operator));
        return post(address(process.env.AUTH_PORT) + '/sessions', service, { operator: body.operator });
    }
    if (route === 'POST /v1/preview' && process.env.PREVIEW_KEY) {
        requireThat(Object.hasOwn(engineRegistry, body.game));
        return post(address(process.env.AUTH_PORT) + '/preview', process.env.PREVIEW_KEY, body).then(({ game, ticket }) => ({
            url: launchUrl(Number(process.env.POLICY_PORT), game, ticket),
        }));
    }
    if (process.env.REPORT_KEY) {
        if (route === 'POST /v1/replay') return post(address(process.env.REPLAY_PORT) + '/replay', process.env.REPORT_KEY, body);
        if (route === 'POST /v1/report' || route === 'POST /v1/configure') {
            requireThat(operators.includes(body.operator));
            return post(address(process.env.FINANCE_PORT) + '/admin/' + route.split('/').pop(), process.env.REPORT_KEY, body);
        }
    }
    if (route === 'PUT /v1/networks') {
        requireThat(body.version === version, 409);
        const next = validate(body.rows);
        const deny = body.blocks ?? blocks;
        requireThat(
            Array.isArray(deny) &&
                deny.every(
                    (b) => b && operators.includes(b.operator) && (b.category === '*' || games.some((g) => g.category === b.category)),
                ),
        );
        const normalized = deny.map(({ operator, category }) => ({ operator, category }));
        return { version: save.run(JSON.stringify({ rows: next, blocks: normalized })).lastInsertRowid };
    }
    requireThat(false, 404);
});
