// Every player of the platform's online games, people and bots alike (Martin, 21.12.2026: „всеки играч да получава
// уникално ИД независимо бот или нормален играч е“; „в базата такива потребители се маркират като ботове, това е видимо
// единствено за администратора“): `players` (a unique id, the operator and its own id for the player, the name,
// `bot` – seen only by the backoffice's main admins – and, for a bot, its persona), `ratings` (per player and game) and
// `matches` (the rated games people played); `leaves` and `drops`: games left before the end, connections lost during one. The site's players keep the id of their account (Supabase); players of
// other operators get a new one; bots get the id of the account made for them (bots/accounts.mjs) or a new one.
//
// Where: the Supabase database (platform-database.mjs) once its login is on the server ($PLATFORM_STATE/database.json,
// written by server/settings); without one (the demo, the checks, a server before its first connection) a SQLite file, whose
// players move into the database when it comes. A database that does not answer is never replaced by the file: the
// crowd would be made a second time and the ratings would split. Only the players' service (main.mjs) writes here.
import { existsSync, renameSync } from 'node:fs';
import { copies, databaseSettings, openDatabase, savedLogin } from '../platform/platform-database.mjs';

const SQLITE_SCHEMA = `PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, operator TEXT NOT NULL, external TEXT NOT NULL, name TEXT,
    name_key TEXT UNIQUE, bot INTEGER NOT NULL DEFAULT 0, profile TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen TEXT, UNIQUE (operator, external));
CREATE TABLE IF NOT EXISTS ratings (player TEXT NOT NULL, game TEXT NOT NULL, rating INTEGER NOT NULL,
    games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0, leaves INTEGER NOT NULL DEFAULT 0, drops INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (player, game));
CREATE TABLE IF NOT EXISTS matches (id INTEGER PRIMARY KEY, game TEXT NOT NULL, played_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    players TEXT NOT NULL, result TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS players_bot ON players (bot, name_key);`;

const COLUMNS = 'id, operator, external, name, bot, profile, created_at, last_seen';
const PAGE = 50;
/** A name search for `LIKE`: lower case, its wildcards (% _) and the escape (\) taken literally. */
const likeText = (query) => String(query ?? '').toLowerCase().replace(/[\\%_]/g, (c) => '\\' + c);

/** The ratings of player `id` among rating rows: game → { rating, games, wins, draws, losses, leaves, drops }. */
const ratingsFor = (id, ratings) => Object.fromEntries(ratings.filter((r) => String(r.player) === String(id))
    .map((r) => [r.game, { rating: r.rating, games: r.games, wins: r.wins, draws: r.draws, losses: r.losses, leaves: r.leaves ?? 0, drops: r.drops ?? 0 }]));

/** A row as the services use it: booleans, parsed JSON, a ratings map. */
function shape(row, ratings = []) {
    const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v ?? null);
    const time = (v) => (v instanceof Date ? v.toISOString() : v ?? null);
    return {
        id: String(row.id), operator: row.operator, external: row.external, name: row.name ?? null, bot: Boolean(row.bot),
        profile: parse(row.profile), createdAt: time(row.created_at), lastSeen: time(row.last_seen),
        ratings: ratingsFor(row.id, ratings),
    };
}

/** True for a clash on a unique column (the name of a player of another operator may be someone's here already). */
const clash = (error) => error?.code === '23505' || /UNIQUE constraint/.test(error?.message ?? '');

