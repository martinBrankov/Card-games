// The platform's settings in the database: for all operators (scope `global`: the template lobby that new operators
// start from, the global limits of games and categories – shared/siteRules.ts –, the global flags) and for each
// operator (scope = its id: its own lobby and its own flags), plus the operators' own admins. The backoffice reads and
// saves them through the platform's API (main.mjs, behind the gateway); the lobby and the game pages read an operator's lobby and flags
// from /site/…. Every save checks the version it was based on and keeps the value it replaced in settings_history.
//
// Where: Supabase Postgres (production; platform-database.mjs; values are `json`, not `jsonb`, so they keep the order of
// their keys, which the backoffice compares as text). An admin enters the database password once in the backoffice
// (POST /v1/database). The local demo and the checks use a SQLite file instead (SITE_SQLITE). Until one of them is
// there, the files of the deployed code are served, read-only.
//
// When the database does not answer: the settings it gave last ($PLATFORM_STATE/settings.json) stay in force,
// read-only, and every refresh tries to connect again.
import { existsSync, readFileSync } from 'node:fs';
import { parseFlags } from '../../shared/flags.ts';
import { validHouseAds } from '../../shared/houseAds.ts';
import { currentCategories, parseRules } from '../../shared/siteRules.ts';
import { repoFile, writeWhole } from '../platform/files.mjs';
import {
    copies, databaseSettings, LOGIN, makeLogin, openDatabase, savedLogin, saveLogin, wrongPassword,
} from '../platform/platform-database.mjs';

export const GLOBAL = 'global';
/** The documents of each scope. */
export const NAMES = { global: ['lobby', 'rules', 'flags'], operator: ['lobby', 'flags'] };
const FILES = { lobby: 'lobby/data/lobby.json', flags: 'shared/flags.json' };
const MAX_BYTES = 60000;
const SCOPE = /^[a-z0-9][a-z0-9_-]{0,47}$/i;

/** Refuses with HTTP `status` (the platform's services answer it). */
function refuse(status = 400) {
    throw Object.assign(new Error('Request refused'), { status });
}

const names = (scope) => (scope === GLOBAL ? NAMES.global : NAMES.operator);

/** A value fit to be saved as `name`: plain JSON of a sane size and shape. Flags and limits are stored as parsed. */
export function checkValue(name, value) {
    if (!['lobby', 'rules', 'flags'].includes(name) || !value || typeof value !== 'object' || Array.isArray(value)) refuse();
    if (JSON.stringify(value).length > MAX_BYTES) refuse(413);
    if (name === 'flags') {
        const { categoryOf, extra, ...flags } = parseFlags(value);
        return flags;
    }
    if (name === 'rules') return parseRules(value);
    if (value.houseAds !== undefined && !validHouseAds(value.houseAds)) refuse();
    const kinds = value.categories;
    const ok = Array.isArray(kinds) && kinds.every((kind) => kind && typeof kind.id === 'string' && typeof kind.name === 'string'
        && Array.isArray(kind.games) && kind.games.every((game) => game && typeof game.id === 'string'));
    if (!ok) refuse();
    return value;
}

// ---- backends: the same few statements for PostgreSQL and SQLite -------------------------------------------------

