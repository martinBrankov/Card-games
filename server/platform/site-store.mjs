// The site's settings in the database (Supabase Postgres, reached only by our server, schema `platform`, which the
// project's public Data API does not expose): the lobby (the shape of lobby/data/lobby.json: kinds, games, banners,
// featured games) and the feature flags (shared/flags.json). The backoffice reads and saves them through the
// platform's API (policy.mjs, admins only); the lobby and the game pages read them from /site/<name>.json. Every save
// checks the version it was based on and keeps the value it replaced in site_config_history. The values are `json`,
// not `jsonb`, so they come back with the keys in the order they were saved (the backoffice compares the text).
//
// The server reaches the database with the project's database password, which an admin enters once in the backoffice
// (POST /v1/database); it is kept in $PLATFORM_STATE/database.json (0600) and never sent back.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseFlags } from '../../shared/flags.ts';

export const SITE_NAMES = ['lobby', 'flags'];
const SEEDS = {
    lobby: new URL('../../lobby/data/lobby.json', import.meta.url),
    flags: new URL('../../shared/flags.json', import.meta.url),
};
const PROJECT = JSON.parse(readFileSync(new URL('../../shared/supabase.json', import.meta.url), 'utf8'));
// Supabase's own root certificate (public; Database settings → SSL): the connection is checked against it.
const CA = readFileSync(new URL('./supabase-ca.crt', import.meta.url), 'utf8');
const MAX_BYTES = 60000;
const SCHEMA = `
create schema if not exists platform;
create table if not exists platform.site_config (
    name text primary key,
    value json not null,
    version bigint not null default 1,
    updated_at timestamptz not null default now(),
    updated_by text not null default 'seed'
);
create table if not exists platform.site_config_history (
    id bigserial primary key,
    name text not null,
    value json not null,
    version bigint not null,
    replaced_at timestamptz not null default now(),
    replaced_by text not null
);`;

/** The connection to the database of the project in shared/supabase.json (direct, IPv6, TLS checked). */
export function supabaseDatabase(password, url = PROJECT.url) {
    const host = 'db.' + new URL(url).hostname.split('.')[0] + '.supabase.co';
    return { host, port: 5432, user: 'postgres', database: 'postgres', password, ssl: { ca: CA, servername: host } };
}

/** Refuses with HTTP `status` (the platform's services answer it). */
function refuse(status = 400) {
    throw Object.assign(new Error('Request refused'), { status });
}

/** A value fit to be saved as `name`: plain JSON of a sane size and shape. The flags are stored as parsed. */
export function checkValue(name, value) {
    if (!SITE_NAMES.includes(name) || !value || typeof value !== 'object' || Array.isArray(value)) refuse();
    if (JSON.stringify(value).length > MAX_BYTES) refuse(413);
    if (name === 'flags') {
        const { categoryOf, ...flags } = parseFlags(value);
        return flags;
    }
    const kinds = value.categories;
    const ok = Array.isArray(kinds) && kinds.every((kind) => kind && typeof kind.id === 'string' && typeof kind.name === 'string'
        && Array.isArray(kind.games) && kind.games.every((game) => game && typeof game.id === 'string'));
    if (!ok) refuse();
    return value;
}

/**
 * The store. `file`: where the database password is kept; `connection(password)`: the pg settings (tests point it at
 * their own database). Until a password is set (or while the database cannot be reached) it serves the files of the
 * deployed code, read-only.
 */
export function siteStore({ file, connection = supabaseDatabase } = {}) {
    let pool = null;
    const rows = new Map();

    function seed(name) {
        return { value: JSON.parse(readFileSync(SEEDS[name], 'utf8')), version: 0, updatedAt: null, updatedBy: 'files' };
    }

    async function load(db) {
        const { rows: list } = await db.query('select name, value, version, updated_at, updated_by from platform.site_config');
        for (const row of list) {
            rows.set(row.name, { value: row.value, version: Number(row.version), updatedAt: row.updated_at, updatedBy: row.updated_by });
        }
    }

    async function open(password) {
        // Loaded only to connect: without a database (the demo, the checks) the store needs no packages.
        const { default: pg } = await import('pg');
        const next = new pg.Pool({ ...connection(password), max: 3, connectionTimeoutMillis: 6000, statement_timeout: 8000 });
        next.on('error', (error) => console.error('site database', error.code || error.message));
        try {
            await next.query(SCHEMA);
            for (const name of SITE_NAMES) {
                await next.query('insert into platform.site_config(name, value) values ($1, $2) on conflict (name) do nothing',
                    [name, JSON.stringify(checkValue(name, seed(name).value))]);
            }
            await load(next);
        } catch (error) {
            await next.end().catch(() => undefined);
            throw error;
        }
        const old = pool;
        pool = next;
        await old?.end().catch(() => undefined);
    }

    return {
        /** Connects with the kept password, if there is one; a failure leaves the files in charge. */
        async start() {
            if (!file || !existsSync(file)) return;
            try {
                await open(JSON.parse(readFileSync(file, 'utf8')).password);
            } catch (error) {
                console.error('site database', error.code || error.message);
            }
        },
        /** Connects with a new password (from the backoffice) and keeps it once the database answered. */
        async connect(password) {
            if (typeof password !== 'string' || password.length < 8 || password.length > 200) refuse();
            try {
                await open(password);
            } catch (error) {
                console.error('site database', error.code || error.message);
                refuse(error.code === '28P01' ? 403 : 502);
            }
            if (file) writeFileSync(file, JSON.stringify({ password }), { mode: 0o600 });
        },
        connected: () => pool !== null,
        /** The current value of `name` with its version (0 = the files of the code, no database yet). */
        read(name) {
            return rows.get(name) ?? seed(name);
        },
        /** Saves `value` as `name` if the stored version is still `version`; returns the new version. */
        async save(name, value, version, by) {
            if (!pool) refuse(503);
            const checked = checkValue(name, value);
            if (!Number.isInteger(version)) refuse();
            const client = await pool.connect();
            try {
                await client.query('begin');
                const { rows: [row] } = await client.query('select value, version from platform.site_config where name = $1 for update', [name]);
                if (!row || Number(row.version) !== version) refuse(409);
                await client.query('insert into platform.site_config_history(name, value, version, replaced_by) values ($1, $2, $3, $4)',
                    [name, JSON.stringify(row.value), row.version, by]);
                const { rows: [next] } = await client.query(
                    'update platform.site_config set value = $2, version = version + 1, updated_at = now(), updated_by = $3 where name = $1 returning version, updated_at',
                    [name, JSON.stringify(checked), by]);
                await client.query('commit');
                rows.set(name, { value: checked, version: Number(next.version), updatedAt: next.updated_at, updatedBy: by });
                return Number(next.version);
            } catch (error) {
                await client.query('rollback').catch(() => undefined);
                throw error;
            } finally {
                client.release();
            }
        },
        /** Reads every value again (another server process may have saved). */
        async refresh() {
            if (pool) await load(pool).catch((error) => console.error('site database', error.code || error.message));
        },
    };
}
