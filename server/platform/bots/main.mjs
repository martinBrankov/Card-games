import { DatabaseSync } from 'node:sqlite';
import { randomInt } from 'node:crypto';
import { chooseMove, acceptsDraw } from '../../../app/src/game/chess/bot.ts';
import { chooseCall, chooseCard } from '../../../app/src/game/belot/bot.ts';
import { listen, matches, secret, requireThat } from '../http.mjs';

const admin = secret('BOT_ADMIN'),
    service = secret('BOT_KEY');
const operators = JSON.parse(process.env.OPERATORS);
const games = ['chess', 'belot', 'associations'];
const names = ['Алекс', 'Крис', 'Сами', 'Дани', 'Мики', 'Саши', 'Ники', 'Вики'];
const db = new DatabaseSync(process.env.BOT_DB);
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS settings(
 operator TEXT, game TEXT, enabled INTEGER, delay INTEGER, version INTEGER,
 PRIMARY KEY(operator,game))`);
const read = db.prepare('SELECT * FROM settings WHERE operator=? AND game=?');
const create = db.prepare('INSERT OR IGNORE INTO settings VALUES (?,?,0,5,1)');
for (const op of operators) for (const game of games) create.run(op, game);
const update = db.prepare('UPDATE settings SET enabled=?, delay=?, version=version+1 WHERE operator=? AND game=? AND version=?');

function decide(game, view) {
    if (game === 'chess') {
        const { position, offer, color } = view;
        if (offer && offer !== color && acceptsDraw(position, color)) return { action: 'draw' };
        if (position.turn !== color) return {};
        const move = chooseMove(position, 2);
        return move ? { action: 'move', from: move.from, to: move.to } : {};
    }
    requireThat(game === 'belot' && view.turn === 'south');
    const state = { ...view, seat: 'south' };
    if (view.phase === 'bidding') return { action: 'bid', call: chooseCall({ ...state, legal: view.bids }) };
    requireThat(view.phase === 'playing' && view.playable.length);
    return { action: 'play', card: chooseCard({ ...state, legal: view.playable }) };
}

listen(Number(process.env.BOT_PORT), (route, auth, body) => {
    const { operator, game, enabled, delay, version } = body;
    if (route === 'POST /settings') {
        requireThat(matches(auth, 'Bearer ' + admin), 401);
        requireThat(typeof operator === 'string' && /^[\w-]{1,48}$/.test(operator));
        for (const id of games) create.run(operator, id);
        if (game !== undefined) {
            requireThat(
                games.includes(game) &&
                    typeof enabled === 'boolean' &&
                    Number.isInteger(delay) &&
                    delay >= 1 &&
                    delay <= 60 &&
                    Number.isInteger(version),
            );
            requireThat(update.run(Number(enabled), delay, operator, game, version).changes === 1, 409);
        }
        return { settings: games.map((g) => read.get(operator, g)) };
    }
    requireThat(matches(auth, 'Bearer ' + service), 401);
    requireThat(games.includes(game));
    if (route === 'POST /admit') {
        const { members } = body;
        requireThat(Array.isArray(members) && members.length > 0 && members.every((op) => typeof op === 'string'));
        const settings = members.map((op) => read.get(op, game));
        if (settings.some((r) => !r?.enabled)) return { enabled: false };
        const start = randomInt(names.length);
        return {
            enabled: true,
            delay: Math.max(...settings.map((r) => r.delay)),
            names: [0, 1, 2].map((i) => names[(start + i) % names.length]),
        };
    }
    requireThat(route === 'POST /move', 404);
    return decide(game, body.view);
});