async function postgres(settings) {
    const pool = await openDatabase(settings, 'players database');
    const q = async (sql, args = []) => (await pool.query(sql, args)).rows;
    const ratingsOf = (ids) => (ids.length ? q('select * from platform.ratings where player = any($1::uuid[])', [ids]) : []);
    return {
        kind: 'postgres',
        async bots() {
            const rows = await q(`select ${COLUMNS} from platform.players where bot`);
            const ratings = await q('select r.* from platform.ratings r join platform.players p on p.id = r.player where p.bot');
            return rows.map((row) => shape(row, ratings));
        },
        async find(operator, external) {
            const [row] = await q(`select ${COLUMNS} from platform.players where operator = $1 and external = $2`, [operator, external]);
            return row ? shape(row, await ratingsOf([row.id])) : null;
        },
        async insert(p) {
            const args = [p.id, p.operator, p.external, p.name, p.nameKey, p.bot, p.profile ? JSON.stringify(p.profile) : null, p.createdAt ?? new Date().toISOString()];
            await pool.query('insert into platform.players (id, operator, external, name, name_key, bot, profile, created_at) values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (operator, external) do nothing', args);
        },
        async nameFree(key) {
            return !(await q('select 1 from platform.players where name_key = $1', [key])).length;
        },
        async seen(id) {
            await pool.query('update platform.players set last_seen = now() where id = $1', [id]);
        },
        async saveRatings(rows) {
            for (const r of rows) {
                await pool.query(`insert into platform.ratings (player, game, rating, games, wins, draws, losses, leaves, drops) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                    on conflict (player, game) do update set rating = $3, games = $4, wins = $5, draws = $6, losses = $7, leaves = $8, drops = $9, updated_at = now()`,
                [r.player, r.game, r.rating, r.games, r.wins, r.draws, r.losses, r.leaves ?? 0, r.drops ?? 0]);
            }
        },
        async addMatch(game, players, result) {
            await pool.query('insert into platform.matches (game, players, result) values ($1, $2, $3)', [game, JSON.stringify(players), JSON.stringify(result)]);
        },
        async list({ bot = null, query = '', ids = null, offset = 0, limit = PAGE }) {
            const where = ['($1::boolean is null or bot = $1)', "($2 = '' or name_key like '%' || $2 || '%' escape '\\')", '($3::uuid[] is null or id = any($3::uuid[]))'];
            const args = [bot, likeText(query), ids];
            const [{ total }] = await q(`select count(*)::int as total from platform.players where ${where.join(' and ')}`, args);
            const rows = await q(`select ${COLUMNS} from platform.players where ${where.join(' and ')} order by last_seen desc nulls last, name_key limit $4 offset $5`, [...args, limit, offset]);
            return { total, rows: rows.map((row) => shape(row, [])), ratings: await ratingsOf(rows.map((r) => r.id)) };
        },
        /** Marks the bots' accounts in Supabase Auth too (app_metadata.bot), where the project's admins see users. */
        async markAccounts(ids) {
            await pool.query('select platform.mark_bot(id) from unnest($1::uuid[]) as id', [ids])
                .catch((error) => console.error('mark bot accounts', error.code || error.message));
        },
        ...copies(pool),
        /**
         * Takes over what a SQLite file kept (all or nothing): players, ratings of games they are not rated in here yet,
         * matches. A name somebody has here already is kept without its key.
         */
        async takeOver({ players, ratings, matches }) {
            const client = await pool.connect();
            const add = (withKey) => client.query(`insert into platform.players (id, operator, external, name, name_key, bot, profile, created_at, last_seen)
                select id, operator, external, name, ${withKey ? 'name_key' : 'null'}, bot, profile, created_at, last_seen
                from json_to_recordset($1::json) as r(id uuid, operator text, external text, name text, name_key text, bot boolean, profile json, created_at timestamptz, last_seen timestamptz)
                on conflict do nothing`, [JSON.stringify(players)]);
            try {
                await client.query('begin');
                await add(true);
                await add(false);
                await client.query(`insert into platform.ratings (player, game, rating, games, wins, draws, losses, leaves, drops)
                    select p.id, r.game, r.rating, r.games, r.wins, r.draws, r.losses, coalesce(r.leaves, 0), coalesce(r.drops, 0)
                    from json_to_recordset($1::json) as r(operator text, external text, game text, rating int, games int, wins int, draws int, losses int, leaves int, drops int)
                    join platform.players p using (operator, external) on conflict do nothing`, [JSON.stringify(ratings)]);
                await client.query(`insert into platform.matches (game, played_at, players, result) select game, played_at, players, result
                    from json_to_recordset($1::json) as r(game text, played_at timestamptz, players json, result json)`, [JSON.stringify(matches)]);
                await client.query('commit');
            } catch (error) {
                await client.query('rollback').catch(() => undefined);
                throw error;
            } finally {
                client.release();
            }
        },
        close: () => pool.end(),
    };
}

