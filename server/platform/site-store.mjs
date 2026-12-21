// The platform's settings in the database: for all operators (scope `global`: the template lobby that new operators
// start from, the global limits of games and categories – shared/siteRules.ts –, the global flags) and for each
// operator (scope = its id: its own lobby and its own flags), plus the operators' own admins. The backoffice reads and
// saves them through the platform's API (policy.mjs); the lobby and the game pages read an operator's lobby and flags
// from /site/…. Every save checks the version it was based on and keeps the value it replaced in settings_history.
//
// Where: Supabase Postgres (production; schema `platform`, which the project's public Data API does not expose; values
// are `json`, not `jsonb`, so they keep the order of their keys, which the backoffice compares as text). The server
// reaches it with the database password that an admin enters once in the backoffice (POST /v1/database), kept in
// $PLATFORM_STATE/database.json (0600) and never sent back. The local demo and the checks use a SQLite file instead
// (SITE_SQLITE). Until one of them is there, the files of the deployed code are served, read-only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseFlags } from '../../shared/flags.ts';
import { parseRules } from '../../shared/siteRules.ts';
import { repoFile } from './files.mjs';

export const GLOBAL = 'global';
/** The documents of each scope. */
export const NAMES = { global: ['lobby', 'rules', 'flags'], operator: ['lobby', 'flags'] };
// Found from the repository's root, so the bots' bundle (players-store.mjs) can use this module too.
const FILES = { lobby: 'lobby/data/lobby.json', flags: 'shared/flags.json' };
const PROJECT = JSON.parse(readFileSync(repoFile('shared/supabase.json'), 'utf8'));
// Supabase's own root certificate (public; Database settings → SSL): the connection is checked against it.
const CA = readFileSync(repoFile('server/platform/supabase-ca.crt'), 'utf8');
const MAX_BYTES = 60000;
const SCOPE = /^[a-z0-9][a-z0-9_-]{0,47}$/i;

/** The connection to the database of the project in shared/supabase.json (direct, IPv6, TLS checked). */
export function supabaseDatabase(password, url = PROJECT.url) {
    const host = 'db.' + new URL(url).hostname.split('.')[0] + '.supabase.co';
    return { host, port: 5432, user: 'postgres', database: 'postgres', password, ssl: { ca: CA, servername: host } };
}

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
    const kinds = value.categories;
    const ok = Array.isArray(kinds) && kinds.every((kind) => kind && typeof kind.id === 'string' && typeof kind.name === 'string'
        && Array.isArray(kind.games) && kind.games.every((game) => game && typeof game.id === 'string'));
    if (!ok) refuse();
    return value;
}

// ---- backends: the same few statements for PostgreSQL and SQLite -------------------------------------------------

const POSTGRES_SCHEMA = `
create schema if not exists platform;
create table if not exists platform.settings (
    scope text not null, name text not null, value json not null, version bigint not null default 1,
    updated_at timestamptz not null default now(), updated_by text not null default 'seed', primary key (scope, name)
);
create table if not exists platform.settings_history (
    id bigserial primary key, scope text not null, name text not null, value json not null, version bigint not null,
    replaced_at timestamptz not null default now(), replaced_by text not null
);
create table if not exists platform.operator_admins (
    operator text not null, email text not null, name text not null, added_at timestamptz not null default now(),
    added_by text not null, primary key (operator, email)
);
do $$ begin
    -- The first version kept one lobby and one set of flags for the site: they became the operator gamuko's.
    if to_regclass('platform.site_config') is not null then
        insert into platform.settings(scope, name, value, version, updated_at, updated_by)
        select 'gamuko', name, value, version, updated_at, updated_by from platform.site_config on conflict do nothing;
    end if;
end $$;`;

