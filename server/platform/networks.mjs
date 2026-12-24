// Which operators have which online games, and who shares tables with whom (a SQLite file of this server, POLICY_DB):
// every save is a new revision, `[{ operator, game, pool }]` (pool '' = only the operator's own players).
import { DatabaseSync } from 'node:sqlite';

export function networkStore(file) {
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS revisions (
            version INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, config TEXT NOT NULL
        )`);
    const current = db.prepare('SELECT version, config FROM revisions ORDER BY version DESC LIMIT 1');
    const add = db.prepare('INSERT INTO revisions(config) VALUES (?)');
    if (!current.get()) add.run('[]');
    const save = (rows) => add.run(JSON.stringify({ rows, blocks: [] })).lastInsertRowid;
    /** The newest revision. After an `await` read it again: somebody may have saved meanwhile. */
    function read() {
        const { version, config } = current.get();
        const saved = JSON.parse(config);
        return { version, rows: Array.isArray(saved) ? saved : saved.rows };
    }
    return {
        read,
        save,
        // The copy in the database (keepCopies in policy.mjs).
        untouched: () => read().version === 1 && read().rows.length === 0,
        copy: () => read().rows,
        restore: save,
    };
}
