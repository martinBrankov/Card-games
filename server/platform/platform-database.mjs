// The platform's part of the project's database (Supabase Postgres): where it is, its tables – all in the schema
// `platform`, which the project's public Data API does not expose – and the login the server uses. Two services share
// it: the settings (server/settings/site-store.mjs) and the players (server/players/store.mjs, in the players' service).
//
// The project's own password opens everything, the accounts too, so the server does not keep it: the first connection
// with it makes the login `card_platform`, which owns only this schema, and only that login's password stays on the
// server, in $PLATFORM_STATE/database.json (0600).
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { repoFile, writeWhole } from './files.mjs';

// Found from the repository's root, so the bots' bundle can use this module too.
const PROJECT = JSON.parse(readFileSync(repoFile('shared/supabase.json'), 'utf8'));
// Supabase's own root certificate (public; Database settings → SSL): the connection is checked against it.
const CA = readFileSync(repoFile('server/platform/supabase-ca.crt'), 'utf8');
/** The server's login: it owns the schema `platform` and reaches nothing else. */
export const LOGIN = 'card_platform';
/** The copies of the server's own files (`platform.copies`) are kept this long. */
const COPY_DAYS = 30;

/**
 * The connection of `user` to the database: the project's in shared/supabase.json (direct, IPv6, TLS checked), or another
 * PostgreSQL in SITE_PG (tests: `{ host, port, user, database }`, its user in the place of `postgres`).
 */
export function databaseSettings(password, user = 'postgres') {
    if (process.env.SITE_PG) return { ...JSON.parse(process.env.SITE_PG), password, ...(user === LOGIN ? { user } : {}) };
    const host = 'db.' + new URL(PROJECT.url).hostname.split('.')[0] + '.supabase.co';
    return { host, port: 5432, user, database: 'postgres', password, ssl: { ca: CA, servername: host } };
}

/** True if the database refused the password: asking again with the same one only gets the server's address banned. */
export const wrongPassword = (error) => error?.code === '28P01';

/** The login kept in `file` (`{ user, password }`; the first version kept only the project's password), or null. */
export function savedLogin(file) {
    if (!file || !existsSync(file)) return null;
    const { user = 'postgres', password } = JSON.parse(readFileSync(file, 'utf8'));
    return { user, password };
}

export function saveLogin(file, login) {
    writeWhole(file, JSON.stringify(login));
}

// Both services may start at once: the lock lets one make the tables while the other waits.
const SCHEMA = `
select pg_advisory_xact_lock(hashtextextended('platform schema', 0));
do $$ begin
    if to_regnamespace('platform') is null then create schema platform; end if;
end $$;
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
create table if not exists platform.copies (
    name text not null, day date not null default current_date, value json not null,
    updated_at timestamptz not null default now(), primary key (name, day)
);
comment on table platform.copies is 'Daily copies of the files only the server has: operators, networks, bot settings.';
do $$ begin
    -- The first version kept one lobby and one set of flags for the site: they became the operator gamuko's.
    if to_regclass('platform.site_config') is not null then
        insert into platform.settings(scope, name, value, version, updated_at, updated_by)
        select 'gamuko', name, value, version, updated_at, updated_by from platform.site_config on conflict do nothing;
    end if;
end $$;
create table if not exists platform.players (
    id uuid primary key, operator text not null, external text not null, name text, name_key text unique,
    bot boolean not null default false, profile json, created_at timestamptz not null default now(), last_seen timestamptz,
    unique (operator, external)
);
comment on column platform.players.bot is 'A bot that passes for a player (server/platform/bots). Only the main admins see it.';
create table if not exists platform.ratings (
    player uuid not null references platform.players(id) on delete cascade, game text not null, rating integer not null,
    games integer not null default 0, wins integer not null default 0, draws integer not null default 0,
    losses integer not null default 0, updated_at timestamptz not null default now(), primary key (player, game)
);
alter table platform.ratings add column if not exists leaves integer not null default 0;
alter table platform.ratings add column if not exists drops integer not null default 0;
create table if not exists platform.matches (
    id bigserial primary key, game text not null, played_at timestamptz not null default now(), players json not null,
    result json not null
);
create table if not exists platform.coins (
    player uuid primary key, balance integer not null default 0 check (balance >= 0), state json not null default '{}',
    updated_at timestamptz not null default now()
);
create table if not exists platform.coin_moves (
    id bigserial primary key, player uuid not null, at timestamptz not null default now(), amount integer not null,
    reason text not null, key text not null, balance integer not null, unique (player, key)
);
comment on table platform.coin_moves is 'Every change of a balance of Gamuko Coins (server/coins). Rows are only added.';
create index if not exists players_bot on platform.players (bot, name_key);`;

