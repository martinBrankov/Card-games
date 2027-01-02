// The platform's database for real (platform-database.mjs, both stores, the services on top): on a PostgreSQL of this
// computer (`npm run db:start`), in a database of its own whose owner has the rights Supabase gives `postgres`: it may
// make roles and is no superuser. Without that PostgreSQL the tests are skipped (CI has it).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { LOGIN, savedLogin } from '../platform-database.mjs';
import { Coins } from '../../coins/coins.mjs';
import { coinsStore } from '../../coins/store.mjs';
import { playersStore } from '../../players/store.mjs';
import { GLOBAL, siteStore } from '../../settings/site-store.mjs';
import { bundle, folder, freePort, key, PLATFORM, service, until } from './service.mjs';

const CLUSTER = join(PLATFORM, '.local/finance.json');
const skip = existsSync(CLUSTER) && existsSync(join(PLATFORM, 'node_modules/pg')) ? false : 'no local PostgreSQL (npm run db:start)';
const { default: pg } = skip ? {} : await import('pg');
const cluster = skip ? null : JSON.parse(readFileSync(CLUSTER, 'utf8'));
const PASSWORD = 'the-project-password';

/** Runs `sql` as the cluster's superuser. */
async function admin(sql, args, database = cluster.database) {
    const client = new pg.Client({ ...cluster, database });
    await client.connect();
    try {
        return (await client.query(sql, args)).rows;
    } finally {
        await client.end();
    }
}

/** A project of its own, as Supabase makes one: `{ settings, connection, sql }`. */
async function project(t) {
    const name = 'test_' + randomBytes(6).toString('hex');
    await admin(`create role ${name} login createrole password '${PASSWORD}'`);
    await admin(`create database ${name} owner ${name}`);
    const sql = (text, args) => admin(text, args, name);
    await sql(`create schema auth; create table auth.users(id uuid primary key, email text, raw_app_meta_data jsonb);
        grant usage on schema auth to ${name}; grant select, update on auth.users to ${name}`);
    const open = [];
    t.after(async () => {
        await Promise.all(open.map((store) => store.close()));
        await admin(`drop database ${name} with (force)`);
        await admin(`drop role if exists ${LOGIN}`);
        await admin(`drop role ${name}`);
    });
    const settings = { host: cluster.host, port: cluster.port, user: name, database: name };
    const connection = (password, user) => ({ ...settings, password, ...(user === LOGIN ? { user } : {}) });
    /** A settings store on it, closed after the test. */
    const store = (options) => {
        open.push(siteStore({ connection, ...options }));
        return open.at(-1);
    };
    return { settings, sql, connection, store };
}

const uuid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const quiet = (t) => t.mock.method(console, 'error', () => {});

