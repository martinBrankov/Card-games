import { DatabaseSync } from 'node:sqlite';
import { randomInt } from 'node:crypto';
import { chooseMove, acceptsDraw } from '../../../app/src/game/chess/bot.ts';
import { chooseCall, chooseCard } from '../../../app/src/game/belot/bot.ts';
import { TABLE_GAMES, engineRegistry } from '../games.mjs';
import { listen, matches, secret, requireThat } from '../http.mjs';
import { savedLogin, wrongPassword } from '../platform-database.mjs';
import { playersStore } from '../players-store.mjs';
import { Roster } from './roster.mjs';
import { createAccount } from './accounts.mjs';
import { belotTurn, chessTurn } from './decide.mjs';

// The bots' service: the operators' bot settings (the backoffice's „Ботове“), the moves of the plain bots („Бот Алекс“,
// seated only when the player agreed), and the personas – bots that pass for players (roster.mjs): who is online, who
// sits where, their moves and thinking times, and everyone's ratings (players-store.mjs).

const admin = secret('BOT_ADMIN'),
    service = secret('BOT_KEY');
const operators = JSON.parse(process.env.OPERATORS);
const games = Object.keys(engineRegistry).filter((id) => engineRegistry[id].bots);
/** Games where personas sit down with people. */
const SEATED = games.filter((id) => engineRegistry[id].personas);
/** Those where they choose their own moves; elsewhere the game's own bot plays for them. */
const RATED = ['chess', 'belot'];
const names = ['Алекс', 'Крис', 'Сами', 'Дани', 'Мики', 'Саши', 'Ники', 'Вики'];
const db = new DatabaseSync(process.env.BOT_DB);
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS settings(
 operator TEXT, game TEXT, enabled INTEGER, delay INTEGER, version INTEGER,
 PRIMARY KEY(operator,game))`);
// Bots that pass for players (on by default: Martin's choice for the site).
if (!db.prepare('PRAGMA table_info(settings)').all().some((c) => c.name === 'persona'))
    db.exec('ALTER TABLE settings ADD COLUMN persona INTEGER NOT NULL DEFAULT 1');
/** People look for each other this long before anybody is asked about bots (Martin, 31.12.2026: a minute). */
const WAIT_S = 60;
const read = db.prepare('SELECT * FROM settings WHERE operator=? AND game=?');
const insert = db.prepare('INSERT OR IGNORE INTO settings(operator, game, enabled, delay, version) VALUES (?,?,?,?,1)');
/** Bots at the common tables are on from the start (Martin, 24.12.2026: every game for more than one player has them); the first three games wait for the operator. */
const create = (operator, game) => (TABLE_GAMES.includes(game) ? insert.run(operator, game, 1, WAIT_S) : insert.run(operator, game, 0, WAIT_S));
for (const op of operators) for (const game of games) create(op, game);
const update = db.prepare('UPDATE settings SET enabled=?, delay=?, persona=?, version=version+1 WHERE operator=? AND game=? AND version=?');

// The personas: PERSONAS of them (0: none), at least PERSONA_FLOOR online at any moment; their accounts in Supabase
// where PERSONA_ACCOUNTS=supabase; players and ratings in the Supabase database (SITE_DATABASE keeps its login) or
// PLAYERS_DB (SQLite).
/** Who is online and everyone's ratings; null while the database does not answer: no bot-players and unrated games till then. */
let roster = null;
let store;

let refused = null; // the login the database refused

async function open() {
    store = await playersStore({ file: process.env.SITE_DATABASE, sqlite: process.env.PLAYERS_DB || ':memory:' });
    const crowd = new Roster({
        store,
        seed: process.env.PERSONA_SEED || 'gamuko',
        count: Number(process.env.PERSONAS ?? 0),
        floor: Number(process.env.PERSONA_FLOOR ?? 40),
        live: (process.env.LIVE_GAMES || 'chess,belot').split(',').filter((g) => SEATED.includes(g)),
        operator: process.env.SITE_OPERATOR || 'gamuko',
        accounts: process.env.PERSONA_ACCOUNTS === 'supabase' ? createAccount : null,
    });
    await crowd.start();
    crowd.tick();
    setInterval(() => crowd.tick(), 5000).unref();
    roster = crowd;
}

/** One attempt; true once the players are open. A refused password is not tried again until it changes. */
async function tryToOpen() {
    const login = JSON.stringify(savedLogin(process.env.SITE_DATABASE));
    if (login === refused) return false;
    try {
        await open();
        return true;
    } catch (error) {
        if (wrongPassword(error)) refused = login;
        console.error('players database', error.code || error.message, '– trying again');
        await store?.close().catch(() => undefined);
        store = undefined;
        return false;
    }
}

const RETRY_MS = Number(process.env.DATABASE_RETRY_MS || 30_000);
const keepTrying = () => setTimeout(async () => (await tryToOpen()) || keepTrying(), RETRY_MS);
// The first attempt ends before the service answers, so that it normally starts whole.
if (!(await tryToOpen())) keepTrying();

// The operators' settings are in a file of this server: a copy of them goes to the database with the players, and comes
// back on a server that starts from nothing (nobody has changed anything there: version 1 everywhere).
const all = db.prepare('SELECT operator, game, enabled, delay, persona, version FROM settings ORDER BY operator, game');
const restore = db.prepare('INSERT OR REPLACE INTO settings(operator, game, enabled, delay, persona, version) VALUES (?,?,?,?,?,?)');
let copied = null;
async function copySettings() {
    if (!store) return;
    if (copied === null && all.all().every((r) => r.version === 1)) {
        for (const r of (await store.lastCopy('bots')) ?? []) restore.run(r.operator, r.game, r.enabled, r.delay, r.persona, r.version);
    }
    // once: the waits that were the first values before (5 and 10 s) become a minute; what an operator sets later stays
    if (db.prepare('PRAGMA user_version').get().user_version < 1) {
        db.prepare('UPDATE settings SET delay=?, version=version+1 WHERE delay IN (5, 10)').run(WAIT_S);
        db.exec('PRAGMA user_version = 1');
    }
    const rows = all.all();
    const text = new Date().toISOString().slice(0, 10) + JSON.stringify(rows);
    if (text !== copied && rows.length) await store.copy('bots', rows);
    copied = text;
}
const copyNow = () => copySettings().catch((error) => console.error('copy of the bot settings', error.code || error.message));
await copyNow();
setInterval(copyNow, 60_000).unref();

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

const text = (value, max = 64) => typeof value === 'string' && value.length <= max;
/** A player of a rated game: `{ operator, player }` (operator '' = a persona). */
const validPlayer = (p) => p && text(p.operator, 48) && text(p.player, 128) && p.player.length > 0 && (p.name === undefined || text(p.name, 24));

listen(Number(process.env.BOT_PORT), async (route, auth, body) => {
    const { operator, game, enabled, delay, version } = body;
    if (route === 'POST /settings') {
        requireThat(matches(auth, 'Bearer ' + admin), 401);
        requireThat(typeof operator === 'string' && /^[\w-]{1,48}$/.test(operator));
        for (const id of games) create(operator, id);
        if (game !== undefined) {
            requireThat(
                games.includes(game) &&
                    typeof enabled === 'boolean' &&
                    Number.isInteger(delay) &&
                    delay >= 1 &&
                    delay <= 60 &&
                    Number.isInteger(version) &&
                    (body.persona === undefined || typeof body.persona === 'boolean'),
            );
            const persona = body.persona ?? !!read.get(operator, game)?.persona;
            requireThat(update.run(Number(enabled), delay, Number(persona), operator, game, version).changes === 1, 409);
            void copyNow();
        }
        return { settings: games.map((g) => read.get(operator, g)), personas: SEATED };
    }
    // Everyone who played, for the main admins: people and personas (the mark „бот“ is seen only here).
    if (route === 'POST /roster') {
        requireThat(matches(auth, 'Bearer ' + admin), 401);
        const { filter = 'all', query = '', page = 0 } = body;
        requireThat(['all', 'bots', 'people', 'online'].includes(filter) && text(query, 40) && Number.isInteger(page) && page >= 0 && page < 10000);
        requireThat(roster, 503);
        return roster.list({ filter, query, page });
    }
    // For the site's friends (social.mjs): a persona by its id, and which of these are online.
    if (route === 'POST /persona' || route === 'POST /presence') {
        requireThat(matches(auth, 'Bearer ' + admin), 401);
        requireThat(roster, 503);
        if (route === 'POST /presence') {
            requireThat(Array.isArray(body.ids) && body.ids.length <= 1000);
            return { online: body.ids.filter((id) => roster.bots.get(id)?.online) };
        }
        const bot = roster.bots.get(body.id);
        requireThat(bot, 404);
        return { id: bot.id, name: bot.name };
    }
    requireThat(matches(auth, 'Bearer ' + service), 401);
    // No roster: no persona sits anywhere, so there is nothing to release and nobody to seat (503 below).
    requireThat(roster || ['POST /admit', 'POST /move'].includes(route), 503);
    if (route === 'POST /release' || route === 'POST /touch' || route === 'POST /rematch') {
        requireThat(text(body.id, 64));
        if (route === 'POST /release') roster.release(body.id);
        if (route === 'POST /touch') roster.touch(body.id, SEATED.includes(game) ? game : undefined);
        return route === 'POST /rematch' ? { accept: roster.rematch(body.id) } : {};
    }
    requireThat(games.includes(game));
    if (route === 'POST /admit') {
        const { members } = body;
        requireThat(Array.isArray(members) && members.length > 0 && members.every((op) => typeof op === 'string'));
        const settings = members.map((op) => (create(op, game), read.get(op, game)));
        if (settings.some((r) => !r?.enabled)) return { enabled: false };
        const start = randomInt(names.length);
        return {
            enabled: true,
            delay: Math.max(...settings.map((r) => r.delay)),
            persona: roster !== null && SEATED.includes(game) && settings.every((r) => r.persona),
            names: [0, 1, 2].map((i) => names[(start + i) % names.length]),
        };
    }
    if (route === 'POST /seat') {
        requireThat(SEATED.includes(game) && Number.isInteger(body.count) && body.count >= 1 && body.count <= 3);
        const rating = Number.isFinite(body.rating) ? body.rating : undefined;
        const avoid = Array.isArray(body.avoid) ? body.avoid.filter((id) => text(id, 64)) : [];
        return { personas: roster.seat(game, body.count, rating, avoid) };
    }
    if (route === 'POST /player') {
        requireThat(validPlayer(body));
        const { id, rating, record } = await roster.player({ operator: body.operator, external: body.player, name: body.name, game });
        return { id, rating, record };
    }
    // A game with a result (roster.outcome), and somebody who left one or lost the connection: the new records.
    if (route === 'POST /outcome') {
        const { won, lost, drew, against, rated } = body;
        const lists = [won, lost, drew, against];
        requireThat(typeof rated === 'boolean' && lists.every((list) => Array.isArray(list) && list.length <= 8 && list.every(validPlayer)));
        return { records: await roster.outcome(game, { won, lost, drew, against, rated }) };
    }
    if (route === 'POST /quit') {
        requireThat(validPlayer(body.who) && ['leave', 'drop'].includes(body.how));
        return { record: await roster.quit(game, body.who, body.how) };
    }
    requireThat(route === 'POST /move', 404);
    // A persona: its own choice and thinking time; the plain bots answer at once (the seat waits a fixed while).
    if (body.persona !== undefined) {
        requireThat(text(body.persona, 64));
        const persona = roster?.persona(body.persona);
        requireThat(persona && RATED.includes(game), 404);
        roster.touch(body.persona, game);
        return game === 'chess' ? chessTurn(body.view, persona) : belotTurn(body.view, persona);
    }
    return decide(game, body.view);
});
