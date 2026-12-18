import bundled from '../../shared/flags.json';
import lobby from '../../lobby/data/lobby.json';
import { featuresFor, parseFlags, pickFeatures, withCategories, type Features, type FlagsConfig } from '../../shared/flags';
import type { Player } from './playerAccess';
import { liveSetting } from '../../shared/siteApi';

/** Longest wait for the flags; after it the copy built into the page decides. */
const TIMEOUT_MS = 4000;

/**
 * The flags: on the published site the live ones the backoffice saves through our server (`shared/siteApi.ts`),
 * else `flags.json` beside the page, read fresh, else the copy built into the page (always on the development server).
 */
export async function fetchFlags(): Promise<FlagsConfig> {
    if (import.meta.env.DEV) return parseFlags(bundled);
    const live = await liveSetting('flags');
    if (live) return parseFlags(live);
    const url = new URL('flags.json', location.href);
    url.searchParams.set('t', String(Date.now()));
    try {
        const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) throw new Error(`flags.json ${response.status}`);
        return parseFlags(await response.json());
    } catch {
        return parseFlags(bundled);
    }
}

/**
 * The features of the player of this page in `game` (`shared/flags.ts`): with the account server (LOBBY_AUTH=server)
 * the backend decides from the signed-in account (`lobby/auth/flags?game=`); with the browser's own profiles and with
 * Supabase the page decides from flags.json, the profile's name and the game's lobby category. A guest (null) gets the values for everyone.
 * Start `file` early (`fetchFlags()`) so it loads while the sign-in is checked.
 */
export async function loadFeatures(player: Player | null, file: Promise<FlagsConfig> = fetchFlags(), game: string | null = null): Promise<Features> {
    const config = await file;
    // The published flags.json carries the categories of the deployed lobby; the copy in the page uses the lobby it was built with.
    const categorised = config.categoryOf ? config : withCategories(config, lobby, game ? [game] : []);
    const local = featuresFor(categorised, player?.name, game);
    if (!player || player.auth !== 'server') return local;
    try {
        const url = new URL('auth/flags', player.lobby);
        if (game) url.searchParams.set('game', game);
        const response = await fetch(url, {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return { ...local, ...pickFeatures(await response.json()) };
    } catch {
        // The service is down: the published file decides.
    }
    return local;
}
