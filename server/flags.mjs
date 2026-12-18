/**
 * Feature flags for the Node servers: the same data (`shared/flags.json`) and the same rules
 * (`shared/flags.ts`) as the browser, so a feature switched off in the backoffice is off on both sides.
 *
 *   const flags = readFlags();             // FLAGS_FILE, default shared/flags.json
 *   if (flags.isOn('ads', player)) …       // player = lobby username, null for a guest
 *   flags.for(player)                       // { ads: true, … } – every flag for one player
 *
 * The file is read again whenever it changes (size or time), so a published change applies without a restart.
 * While it is missing or half-written the last good version stays; before the first one, every flag has its default.
 */
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { featuresFor, isOn, parseFlags } from '../shared/flags.ts';

export const FLAGS_FILE = fileURLToPath(new URL('../shared/flags.json', import.meta.url));

export function readFlags(file = process.env.FLAGS_FILE || FLAGS_FILE) {
    let stamp = '';
    let config = parseFlags(null);
    function current() {
        try {
            const { mtimeMs, size } = statSync(file);
            const next = mtimeMs + ':' + size;
            if (next !== stamp) {
                config = parseFlags(JSON.parse(readFileSync(file, 'utf8')));
                stamp = next;
            }
        } catch {
            // Missing or being written: keep what was read last and try again on the next call.
        }
        return config;
    }
    return {
        file,
        /** The whole config (flags and groups), as the backoffice saved it. */
        get config() {
            return current();
        },
        /** Whether feature `id` is on for `player` (lobby username, null = guest). */
        isOn: (id, player = null) => isOn(current(), id, player),
        /** Every flag for one player. */
        for: (player = null) => featuresFor(current(), player),
    };
}