async function sqlite(file) {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(file);
    db.exec(SQLITE_SCHEMA);
    for (const column of ['leaves', 'drops'])
        if (!db.prepare('PRAGMA table_info(ratings)').all().some((c) => c.name === column)) db.exec(`ALTER TABLE ratings ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`);
    const ratingsOf = (ids) => (ids.length ? db.prepare(`SELECT * FROM ratings WHERE player IN (${ids.map(() => '?').join(',')})`).all(...ids) : []);
    return {
        kind: 'sqlite',
        async bots() {
            const rows = db.prepare(`SELECT ${COLUMNS} FROM players WHERE bot = 1`).all();
            const ratings = db.prepare('SELECT r.* FROM ratings r JOIN players p ON p.id = r.player WHERE p.bot = 1').all();
            return rows.map((row) => shape(row, ratings));
        },
        async find(operator, external) {
            const row = db.prepare(`SELECT ${COLUMNS} FROM players WHERE operator = ? AND external = ?`).get(operator, external);
            return row ? shape(row, ratingsOf([row.id])) : null;
        },
        async insert(p) {
            db.prepare('INSERT INTO players (id, operator, external, name, name_key, bot, profile, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (operator, external) DO NOTHING')
                .run(p.id, p.operator, p.external, p.name, p.nameKey, p.bot ? 1 : 0, p.profile ? JSON.stringify(p.profile) : null, p.createdAt ?? new Date().toISOString());
        },
        async nameFree(key) {
            return !db.prepare('SELECT 1 FROM players WHERE name_key = ?').get(key);
        },
        async seen(id) {
            db.prepare('UPDATE players SET last_seen = ? WHERE id = ?').run(new Date().toISOString(), id);
        },
        async saveRatings(rows) {
            const upsert = db.prepare(`INSERT INTO ratings (player, game, rating, games, wins, draws, losses, leaves, drops) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (player, game) DO UPDATE SET rating = excluded.rating, games = excluded.games, wins = excluded.wins,
                draws = excluded.draws, losses = excluded.losses, leaves = excluded.leaves, drops = excluded.drops, updated_at = CURRENT_TIMESTAMP`);
            for (const r of rows) upsert.run(r.player, r.game, r.rating, r.games, r.wins, r.draws, r.losses, r.leaves ?? 0, r.drops ?? 0);
        },
        async addMatch(game, players, result) {
            db.prepare('INSERT INTO matches (game, players, result) VALUES (?, ?, ?)').run(game, JSON.stringify(players), JSON.stringify(result));
        },
        async list({ bot = null, query = '', ids = null, offset = 0, limit = PAGE }) {
            const where = ['(? IS NULL OR bot = ?)', "(? = '' OR name_key LIKE '%' || ? || '%' ESCAPE '\\')"];
            const args = [bot === null ? null : Number(bot), bot === null ? null : Number(bot), likeText(query), likeText(query)];
            if (ids) where.push(`id IN (${ids.map(() => '?').join(',') || "''"})`), args.push(...ids);
            const { total } = db.prepare(`SELECT count(*) AS total FROM players WHERE ${where.join(' AND ')}`).get(...args);
            const rows = db.prepare(`SELECT ${COLUMNS} FROM players WHERE ${where.join(' AND ')} ORDER BY last_seen IS NULL, last_seen DESC, name_key LIMIT ? OFFSET ?`)
                .all(...args, limit, offset);
            return { total, rows: rows.map((row) => shape(row, [])), ratings: ratingsOf(rows.map((r) => r.id)) };
        },
        async markAccounts() {},
        async copy() {},
        lastCopy: async () => null,
        /** Everything, for `takeOver` of the database. */
        everything() {
            // SQLite's own times are UTC without saying so
            const time = (v) => (v && !v.includes('T') ? v.replace(' ', 'T') + 'Z' : v);
            return {
                players: db.prepare('SELECT * FROM players').all().map((p) => ({ ...p, bot: Boolean(p.bot), profile: p.profile && JSON.parse(p.profile),
                    created_at: time(p.created_at), last_seen: time(p.last_seen) })),
                ratings: db.prepare('SELECT p.operator, p.external, r.* FROM ratings r JOIN players p ON p.id = r.player').all(),
                matches: db.prepare('SELECT * FROM matches').all().map((m) => ({ ...m, played_at: time(m.played_at), players: JSON.parse(m.players), result: JSON.parse(m.result) })),
            };
        },
        close: async () => db.close(),
    };
}

/**
 * Moves the players of the SQLite file `file` into the database `to`, once; the file stays beside, as `….moved`. The
 * bots come with the accounts that were made for them, except those whose persona the database has already: a second
 * crowd, from the time when a database that did not answer was replaced by the file.
 */
async function moveIn(file, to) {
    const from = await sqlite(file);
    const { players, ratings, matches } = from.everything();
    const have = new Set((await to.bots()).map((bot) => bot.profile.key));
    const twice = new Set(players.filter((p) => p.bot && have.has(p.profile.key)).map((p) => p.external));
    const come = players.filter((p) => !twice.has(p.external));
    await to.takeOver({ players: come, ratings: ratings.filter((r) => !twice.has(r.external)), matches });
    await to.markAccounts(come.filter((p) => p.bot).map((p) => p.id));
    await from.close();
    renameSync(file, file + '.moved');
    console.log('players: ' + come.length + ' moved from ' + file + ' into the database'
        + (twice.size ? '; bots of a second crowd left out, their accounts stay in Supabase: ' + twice.size : ''));
}

/**
 * The store: PostgreSQL (Supabase) when `file` (the login kept by server/settings) exists – rejects while it does not answer
 * –, else SQLite at `sqlite` (':memory:' works). `connection(password, user)` gives the pg settings (tests point it at
 * their own database).
 */
export async function playersStore({ file, sqlite: sqliteFile = ':memory:', connection = databaseSettings } = {}) {
    const login = savedLogin(file);
    let backend;
    if (login) {
        // An admin may enter the database password again: the login then has a new one, which new connections take.
        const password = () => {
            const now = savedLogin(file);
            return now?.user === login.user ? now.password : login.password;
        };
        backend = await postgres({ ...connection(login.password, login.user), password });
        try {
            if (existsSync(sqliteFile)) await moveIn(sqliteFile, backend);
        } catch (error) {
            await backend.close().catch(() => undefined);
            throw error;
        }
    } else backend = await sqlite(sqliteFile);
    return {
        ...backend,
        /** Adds a player; a name someone else has already (a unique key) is kept without its key. */
        async insert(player) {
            try {
                await backend.insert(player);
            } catch (error) {
                if (!clash(error) || !player.nameKey) throw error;
                await backend.insert({ ...player, nameKey: null });
            }
        },
        async list(options) {
            const { total, rows, ratings } = await backend.list(options);
            return { total, rows: rows.map((row) => ({ ...row, ratings: ratingsFor(row.id, ratings) })) };
        },
    };
}
