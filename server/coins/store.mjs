// The coins of the players: a row for each (`platform.coins`: the balance, until when there are no ads, the skins) and
// every change of it (`platform.coin_moves`), which is never rewritten. Both are written together or not at all, and a
// change with a `key` that was seen already is not made again: a page that lost the answer may ask twice.
//
// In the Supabase database; in SQLite only for the demo and the checks. Coins are somebody's: a server without its
// database has none, rather than a second balance in a file.
import { databaseSettings, openDatabase, savedLogin } from '../platform/platform-database.mjs';

const SQLITE_SCHEMA = `PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS coins (player TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0), state TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS coin_moves (id INTEGER PRIMARY KEY, player TEXT NOT NULL, at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    amount INTEGER NOT NULL, reason TEXT NOT NULL, key TEXT NOT NULL, balance INTEGER NOT NULL, UNIQUE (player, key));`;

const parse = (value) => (typeof value === 'string' ? JSON.parse(value) : value);
const shape = (row) => ({ balance: row?.balance ?? 0, state: parse(row?.state ?? '{}') });

/**
 * `change(now)` gets `{ balance, state }` and gives what it becomes, with `move: { amount, reason, key }` if coins moved;
 * null = nothing changes. It may throw: then nothing is written.
 */
async function postgres(settings) {
    const pool = await openDatabase(settings, 'coins database');
    return {
        async read(player) {
            return shape((await pool.query('select balance, state from platform.coins where player = $1', [player])).rows[0]);
        },
        async update(player, key, change) {
            const client = await pool.connect();
            try {
                await client.query('begin');
                await client.query('insert into platform.coins (player) values ($1) on conflict do nothing', [player]);
                const now = shape((await client.query('select balance, state from platform.coins where player = $1 for update', [player])).rows[0]);
                const seen = key && (await client.query('select 1 from platform.coin_moves where player = $1 and key = $2', [player, key])).rows.length;
                const next = seen ? null : change(now);
                if (next) {
                    await client.query('update platform.coins set balance = $2, state = $3, updated_at = now() where player = $1', [player, next.balance, JSON.stringify(next.state)]);
                    if (next.move) await client.query('insert into platform.coin_moves (player, amount, reason, key, balance) values ($1, $2, $3, $4, $5)', [player, next.move.amount, next.move.reason, key, next.balance]);
                }
                await client.query('commit');
                return next ?? now;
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
    const get = (player) => shape(db.prepare('SELECT balance, state FROM coins WHERE player = ?').get(player));
    return {
        read: async (player) => get(player),
        async update(player, key, change) {
            db.exec('BEGIN IMMEDIATE');
            try {
                const now = get(player);
                const next = key && db.prepare('SELECT 1 FROM coin_moves WHERE player = ? AND key = ?').get(player, key) ? null : change(now);
                if (next) {
                    db.prepare('INSERT INTO coins (player, balance, state) VALUES (?, ?, ?) ON CONFLICT (player) DO UPDATE SET balance = excluded.balance, state = excluded.state')
                        .run(player, next.balance, JSON.stringify(next.state));
                    if (next.move) db.prepare('INSERT INTO coin_moves (player, amount, reason, key, balance) VALUES (?, ?, ?, ?, ?)').run(player, next.move.amount, next.move.reason, key, next.balance);
                }
                db.exec('COMMIT');
                return next ?? now;
            } catch (error) {
                db.exec('ROLLBACK');
                throw error;
            }
        },
        close: async () => db.close(),
    };
}

/** PostgreSQL with the login in `file` (kept by server/settings), or SQLite at `sqlite`; null while there is neither. */
export async function coinsStore({ file, sqlite: sqliteFile, connection = databaseSettings } = {}) {
    const login = savedLogin(file);
    if (login) {
        const password = () => {
            const now = savedLogin(file);
            return now?.user === login.user ? now.password : login.password;
        };
        return postgres({ ...connection(login.password, login.user), password });
    }
    return sqliteFile ? sqlite(sqliteFile) : null;
}
