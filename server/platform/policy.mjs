import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { listen, matches, requireThat, secret } from './http.mjs';

const admin = secret('ADMIN_KEY'), service = secret('SERVICE_KEY');
const operators = JSON.parse(process.env.OPERATORS);
const enabled = new Set(process.env.GAMES.split(','));
const catalog = JSON.parse(readFileSync(new URL('../../lobby/data/lobby.json', import.meta.url)));
const games = catalog.categories.flatMap(c => c.games.map(g => ({
    id: g.id, category: c.id, label: c.name, hidden: !!(c.hidden || g.hidden), online: enabled.has(g.id)
})));
const db = new DatabaseSync(process.env.POLICY_DB);
db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS revisions (
        version INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, config TEXT NOT NULL
    )`);
const current = db.prepare('SELECT version, config FROM revisions ORDER BY version DESC LIMIT 1');
const save = db.prepare('INSERT INTO revisions(config) VALUES (?)');
if (!current.get()) save.run('[]');

function validId(id) {
    return typeof id === 'string' && /^[a-z0-9_-]{1,48}$/i.test(id);
}

export function validate(rows) {
    requireThat(Array.isArray(rows));
    const unique = new Set();
    for (const row of rows) {
        requireThat(row && operators.includes(row.operator) && games.some(g => g.id === row.game));
        requireThat(row.pool === '' || validId(row.pool));
        const key = row.operator + ':' + row.game;
        requireThat(!unique.has(key));
        unique.add(key);
    }
    return rows.map(({ operator, game, pool }) => ({ operator, game, pool }));
}

listen(Number(process.env.POLICY_PORT), (route, auth, body, res) => {
    if (route === 'GET /') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
        return res.end(readFileSync(new URL('../../backoffice/networks.html', import.meta.url)));
    }
    const { version, config } = current.get();
    const rows = JSON.parse(config);
    if (route === 'POST /resolve') {
        requireThat(matches(auth, 'Bearer ' + service), 401);
        const game = games.find(g => g.id === body.game);
        const row = rows.find(r => r.operator === body.operator && r.game === body.game);
        requireThat(game?.online && !game.hidden && row && operators.includes(body.operator), 403);
        return { version, pool: row.pool ? 'shared:' + row.pool : 'private:' + body.operator };
    }
    requireThat(matches(auth, 'Bearer ' + admin), 401);
    if (route === 'GET /v1/networks') return { version, rows, operators, games };
    if (route === 'PUT /v1/networks') {
        requireThat(body.version === version, 409);
        const next = validate(body.rows);
        return { version: save.run(JSON.stringify(next)).lastInsertRowid };
    }
    requireThat(false, 404);
});