// The login is one per cluster, so the tests go one after another.
test('the platform`s database', { skip, concurrency: false }, async (all) => {
    await all.test('coins: two purchases at once never spend the same coins, every change is written down', async (t) => {
        const db = await project(t);
        const file = join(folder(t), 'database.json');
        await db.store({ file }).connect(PASSWORD, ['gamuko']);
        const store = await coinsStore({ file, connection: db.connection });
        const coins = new Coins({ store, now: () => Date.now() });
        try {
            const player = uuid(7);
            await store.update(player, 'start', () => ({ balance: 22, state: {}, move: { amount: 22, reason: 'test' } }));
            const many = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => coins.buy(player, 'hint', 'purchase-number-' + i)));
            assert.equal(many.filter((r) => r.status === 'fulfilled').length, 4);
            const same = await Promise.all([1, 2, 3].map(() => coins.buy(player, 'undo', 'the-same-purchase')));
            assert.deepEqual(same.map((s) => s.balance), [1, 1, 1]);
            const [{ sum, count }] = await db.sql('select sum(amount)::int as sum, count(*)::int as count from platform.coin_moves where player = $1', [player]);
            assert.deepEqual([sum, count, (await coins.state(player)).balance], [1, 6, 1]);
            assert.equal((await coins.wear(player, 'emerald')).skin, 'emerald');
        } finally {
            await store.close();
        }
    });

    await all.test('the project`s password makes a login that owns only the platform`s schema, and is not kept', async (t) => {
        const db = await project(t);
        const errors = quiet(t);
        const file = join(folder(t), 'database.json');
        const store = db.store({ file });
        await assert.rejects(store.connect('a-wrong-password'), { status: 403 });
        assert.equal(existsSync(file), false);
        errors.mock.resetCalls();
        await store.connect(PASSWORD, ['gamuko']);
        assert.equal(errors.mock.callCount(), 0, String(errors.mock.calls[0]?.arguments));
        const login = savedLogin(file);
        assert.equal(login.user, LOGIN);
        assert.equal(readFileSync(file, 'utf8').includes(PASSWORD), false);
        assert.equal(await store.save(GLOBAL, 'rules', { games: { go: { all: false } } }, 1, 'admin'), 2);

        const own = new pg.Client(db.connection(login.password, LOGIN));
        await own.connect();
        for (const forbidden of ['select * from auth.users', 'update auth.users set email = null', 'create table public.x(a int)', 'create role other', 'create schema other'])
            await assert.rejects(own.query(forbidden), { code: '42501' }, forbidden);
        const [{ others }] = await db.sql(`select count(*)::int as others from pg_class where relnamespace = 'platform'::regnamespace and relkind in ('r', 'S') and relowner <> '${LOGIN}'::regrole`);
        assert.equal(others, 0, 'it owns every table and sequence');

        // the mark „bot“ in the accounts: only for bots of the platform
        await db.sql(`insert into auth.users(id, raw_app_meta_data) values ('${uuid(1)}', '{"admin": true}'), ('${uuid(2)}', null)`);
        await own.query(`insert into platform.players(id, operator, external, bot) values ('${uuid(1)}', 'g', '1', false), ('${uuid(2)}', 'g', '2', true)`);
        await own.query('select platform.mark_bot($1), platform.mark_bot($2)', [uuid(1), uuid(2)]);
        assert.deepEqual((await db.sql('select raw_app_meta_data as data from auth.users order by id')).map((r) => r.data), [{ admin: true }, { bot: true }]);
        await own.end();

        // the password entered again (another server, a lost file): a new password for the same login
        const again = db.store({ file });
        await again.connect(PASSWORD, ['gamuko']);
        assert.notEqual(savedLogin(file).password, login.password);
        assert.equal(again.read(GLOBAL, 'rules').version, 2);
    });

    await all.test('a server that kept the project`s password changes to its own login at the next start; the tables stay', async (t) => {
        const db = await project(t);
        const errors = quiet(t);
        const dir = folder(t);
        const [file, snapshot] = [join(dir, 'database.json'), join(dir, 'settings.json')];
        // the tables as the version before made them: owned by the project's user
        const old = new pg.Client(db.connection(PASSWORD));
        await old.connect();
        await old.query(`create schema platform; create table platform.settings(scope text not null, name text not null, value json not null, version bigint not null default 1,
            updated_at timestamptz not null default now(), updated_by text not null default 'seed', primary key (scope, name));
            insert into platform.settings(scope, name, value, version) values ('global', 'rules', '{"games":{"go":{"all":false}},"categories":{}}', 7)`);
        await old.end();
        writeFileSync(file, JSON.stringify({ password: PASSWORD }));
        // both services start together, as on the server
        const store = db.store({ file, snapshot });
        const [players] = await Promise.all([playersStore({ file, connection: db.connection }), store.start(['gamuko'])]);
        assert.equal(errors.mock.callCount(), 0, String(errors.mock.calls[0]?.arguments));
        assert.equal(savedLogin(file).user, LOGIN);
        assert.equal(store.read(GLOBAL, 'rules').version, 7);
        await players.insert({ id: uuid(3), operator: 'g', external: '3', name: 'Ива', nameKey: 'ива', bot: false });
        assert.equal((await players.find('g', '3')).name, 'Ива');
        await players.close();

        // the login is refused once: not asked again until an admin enters the password
        const right = readFileSync(file, 'utf8');
        writeFileSync(file, JSON.stringify({ user: LOGIN, password: 'x'.repeat(20) }));
        let tries = 0;
        const refused = db.store({ file, snapshot, connection: (...args) => (tries++, db.connection(...args)) });
        await refused.start(['gamuko']);
        await refused.refresh(['gamuko']);
        assert.deepEqual([tries, refused.connected(), refused.waiting(), refused.known()], [1, false, false, true]);
        writeFileSync(file, right);
        await refused.refresh(['gamuko']);
        assert.equal(refused.connected(), true);
    });

    await all.test('the database comes back: the settings store connects, seeds and saves', async (t) => {
        const db = await project(t);
        quiet(t);
        const file = join(folder(t), 'database.json');
        writeFileSync(file, JSON.stringify({ password: PASSWORD }));
        let away = true;
        const store = db.store({ file, connection: (...args) => ({ ...db.connection(...args), ...(away ? { port: 1 } : {}) }) });
        await store.start(['gamuko']);
        assert.deepEqual([store.connected(), store.known()], [false, false]);
        away = false;
        await store.refresh(['gamuko', 'later']);
        assert.deepEqual([store.connected(), store.known()], [true, true]);
        assert.equal(store.read('later', 'lobby').version, 1);
        await store.refresh(['gamuko', 'later', 'newer']); // an operator made while its settings could not be written
        assert.equal(await store.save('newer', 'flags', {}, 1, 'x'), 2);
        await store.copy('operators', [{ id: 'a' }]);
        await store.copy('operators', [{ id: 'a' }, { id: 'b' }]);
        await db.sql("insert into platform.copies(name, day, value) values ('operators', current_date - 1, '[]'), ('operators', current_date - 40, '[]')");
        await store.copy('operators', [{ id: 'b' }]);
        assert.deepEqual(await store.lastCopy('operators'), [{ id: 'b' }]);
        assert.equal((await db.sql('select count(*)::int as n from platform.copies'))[0].n, 2, 'one a day, a month back');
    });

    await all.test('the players of the SQLite file move into the database, a second crowd stays out', async (t) => {
        const db = await project(t);
        const errors = quiet(t);
        const lines = t.mock.method(console, 'log', () => {});
        const dir = folder(t);
        const [file, sqlite] = [join(dir, 'database.json'), join(dir, 'players.sqlite')];
        const bot = (n, persona, name = 'Bot_' + n) => ({ id: uuid(n), operator: 'gamuko', external: uuid(n), name, nameKey: name.toLowerCase(), bot: true, profile: { key: persona } });
        const rating = (n, value) => ({ player: uuid(n), game: 'chess', rating: value, games: 1, wins: 1, draws: 0, losses: 0 });
        const before = await playersStore({ sqlite });
        for (const p of [bot(1, 'p1'), bot(2, 'p2'), { id: uuid(3), operator: 'gamuko', external: uuid(3), name: 'Мария', nameKey: 'мария', bot: false },
            { id: uuid(4), operator: 'other', external: 'x', name: 'Zed', nameKey: 'zed', bot: false }]) await before.insert(p);
        await before.saveRatings([rating(1, 1500), rating(2, 1400), rating(3, 1300), rating(4, 1250)]);
        await before.seen(uuid(3));
        await before.addMatch('chess', [[{ id: uuid(3) }], [{ id: uuid(2) }]], { score: 1 });
        const seen = (await before.find('gamuko', uuid(3))).lastSeen;
        await before.close();

        await db.sql(`insert into auth.users(id) values ('${uuid(1)}'), ('${uuid(2)}'), ('${uuid(9)}')`);
        await db.store({ file }).connect(PASSWORD);
        // the database has the persona p1 already (with another account), Zed under another id, and somebody else called Мария
        const first = await playersStore({ file, connection: db.connection });
        for (const p of [bot(9, 'p1', 'Other_1'), { id: uuid(8), operator: 'other', external: 'x', name: 'Zed', nameKey: 'zed', bot: false },
            { id: uuid(7), operator: 'third', external: 'y', name: 'МАРИЯ', nameKey: 'мария', bot: false }]) await first.insert(p);
        await first.close();

        const store = await playersStore({ file, sqlite, connection: db.connection });
        assert.deepEqual((await store.bots()).map((b) => [b.name, b.ratings.chess?.rating]).sort(), [['Bot_2', 1400], ['Other_1', undefined]]);
        const maria = await store.find('gamuko', uuid(3));
        assert.deepEqual([maria.name, maria.ratings.chess.rating, maria.lastSeen], ['Мария', 1300, seen]);
        assert.equal((await store.find('other', 'x')).ratings.chess.rating, 1250, 'by the operator`s own id');
        assert.equal((await db.sql('select count(*)::int as n from platform.matches'))[0].n, 1);
        assert.deepEqual((await db.sql("select id from auth.users where raw_app_meta_data->>'bot' = 'true'")).map((r) => r.id), [uuid(2)]);
        assert.match(lines.mock.calls.at(-1).arguments[0], /3 moved .*left out.*: 1$/);
        assert.deepEqual([existsSync(sqlite), existsSync(sqlite + '.moved')], [false, true]);
        assert.equal(errors.mock.callCount(), 0, String(errors.mock.calls[0]?.arguments));
        await store.close();
    });

    await all.test('the players` service waits for the database, and the bots` service for it', async (t) => {
        const db = await project(t);
        const bots = bundle(t, 'bots');
        const dir = folder(t);
        const file = join(dir, 'database.json');
        writeFileSync(file, JSON.stringify({ password: 'wrong-for-now' }));
        const [port, playersPort] = [await freePort(), await freePort()];
        const [adminKey, gameKey, crowdKey] = [key('a'), key('b'), key('c')];
        const keeper = { PLAYERS_PORT: playersPort, PLAYERS_KEY: gameKey, PLAYERS_ADMIN: crowdKey, PLAYERS_DB: join(dir, 'players.sqlite'),
            SITE_DATABASE: file, SITE_PG: JSON.stringify(db.settings), DATABASE_RETRY_MS: 100 };
        const env = { BOT_PORT: port, BOT_ADMIN: adminKey, BOT_KEY: key('s'), OPERATORS: '["X"]', BOT_DB: join(dir, 'bots.sqlite'),
            PLAYERS_PORT: playersPort, PLAYERS_ADMIN: crowdKey, PLAYERS_RETRY_MS: 100, PERSONAS: '12', PERSONA_FLOOR: '12' };
        const tell = await service(t, '../players/main.mjs', playersPort, keeper);
        const ask = await service(t, bots, port, env);
        const player = () => tell('/player', gameKey, { game: 'chess', operator: 'gamuko', player: uuid(5), name: 'Ива' });
        assert.equal((await player()).status, 503);
        await db.store({ file }).connect(PASSWORD);
        let answer = {};
        const timer = setInterval(async () => (answer = await player()), 100);
        await until(() => answer.status === 200);
        clearInterval(timer);
        const record = { rating: 1200, wins: 0, losses: 0, leaves: 0, drops: 0 };
        assert.deepEqual(answer.body, { id: uuid(5), rating: 1200, record });
        const who = { operator: 'gamuko', player: uuid(5) };
        await tell('/quit', gameKey, { game: 'chess', who, how: 'leave' });
        await tell('/quit', gameKey, { game: 'chess', who, how: 'drop' });
        await tell('/outcome', gameKey, { game: 'chess', won: [], lost: [who], drew: [], against: [], rated: false });
        assert.deepEqual((await player()).body.record, { ...record, losses: 1, leaves: 1, drops: 1 }, 'kept in the database');
        assert.equal(existsSync(keeper.PLAYERS_DB), false);
        assert.equal((await ask('/settings', adminKey, { operator: 'X', game: 'chess', enabled: true, delay: 7, version: 1 })).status, 200);
        let stats;
        const look = setInterval(async () => ({ stats } = (await ask('/roster', adminKey, {})).body), 100);
        await until(() => stats?.bots === 12);
        clearInterval(look);
        assert.deepEqual([stats.store, stats.bots], ['postgres', 12]);

        // a new server: the bots are the same, and the operators' settings come back from their copy
        let copy = [];
        const watch = setInterval(async () => (copy = await db.sql("select value from platform.copies where name = 'bots'")), 100);
        await until(() => copy[0]?.value.some((r) => r.game === 'chess' && r.enabled));
        clearInterval(watch);
        const other = await freePort();
        const again = await service(t, bots, other, { ...env, BOT_PORT: other, BOT_DB: join(dir, 'new.sqlite') });
        const { settings } = (await again('/settings', adminKey, { operator: 'X' })).body;
        const chess = settings.find((r) => r.game === 'chess');
        assert.deepEqual([chess.enabled, chess.delay], [1, 7]);
        assert.equal((await again('/roster', adminKey, {})).body.stats.bots, 12);
    });
});
