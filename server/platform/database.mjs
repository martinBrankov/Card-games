import pg from 'pg';
import { readFileSync } from 'node:fs';

export async function connect(name) {
    const pool = new pg.Pool({
        ...JSON.parse(process.env.DB_CONFIG),
        max: 12,
        connectionTimeoutMillis: 4000,
        statement_timeout: 8000,
        idle_in_transaction_session_timeout: 10000,
    });
    pool.on('error', (e) => console.error(name, e.code));
    await pool.query(readFileSync(new URL('./' + name + '/schema.sql', import.meta.url), 'utf8'));
    return pool;
}

export async function transaction(db, work) {
    const client = await db.connect();
    try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function first(db, sql, args = []) {
    return (await db.query(sql, args)).rows[0];
}

export async function lock(client, resource) {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [resource]);
}
