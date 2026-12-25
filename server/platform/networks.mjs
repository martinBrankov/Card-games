// Which operators have which online games, and who shares tables with whom (a SQLite file of this server, POLICY_DB):
// every save is a new revision, `[{ operator, game, pool }]` (pool '' = only the operator's own players).
import { DatabaseSync } from 'node:sqlite';

/**
 * `offer(operator, games)`: gives an operator the games it was never offered yet (the site gets every new online game by
 * itself); one it switched off later stays off.
 */
export function networkStore(file) {
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS revisions (
            version INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, config TEXT NOT NULL
        )`);
    const current = db.prepare('SELECT version, config FROM revisions ORDER BY version DESC LIMIT 1');
    const add = db.prepare('INSERT INTO revisions(config) VALUES (?)');
    if (!current.get()) add.run('[]');
    const save = (rows, offered = saved().offered ?? {}) => add.run(JSON.stringify({ rows, blocks: [], offered })).lastInsertRowid;
    const saved = () => JSON.parse(current.get().config);
    /** The newest revision. After an `await` read it again: somebody may have saved meanwhile. */
    function read() {
        const { version, config } = current.get();
        const saved = JSON.parse(config);
        return { version, rows: Array.isArray(saved) ? saved : saved.rows };
    }
    return {
        read,
        save: (rows) => save(rows),
        offer(operator, games) {
            const { rows } = read();
            const offered = saved().offered ?? {};
            const known = offered[operator] ?? [];
            const fresh = games.filter((game) => !known.includes(game));
            if (!fresh.length) return;
            const missing = fresh.filter((game) => !rows.some((r) => r.operator === operator && r.game === game));
            save([...rows, ...missing.map((game) => ({ operator, game, pool: '' }))], { ...offered, [operator]: [...known, ...fresh] });
        },
        // The copy in the database (keepCopies in policy.mjs).
        untouched: () => read().version === 1 && read().rows.length === 0,
        copy: () => ({ rows: read().rows, offered: saved().offered ?? {} }),
        restore: (value) => (Array.isArray(value) ? save(value) : save(value.rows, value.offered)),
    };
}