// The one thing outside the schema: the mark „bot“ on a bot's account. The function runs with the project's rights and
// does only this, only for accounts that are bots in `players`.
const MARK_BOT = `
create or replace function platform.mark_bot(account uuid) returns void language sql security definer set search_path = '' as $$
    update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"bot": true}'::jsonb
    where id = account and exists (select 1 from platform.players p where p.id = account and p.bot)
$$;
revoke all on function platform.mark_bot(uuid) from public;
grant execute on function platform.mark_bot(uuid) to ${LOGIN};`;

const OWNERS = `
do $$ declare item record; begin
    alter schema platform owner to ${LOGIN};
    for item in select oid::regclass as name from pg_class
        where relnamespace = 'platform'::regnamespace and relkind in ('r', 'p') and relowner <> '${LOGIN}'::regrole
    loop
        execute format('alter table %s owner to ${LOGIN}', item.name);
    end loop;
end $$;`;

/** The form PostgreSQL keeps a password in (SCRAM-SHA-256): sent instead of the password, which would stay in the database's log. */
function scramVerifier(password, salt = randomBytes(16), rounds = 4096) {
    const salted = pbkdf2Sync(password, salt, rounds, 32, 'sha256');
    const keyed = (text) => createHmac('sha256', salted).update(text).digest();
    const stored = createHash('sha256').update(keyed('Client Key')).digest('base64');
    return `SCRAM-SHA-256$${rounds}:${salt.toString('base64')}$${stored}:${keyed('Server Key').toString('base64')}`;
}

/** One connection for `work`. */
async function withClient(settings, work) {
    const { default: pg } = await import('pg'); // only to connect: the demo and the checks need no packages
    const client = new pg.Client({ connectionTimeoutMillis: 6000, statement_timeout: 8000, ...settings });
    client.on('error', (error) => console.error('platform database', error.code || error.message));
    await client.connect();
    try {
        return await work(client);
    } finally {
        await client.end().catch(() => undefined);
    }
}

/**
 * Makes the server's login (or gives it a new password) with `connection` = the project's own; returns
 * `{ user, password }` once it really opens the schema. All or nothing: after an error the database is as it was.
 */
export async function makeLogin(connection) {
    const password = randomBytes(32).toString('hex');
    await withClient(connection, async (client) => {
        await client.query('begin');
        try {
            await client.query(SCHEMA);
            await client.query(`do $$ begin
                if not exists (select from pg_roles where rolname = '${LOGIN}') then create role ${LOGIN}; end if;
            end $$`);
            await client.query(`alter role ${LOGIN} with login password '${scramVerifier(password)}'`);
            await client.query(`grant ${LOGIN} to current_user`); // to hand the tables over, and to use them with either login
            const { rows: [{ accounts }] } = await client.query("select to_regclass('auth.users') is not null as accounts");
            if (accounts) await client.query(MARK_BOT);
            await client.query(OWNERS);
            await client.query('commit');
        } catch (error) {
            await client.query('rollback').catch(() => undefined);
            throw error;
        }
    });
    await withClient({ ...connection, user: LOGIN, password }, (client) => client.query('select 1 from platform.settings, platform.players limit 1'))
        .catch((error) => { throw Error('the new login does not open it (' + (error.code || error.message) + ')'); });
    return { user: LOGIN, password };
}

/** Opens the database with `settings` and makes sure the tables are there. `name` stands in the log. */
export async function openDatabase(settings, name) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ max: 3, connectionTimeoutMillis: 6000, statement_timeout: 8000, ...settings });
    pool.on('error', (error) => console.error(name, error.code || error.message));
    try {
        await pool.query(SCHEMA);
    } catch (error) {
        await pool.end().catch(() => undefined);
        throw error;
    }
    return pool;
}

/** Today's copy of something only the server has (`name`), and the newest one, for a server that starts from nothing. */
export const copies = (pool) => ({
    async copy(name, value) {
        await pool.query(`insert into platform.copies(name, value) values ($1, $2)
            on conflict (name, day) do update set value = excluded.value, updated_at = now()`, [name, JSON.stringify(value)]);
        await pool.query('delete from platform.copies where name = $1 and day < current_date - $2::int', [name, COPY_DAYS]);
    },
    async lastCopy(name) {
        const { rows: [row] } = await pool.query('select value from platform.copies where name = $1 order by day desc limit 1', [name]);
        return row?.value ?? null;
    },
});