async function postgres(settings) {
    const pool = await openDatabase(settings, 'site database');
    return {
        async all() {
            return (await pool.query('select scope, name, value, version, updated_at, updated_by from platform.settings')).rows;
        },
        async seed(scope, name, value) {
            await pool.query('insert into platform.settings(scope, name, value) values ($1, $2, $3) on conflict do nothing', [scope, name, JSON.stringify(value)]);
        },
        async save(scope, name, value, version, by) {
            const client = await pool.connect();
            try {
                await client.query('begin');
                const { rows: [row] } = await client.query('select value, version from platform.settings where scope = $1 and name = $2 for update', [scope, name]);
                if (!row || Number(row.version) !== version) refuse(409);
                await client.query('insert into platform.settings_history(scope, name, value, version, replaced_by) values ($1, $2, $3, $4, $5)',
                    [scope, name, JSON.stringify(row.value), row.version, by]);
                const { rows: [next] } = await client.query(
                    'update platform.settings set value = $3, version = version + 1, updated_at = now(), updated_by = $4 where scope = $1 and name = $2 returning version, updated_at',
                    [scope, name, JSON.stringify(value), by]);
                await client.query('commit');
                return { version: Number(next.version), updatedAt: next.updated_at };
            } catch (error) {
                await client.query('rollback').catch(() => undefined);
                throw error;
            } finally {
                client.release();
            }
        },
        async admins() {
            return (await pool.query('select operator, email, name from platform.operator_admins order by operator, name')).rows;
        },
        async addAdmin(operator, email, name, by) {
            await pool.query('insert into platform.operator_admins(operator, email, name, added_by) values ($1, $2, $3, $4) on conflict do nothing', [operator, email, name, by]);
        },
        async removeAdmin(operator, email) {
            await pool.query('delete from platform.operator_admins where operator = $1 and email = $2', [operator, email]);
        },
        ...copies(pool),
        close: () => pool.end(),
    };
}

