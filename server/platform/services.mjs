// The services of the platform: what each of them runs, on which port and with which keys. Every one is a process of its
// own; on the real server also a unit of its own (card-service@<name>, server/deploy), which starts anew only when a
// file it runs from changed (parts.mjs). The games are apart: games.mjs, instance.mjs.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withBots } from './games.mjs';
import { writeWhole } from './files.mjs';

/** What each service runs (from server/platform), and the files it reads at the start besides those it imports. */
const CATALOG = ['app/src/game/*/game.json'];
const DATABASE = ['server/platform/package-lock.json', 'server/platform/supabase-ca.crt', 'shared/supabase.json'];
export const PARTS = {
    settings: { file: '../settings/main.mjs', port: 16, reads: [...CATALOG, ...DATABASE, 'shared/flags.json', 'lobby/data/lobby.json'] },
    auth: { file: '../auth/main.mjs', port: 1, reads: [] },
    players: { file: '../players/main.mjs', port: 15, reads: DATABASE },
    bots: { file: '.build/bots.mjs', port: 12, reads: ['shared/supabase.json'] },
    friends: { file: '../friends/main.mjs', port: 17, reads: CATALOG },
    dispatcher: { file: '../dispatcher/main.mjs', port: 18, reads: [] },
    coins: { file: '../coins/main.mjs', port: 19, reads: DATABASE },
    // the last one: the others are there when somebody knocks
    gateway: { file: '../gateway/main.mjs', port: 0, reads: ['shared/supabase.json'] },
};

const key = () => randomBytes(32).toString('hex');
/** The keys with which the services know each other, and `local`, the key of the instances on this machine. */
const KEYS = ['local', 'service', 'preview', 'bots', 'botsAdmin', 'players', 'playersAdmin'];
/** The keys in `file`, all of them: the missing ones are made. They stay, so a service may start anew alone. */
export function keep(file, names = ['admin', ...KEYS]) {
    const keys = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    const missing = names.filter((name) => !keys[name]);
    if (missing.length) writeWhole(file, JSON.stringify(Object.assign(keys, Object.fromEntries(missing.map((name) => [name, key()]))), null, 2));
    return keys;
}
/** Keys for one run (the demo). */
export const passing = () => Object.fromEntries(KEYS.map((name) => [name, key()]));

/**
 * The environment of every service: its own port and the addresses and keys of those it asks, nothing more.
 * `games`: the games of the platform, `state`: the folder of the files, `prefix`: of their names, `operators`: id → key
 * of those fixed here (the demo's).
 */
export function environments({ base, games, keys, state, prefix = '', operators = {} }) {
    const file = (name) => join(state, prefix + name);
    const at = (name) => ({ [(name === 'bots' ? 'bot' : name).toUpperCase() + '_PORT']: String(base + PARTS[name].port) });
    const common = { SERVICE_KEY: keys.service, GAMES: games.join(',') };
    const preview = { PREVIEW_KEY: keys.preview };
    const bots = withBots(games) ? { ...at('bots'), BOT_ADMIN: keys.botsAdmin } : {};
    const out = {
        settings: {
            ...common, ...at('settings'), ADMIN_KEY: keys.admin, OPERATORS: JSON.stringify(Object.keys(operators)),
            OPERATOR_DB: join(state, 'operators.sqlite'), NETWORK_DB: file('networks.sqlite'),
        },
        auth: { ...common, ...preview, ...at('auth'), ...at('settings'), OPERATOR_KEYS: JSON.stringify(operators) },
        players: { ...at('players'), PLAYERS_KEY: keys.players, PLAYERS_ADMIN: keys.playersAdmin, PLAYERS_DB: file('players.sqlite') },
        bots: {
            ...bots, BOT_KEY: keys.bots, ...at('players'), PLAYERS_ADMIN: keys.playersAdmin,
            OPERATORS: JSON.stringify(Object.keys(operators)), BOT_DB: file('bots.sqlite'), LIVE_GAMES: games.join(','),
        },
        // the name is from the time when the friends were kept beside the networks
        friends: { SERVICE_KEY: keys.service, ...at('friends'), ...at('settings'), ...bots, FRIENDS_DB: file('networks.sqlite.social.sqlite') },
        coins: { SERVICE_KEY: keys.service, ...at('coins'), ...at('settings') },
        dispatcher: {
            SERVICE_KEY: keys.service, ...at('dispatcher'), ...at('auth'), ...at('settings'), ...at('bots'), ...at('players'),
            BOT_KEY: keys.bots, PLAYERS_KEY: keys.players, LOCAL_KEY: keys.local,
            FLEET_DB: file('fleet.sqlite'), HETZNER_FILE: join(state, 'hetzner.json'),
        },
        gateway: { ...common, ...preview, ...at('gateway'), ...at('auth'), ...at('settings'), ...at('friends'), ...at('coins'), ...at('dispatcher'), ...bots },
    };
    if (!withBots(games)) delete out.bots;
    return out;
}