async function postgres(settings) {
    const { default: pg } = await import('pg'); // only to connect: the demo and the checks need no packages
    const pool = new pg.Pool({ ...settings, max: 3, connectionTimeoutMillis: 6000, statement_timeout: 8000 });
    pool.on('error', (error) => console.error('site database', error.code || error.message));
    try {
        await pool.query(POSTGRES_SCHEMA);
    } catch (error) {
        await pool.end().catch(() => undefined);
        throw error;
    }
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
            added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, added_by TEXT NOT NULL, PRIMARY KEY (operator, email));`);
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
        close: async () => db.close(),
    };
}

// ---- the store -----------------------------------------------------------------------------------------------------

/**
 * The store. `file`: where the database password is kept; `connection(password)`: the pg settings (tests point it at
 * their own database); `sqlite`: a SQLite file instead of PostgreSQL (the demo, the checks; ':memory:' works).
 */
export function siteStore({ file, connection = supabaseDatabase, sqlite: sqliteFile } = {}) {
    let backend = null;
    let rows = new Map(); // 'scope/name' → { value, version, updatedAt, updatedBy }
    let admins = [];

    function fromFiles(scope, name) {
        if (name === 'rules') return { games: {}, categories: {} };
        if (scope !== GLOBAL && name === 'flags') return { flags: {}, groups: {} };
        if (scope !== GLOBAL && name === 'lobby') return read(GLOBAL, 'lobby').value; // a new operator starts from the template
        return JSON.parse(readFileSync(repoFile(FILES[name]), 'utf8'));
    }

    function read(scope, name) {
        return rows.get(scope + '/' + name) ?? { value: fromFiles(scope, name), version: 0, updatedAt: null, updatedBy: 'files' };
    }

    async function load() {
        const next = new Map();
        for (const row of await backend.all()) {
            next.set(row.scope + '/' + row.name, { value: row.value, version: Number(row.version), updatedAt: row.updated_at, updatedBy: row.updated_by });
        }
        rows = next;
        admins = await backend.admins();
    }

    /** The documents of `scope` that the database does not have yet, from the files (global) or the template (operator). */
    async function seed(scope) {
        for (const name of names(scope)) {
            if (!rows.has(scope + '/' + name)) await backend.seed(scope, name, checkValue(name, fromFiles(scope, name)));
        }
    }

    async function use(next, operators) {
        const old = backend;
        backend = next;
        await load();
        await seed(GLOBAL);
        for (const operator of operators) await seed(operator);
        await load();
        await old?.close().catch(() => undefined);
    }

    return {
        /** Opens SQLite, or PostgreSQL with the kept password, if there is one; a failure leaves the files in charge. */
        async start(operators = []) {
            try {
                if (sqliteFile) await use(await sqlite(sqliteFile), operators);
                else if (file && existsSync(file)) await use(await postgres(connection(JSON.parse(readFileSync(file, 'utf8')).password)), operators);
            } catch (error) {
                console.error('site database', error.code || error.message);
            }
        },
        /** Connects with a new password (from the backoffice) and keeps it once the database answered. */
        async connect(password, operators = []) {
            if (typeof password !== 'string' || password.length < 8 || password.length > 200) refuse();
            try {
                await use(await postgres(connection(password)), operators);
            } catch (error) {
                console.error('site database', error.code || error.message);
                refuse(error.code === '28P01' ? 403 : 502);
            }
            if (file) writeFileSync(file, JSON.stringify({ password }), { mode: 0o600 });
        },
        connected: () => backend !== null,
        /** The documents of a new operator (from the template); nothing without a database. */
        async addOperator(operator) {
            if (!backend) return;
            await seed(operator);
            await load();
        },
        /** The current value of a document with its version (0 = the files of the code / the template, not saved yet). */
        read,
        /** Saves `value` if the stored version is still `version`; returns the new version. */
        async save(scope, name, value, version, by) {
            if (!backend) refuse(503);
            if (typeof scope !== 'string' || !SCOPE.test(scope) || !names(scope).includes(name) || !Number.isInteger(version)) refuse();
            const checked = checkValue(name, value);
            const { version: next, updatedAt } = await backend.save(scope, name, checked, version, by);
            rows.set(scope + '/' + name, { value: checked, version: next, updatedAt, updatedBy: by });
            return next;
        },
        /** The operators' own admins: `{ operator, email, name }`. */
        admins: () => admins,
        async addAdmin(operator, email, name, by) {
            if (!backend) refuse(503);
            await backend.addAdmin(operator, email, name, by);
            admins = await backend.admins();
        },
        async removeAdmin(operator, email) {
            if (!backend) refuse(503);
            await backend.removeAdmin(operator, email);
            admins = await backend.admins();
        },
        /** Reads everything again (another server process may have saved). */
        async refresh() {
            if (backend) await load().catch((error) => console.error('site database', error.code || error.message));
        },
    };
}
