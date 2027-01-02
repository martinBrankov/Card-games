// The players' service: who plays, their ratings and records (players.mjs), in the Supabase database or a SQLite file
// (store.mjs). The game servers bring the results, the bots' service (bots/) keeps its crowd here; it works also while
// there are no bots.
//
//   PLAYERS_PORT    its port
//   PLAYERS_KEY     the key of the game servers: /player, /outcome, /quit
//   PLAYERS_ADMIN   the key of the bots' service: also the crowd, the list, the copy of the bot settings
//   SITE_DATABASE   the file with the login of the database; without one the players are in PLAYERS_DB (SQLite)
import { listen, matches, requireThat, secret } from '../platform/http.mjs';
import { savedLogin, wrongPassword } from '../platform/platform-database.mjs';
import { Players } from './players.mjs';
import { playersStore } from './store.mjs';

const games = secret('PLAYERS_KEY'),
    admin = secret('PLAYERS_ADMIN');
const RETRY_MS = Number(process.env.DATABASE_RETRY_MS || 30_000);

/** Null while the database does not answer: unrated games and no bot-players till then. */
let players = null;
let store;
let refused = null; // the login the database refused

/** One attempt; true once the players are open. A refused password is not tried again until it changes. */
async function open() {
    const login = JSON.stringify(savedLogin(process.env.SITE_DATABASE));
    if (login === refused) return false;
    try {
        store = await playersStore({ file: process.env.SITE_DATABASE, sqlite: process.env.PLAYERS_DB || ':memory:' });
        players = new Players({ store, operator: process.env.SITE_OPERATOR || 'gamuko' });
        return true;
    } catch (error) {
        if (wrongPassword(error)) refused = login;
        console.error('players database', error.code || error.message, '– trying again');
        return false;
    }
}
const keepTrying = () => setTimeout(async () => (await open()) || keepTrying(), RETRY_MS);
// The first attempt ends before the service answers, so that it normally starts whole.
if (!(await open())) keepTrying();

const text = (value, max = 64) => typeof value === 'string' && value.length <= max;
const gameId = (value) => text(value, 40) && /^[\w-]+$/.test(value);
/** A player of a rated game: `{ operator, player }` (operator '' = a bot). */
const validPlayer = (p) => p && text(p.operator, 48) && text(p.player, 128) && p.player.length > 0 && (p.name === undefined || text(p.name, 24));
const validIds = (ids) => Array.isArray(ids) && ids.length <= 1000 && ids.every((id) => text(id));

/** What a game server may ask. */
const GAME = {
    'POST /player': async ({ operator, player, name, game }) => {
        requireThat(validPlayer({ operator, player, name }) && gameId(game));
        const { id, rating, record } = await players.player({ operator, external: player, name, game });
        return { id, rating, record };
    },
    'POST /outcome': async ({ game, won, lost, drew, against, rated }) => {
        requireThat(gameId(game) && typeof rated === 'boolean' && [won, lost, drew, against].every((list) => Array.isArray(list) && list.length <= 8 && list.every(validPlayer)));
        return { records: await players.outcome(game, { won, lost, drew, against, rated }) };
    },
    'POST /quit': async ({ game, who, how }) => {
        requireThat(gameId(game) && validPlayer(who) && ['leave', 'drop'].includes(how));
        return { record: await players.quit(game, who, how) };
    },
};
/** What only the bots' service may. */
const ADMIN = {
    'POST /bots': async () => ({ bots: await players.bots() }),
    'POST /bots/name': async ({ name }) => {
        requireThat(text(name, 24));
        return { free: await players.nameFree(name) };
    },
    'POST /bots/add': async ({ bot }) => {
        requireThat(bot && text(bot.id) && text(bot.name, 24) && bot.profile && bot.ratings);
        await players.addBot(bot);
        return {};
    },
    // The operators' bot settings are in a file of the bots' service; their copy goes to the database with the players.
    'POST /bots/settings': async ({ rows }) => {
        requireThat(rows === undefined || Array.isArray(rows));
        if (rows) await store.copy('bots', rows);
        return rows ? {} : { rows: (await store.lastCopy('bots')) ?? [] };
    },
    'POST /list': async ({ bot = null, query = '', ids = null, offset = 0, limit = 50 }) => {
        requireThat((bot === null || typeof bot === 'boolean') && text(query) && (ids === null || validIds(ids)) && Number.isInteger(offset) && offset >= 0 && Number.isInteger(limit) && limit >= 0 && limit <= 1000);
        return { ...(await players.list({ bot, query, ids, offset, limit })), kind: store.kind };
    },
    'POST /online': async () => ({ people: players.online() }),
};

/** The copy of the settings of many operators is long. */
const BODY = 1024 * 1024;
listen(Number(process.env.PLAYERS_PORT), async (route, auth, body) => {
    const own = matches(auth, 'Bearer ' + admin);
    requireThat(own || matches(auth, 'Bearer ' + games), 401);
    const answer = (Object.hasOwn(GAME, route) && GAME[route]) || (own && Object.hasOwn(ADMIN, route) && ADMIN[route]);
    requireThat(answer, 404);
    requireThat(players, 503);
    return answer(body);
}, { limit: BODY });
