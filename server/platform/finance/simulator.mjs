import { DatabaseSync } from 'node:sqlite';
import { listen, matches, requireThat, secret } from '../http.mjs';

const db = new DatabaseSync(process.env.SIM_DB);
db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, balance INTEGER NOT NULL CHECK(balance>=0), version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts(id TEXT PRIMARY KEY, account TEXT, delta INTEGER, response TEXT);`);
const key = secret('WALLET_KEY');
listen(Number(process.env.WALLET_PORT), (route, auth, { account, reference, delta }) => {
    requireThat(matches(auth, 'Bearer ' + key), 401);
    requireThat(typeof account === 'string' && account.startsWith('external:'));
    db.exec('BEGIN IMMEDIATE');
    try {
        db.prepare('INSERT OR IGNORE INTO accounts VALUES (?,1000,0)').run(account);
        const read = () => db.prepare('SELECT balance,version FROM accounts WHERE id=?').get(account);
        if (route === 'POST /balance') return { ok: true, ...read() };
        requireThat(route === 'POST /move' && typeof reference === 'string' && Number.isSafeInteger(delta));
        const old = db.prepare('SELECT * FROM receipts WHERE id=?').get(reference);
        if (old) {
            requireThat(old.account === account && old.delta === delta, 409);
            return JSON.parse(old.response);
        }
        const ok =
            db.prepare('UPDATE accounts SET balance=balance+?,version=version+1 WHERE id=? AND balance+?>=0').run(delta, account, delta)
                .changes === 1;
        const response = { reference, ok, ...read() };
        db.prepare('INSERT INTO receipts VALUES (?,?,?,?)').run(reference, account, delta, JSON.stringify(response));
        return response;
    } catch (e) {
        db.exec('ROLLBACK');
        throw e;
    } finally {
        if (db.isTransaction) db.exec('COMMIT');
    }
});