async function sqlite(file) {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS settings (scope TEXT NOT NULL, name TEXT NOT NULL, value TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_by TEXT NOT NULL DEFAULT 'seed', PRIMARY KEY (scope, name));
        CREATE TABLE IF NOT EXISTS settings_history (id INTEGER PRIMARY KEY, scope TEXT NOT NULL, name TEXT NOT NULL, value TEXT NOT NULL,
            version INTEGER NOT NULL, replaced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, replaced_by TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS operator_admins (operator TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL,
            added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, added_by TEXT NOT NULL, PRIMARY KEY (operator, email));
        CREATE TABLE IF NOT EXISTS copies (name TEXT PRIMARY KEY, value TEXT NOT NULL);`);
    return {
        async all() {
            return db.prepare('SELECT scope, name, value, version, updated_at, updated_by FROM settings').all()
                .map((row) => ({ ...row, value: JSON.parse(row.value) }));
        },
        async seed(scope, name, value) {
            db.prepare('INSERT OR IGNORE INTO settings(scope, name, value) VALUES (?, ?, ?)').run(scope, name, JSON.stringify(value));
        },
        async save(scope, name, value, version, by) {
            db.exec('BEGIN IMMEDIATE');
            try {
                const row = db.prepare('SELECT value, version FROM settings WHERE scope = ? AND name = ?').get(scope, name);
                if (!row || Number(row.version) !== version) refuse(409);
                db.prepare('INSERT INTO settings_history(scope, name, value, version, replaced_by) VALUES (?, ?, ?, ?, ?)').run(scope, name, row.value, row.version, by);
                db.prepare("UPDATE settings SET value = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP, updated_by = ? WHERE scope = ? AND name = ?")
                    .run(JSON.stringify(value), by, scope, name);
                db.exec('COMMIT');
            } catch (error) {
                db.exec('ROLLBACK');
                throw error;
            }
            const next = db.prepare('SELECT version, updated_at FROM settings WHERE scope = ? AND name = ?').get(scope, name);
            return { version: Number(next.version), updatedAt: next.updated_at };
        },
        async admins() {
            return db.prepare('SELECT operator, email, name FROM operator_admins ORDER BY operator, name').all()
                .map(({ operator, email, name }) => ({ operator, email, name }));
        },
        async addAdmin(operator, email, name, by) {
            db.prepare('INSERT OR IGNORE INTO operator_admins(operator, email, name, added_by) VALUES (?, ?, ?, ?)').run(operator, email, name, by);
        },
        async removeAdmin(operator, email) {
            db.prepare('DELETE FROM operator_admins WHERE operator = ? AND email = ?').run(operator, email);
        },
        async copy(name, value) {
            db.prepare('INSERT INTO copies(name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value').run(name, JSON.stringify(value));
        },
        async lastCopy(name) {
            const row = db.prepare('SELECT value FROM copies WHERE name = ?').get(name);
            return row ? JSON.parse(row.value) : null;
        },
        close: async () => db.close(),
    };
}

// ---- the store -----------------------------------------------------------------------------------------------------

/**
 * The store. `file`: where the database login is kept; `snapshot`: the file with the settings the database gave last;
 * `connection(password, user)`: the pg settings (tests point it at their own database); `sqlite`: a SQLite file instead
 * of PostgreSQL (the demo, the checks; ':memory:' works).
 */
export function siteStore({ file, snapshot, connection = databaseSettings, sqlite: sqliteFile } = {}) {
    let backend = null;
    let rows = new Map(); // 'scope/name' → { value, version, updatedAt, updatedBy }
    let admins = [];
    /** The settings came from the database: now, or the last time it answered (`snapshot`). */
    let loaded = false;
    let kept = ''; // the snapshot as it was written last
    let refused = null; // the password the database refused
    let opening = null; // the attempt to connect under way
    let writes = 0; // saves so far: a load that a save overtook is read again

    /** There is a database to use: until it has answered once, the files are not the settings. */
    const configured = () => Boolean(sqliteFile || (file && existsSync(file)));

    function fromFiles(scope, name) {
        if (name === 'rules') return { games: {}, categories: {} };
        if (scope !== GLOBAL && name === 'flags') return { flags: {}, groups: {} };
        if (scope !== GLOBAL && name === 'lobby') return read(GLOBAL, 'lobby').value; // a new operator starts from the template
        return JSON.parse(readFileSync(repoFile(FILES[name]), 'utf8'));
    }

    function read(scope, name) {
        const row = rows.get(scope + '/' + name);
        if (!row) return { value: fromFiles(scope, name), version: 0, updatedAt: null, updatedBy: 'files' };
        if (name === 'lobby' && (scope === GLOBAL || scope === (process.env.SITE_OPERATOR || 'gamuko')))
            return { ...row, value: currentCategories(row.value) };
        return row;
    }

    /** Keeps the settings as they are now for a start without the database. */
    function remember() {
        loaded = true;
        if (!snapshot) return;
        const text = JSON.stringify({ rows: [...rows], admins });
        if (text === kept) return;
        try {
            writeWhole(snapshot, text);
            kept = text;
        } catch (error) {
            console.error('site snapshot', error.message);
        }
    }

    /** The settings the database gave last, until it answers. */
    function recall() {
        if (!snapshot || !existsSync(snapshot)) return;
        try {
            const last = JSON.parse(readFileSync(snapshot, 'utf8'));
            rows = new Map(last.rows);
            admins = last.admins;
            loaded = true;
        } catch (error) {
            console.error('site snapshot', error.message);
        }
    }

    async function load(from) {
        const before = writes;
        const next = new Map();
        for (const row of await from.all()) {
            next.set(row.scope + '/' + row.name, { value: row.value, version: Number(row.version), updatedAt: row.updated_at, updatedBy: row.updated_by });
        }
        const people = await from.admins();
        if (before !== writes) return load(from);
        rows = next;
        admins = people;
    }

    /** The documents the database does not have yet, from the files (global) or the template (operators); true if any. */
    async function seed(into, operators) {
        let added = false;
        for (const scope of [GLOBAL, ...operators]) {
            for (const name of names(scope)) {
                if (rows.has(scope + '/' + name)) continue;
                await into.seed(scope, name, checkValue(name, fromFiles(scope, name)));
                added = true;
            }
        }
        return added;
    }

    async function sync(from, operators) {
        await load(from);
        if (await seed(from, operators)) await load(from);
        remember();
    }

    async function use(next, operators) {
        try {
            await sync(next, operators);
        } catch (error) {
            await next.close().catch(() => undefined);
            throw error;
        }
        const old = backend;
        backend = next;
        await old?.close().catch(() => undefined);
    }

    /** The server's own login instead of the project's password; if the database would not have it, the password stays. */
    async function narrow(login) {
        if (login.user === LOGIN) return login;
        try {
            const own = await makeLogin(connection(login.password, login.user));
            if (file) saveLogin(file, own);
            return own;
        } catch (error) {
            if (wrongPassword(error)) throw error;
            console.error('site database: no login of its own', error.code || error.message);
            return login;
        }
    }

    /** Opens SQLite, or PostgreSQL with the kept login, if there is one; after a failure the next refresh tries again. */
    async function open(operators) {
        let login = null;
        try {
            if (sqliteFile) return await use(await sqlite(sqliteFile), operators);
            login = savedLogin(file);
            if (!login || login.password === refused) return;
            login = await narrow(login);
            await use(await postgres(connection(login.password, login.user)), operators);
            console.log('site database: connected as ' + login.user);
        } catch (error) {
            if (wrongPassword(error)) refused = login.password;
            console.error('site database', error.code || error.message);
        }
    }

    /** One attempt at a time. */
    const reopen = (operators) => (opening ??= open(operators).finally(() => (opening = null)));

    return {
        async start(operators = []) {
            if (configured()) recall();
            await reopen(operators);
        },
        /** Connects with the project's password (from the backoffice); the login made with it is kept. */
        async connect(password, operators = []) {
            if (typeof password !== 'string' || password.length < 8 || password.length > 200) refuse();
            await opening;
            try {
                const { user } = connection(password);
                const login = await narrow({ user, password });
                await use(await postgres(connection(login.password, login.user)), operators);
                if (file && login.user !== LOGIN) saveLogin(file, login);
                refused = null;
            } catch (error) {
                console.error('site database', error.code || error.message);
                refuse(wrongPassword(error) ? 403 : 502);
            }
        },
        connected: () => backend !== null,
        /** The database is there but does not answer now; the server goes on trying by itself, nobody has to do anything. */
        waiting: () => backend === null && configured() && refused === null,
        /** False while there is a database that has not answered yet: then nobody knows what is switched off. */
        known: () => loaded || !configured(),
        /** The documents of a new operator (from the template); without a database the next refresh makes them. */
        async addOperator(operator) {
            if (backend) await sync(backend, [operator]);
        },
        /** The current value of a document with its version (0 = the files of the code / the template, not saved yet). */
        read,
        /** Saves `value` if the stored version is still `version`; returns the new version. */
        async save(scope, name, value, version, by) {
            if (!backend) refuse(503);
            if (typeof scope !== 'string' || !SCOPE.test(scope) || !names(scope).includes(name) || !Number.isInteger(version)) refuse();
            const checked = checkValue(name, value);
            const { version: next, updatedAt } = await backend.save(scope, name, checked, version, by);
            writes++;
            rows.set(scope + '/' + name, { value: checked, version: next, updatedAt, updatedBy: by });
            remember();
            return next;
        },
        /** The operators' own admins: `{ operator, email, name }`. */
        admins: () => admins,
        async addAdmin(operator, email, name, by) {
            if (!backend) refuse(503);
            await backend.addAdmin(operator, email, name, by);
            writes++;
            admins = await backend.admins();
            remember();
        },
        async removeAdmin(operator, email) {
            if (!backend) refuse(503);
            await backend.removeAdmin(operator, email);
            writes++;
            admins = await backend.admins();
            remember();
        },
        /** Reads everything again (another server process may have saved), or connects if there is no connection yet. */
        async refresh(operators = []) {
            if (!backend) return reopen(operators);
            await sync(backend, operators).catch((error) => console.error('site database', error.code || error.message));
        },
        /** Keeps today's copy of `value`, something only the server has, in the database (false: not connected). */
        async copy(name, value) {
            if (!backend) return false;
            await backend.copy(name, value);
            return true;
        },
        /** The newest copy of `name`, or null. */
        lastCopy: async (name) => (backend ? backend.lastCopy(name) : null),
        async close() {
            await backend?.close();
            backend = null;
        },
    };
}
