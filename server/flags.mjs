/**
 * Feature flags for the Node servers: the same data (`shared/flags.json`) and the same rules
 * (`shared/flags.ts`) as the browser, so a feature switched off in the backoffice is off on both sides.
 *
 *   const flags = readFlags();                 // FLAGS_FILE, default shared/flags.json (+ lobby/data/lobby.json)
 *   if (flags.isOn('ads', player, game)) …     // player = lobby username, null for a guest; game id or null
 *   flags.for(player, game)                     // { ads: true, … } – every flag for one player in one game
 *
 * The files are read again whenever they change (size or time), so a published change applies without a restart.
 * While one is missing or half-written the last good version stays; before the first one, every flag has its default.
 * The lobby gives the categories of the games (rules per category, e.g. no ads in `kids`), unless the flags file has them.
 */
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { featuresFor, isOn, parseFlags, withCategories } from '../shared/flags.ts';

export const FLAGS_FILE = fileURLToPath(new URL('../shared/flags.json', import.meta.url));
export const LOBBY_FILE = fileURLToPath(new URL('../lobby/data/lobby.json', import.meta.url));

/** A JSON file read again when its size or time changes; the last good value while it cannot be read. */
function watched(file, parse, fallback) {
    let stamp = '';
    let value = fallback;
    return () => {
        try {
            const { mtimeMs, size } = statSync(file);
            const next = mtimeMs + ':' + size;
            if (next !== stamp) {
                value = parse(JSON.parse(readFileSync(file, 'utf8')));
                stamp = next;
            }
        } catch {
            // Missing or being written: keep what was read last and try again on the next call.
        }
        return value;
    };
}

export function readFlags(file = process.env.FLAGS_FILE || FLAGS_FILE, lobbyFile = LOBBY_FILE) {
    const flags = watched(file, parseFlags, parseFlags(null));
    const lobby = watched(lobbyFile, (data) => (Array.isArray(data?.categories) ? data : { categories: [] }), { categories: [] });
    function current() {
        const config = flags();
        return config.categoryOf ? config : withCategories(config, lobby());
    }
    return {
        file,
        /** The whole config (flags and groups), as the backoffice saved it. */
        get config() {
            return current();
        },
        /** Whether feature `id` is on for `player` (lobby username, null = guest) in `game` (null = outside a game). */
        isOn: (id, player = null, game = null) => isOn(current(), id, player, game),
        /** Every flag for one player in one game. */
        for: (player = null, game = null) => featuresFor(current(), player, game),
    };
}
