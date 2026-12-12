import { DatabaseSync } from 'node:sqlite';
import { address, post, secret } from './http.mjs';

// Each game server owns its spool. Acknowledging a client must not erase a result
// before the casino service durably accepts it.
export function settlementOutbox(file) {
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA journal_mode=WAL;
        PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS deliveries(
            id TEXT PRIMARY KEY, payload TEXT NOT NULL, attempts INTEGER DEFAULT 0,
            due INTEGER DEFAULT 0, conflict INTEGER DEFAULT 0
        )`);
    const url = address(process.env.CASINO_PORT) + '/close';
    const key = secret('GAME_KEY');
    const inFlight = new Set();
    async function deliver(id, payload, attempts) {
        if (inFlight.has(id)) return;
        inFlight.add(id);
        try {
            await post(url, key, JSON.parse(payload));
            db.prepare('DELETE FROM deliveries WHERE id=?').run(id);
        } catch (e) {
            const conflict = e.status === 409 ? 1 : 0;
            db.prepare('UPDATE deliveries SET attempts=attempts+1,due=?,conflict=? WHERE id=?').run(
                Date.now() + Math.min(30000, 500 * 2 ** attempts),
                conflict,
                id
            );
            if (conflict) console.error('Settlement requires review', id);
        } finally {
            inFlight.delete(id);
        }
    }
    const drain = () => {
        for (const row of db.prepare('SELECT * FROM deliveries WHERE conflict=0 AND due<=? ORDER BY due LIMIT 20').all(Date.now())) {
            void deliver(row.id, row.payload, row.attempts);
        }
    };
    const timer = setInterval(drain, 1000);
    timer.unref();
    drain();
    const publish = (id, command) => {
        const payload = JSON.stringify(command);
        db.prepare('INSERT INTO deliveries(id,payload) VALUES(?,?) ON CONFLICT DO NOTHING').run(id, payload);
        const saved = db.prepare('SELECT * FROM deliveries WHERE id=?').get(id);
        if (saved.payload !== payload) throw Error('Conflicting local result');
        return deliver(id, payload, saved.attempts);
    };
    publish.close = () => {
        clearInterval(timer);
        db.close();
    };
    return publish;
}
