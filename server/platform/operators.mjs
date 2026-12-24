// The registry of the operators made in the backoffice (a SQLite file of this server, OPERATOR_DB): name, code, the hash
// of the API key and whether the operator is stopped. A key is shown once, when it is made; a new one replaces it.
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const hash = (key) => createHash('sha256').update(key).digest('hex');
const newKey = () => randomBytes(32).toString('hex');

/** `initial`: operators fixed in the environment (the demo's), which have their keys elsewhere. */
export function operatorRegistry(file, initial = []) {
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA busy_timeout=3000;
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS operators (
            id TEXT PRIMARY KEY COLLATE NOCASE, name TEXT NOT NULL, normalized TEXT UNIQUE, digest TEXT UNIQUE NOT NULL,
            stopped INTEGER NOT NULL DEFAULT 0
        )`);
    if (!db.prepare('PRAGMA table_info(operators)').all().some((c) => c.name === 'stopped'))
        db.exec('ALTER TABLE operators ADD COLUMN stopped INTEGER NOT NULL DEFAULT 0');
    const all = db.prepare('SELECT id, name, normalized, digest, stopped FROM operators ORDER BY rowid');
    const insert = db.prepare('INSERT OR IGNORE INTO operators(id, name, normalized, digest, stopped) VALUES (?, ?, ?, ?, ?)');
    const owner = db.prepare('SELECT id FROM operators WHERE digest = ? AND stopped = 0');
    const paused = db.prepare('SELECT 1 FROM operators WHERE id = ? AND stopped = 1');
    const setKey = db.prepare('UPDATE operators SET digest = ? WHERE id = ?');
    const setStopped = db.prepare('UPDATE operators SET stopped = ? WHERE id = ?');
    return {
        /** The ids of all of them, the stopped ones too. */
        ids: () => [...initial, ...all.all().map((r) => r.id)],
        /** id → name of those in the registry. */
        names: () => new Map(all.all().map((r) => [r.id, r.name])),
        stopped: (id) => paused.get(id) !== undefined,
        /** The operator whose API key this is; undefined for a wrong or replaced key and for a stopped operator. */
        identify: (key) => owner.get(hash(key))?.id,
        /** A new operator: its API key, or null if the name or the code is taken. */
        add(id, name) {
            const key = newKey();
            return insert.run(id, name, name.toLowerCase(), hash(key), 0).changes === 1 ? key : null;
        },
        /** Another API key instead of the old one, which stops working at once; null for an unknown operator. */
        renewKey(id) {
            const key = newKey();
            return setKey.run(hash(key), id).changes === 1 ? key : null;
        },
        /** Stops an operator (no tickets, its open games end) or lets it go on; false for an unknown one. */
        stop: (id, stopped) => setStopped.run(Number(stopped), id).changes === 1,
        // The copy in the database (keepCopies in policy.mjs).
        untouched: () => all.all().length === 0,
        copy: () => all.all(),
        restore(rows) {
            for (const r of rows) insert.run(r.id, r.name, r.normalized, r.digest, r.stopped);
        },
    };
}
