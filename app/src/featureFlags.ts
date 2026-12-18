import bundled from '../../shared/flags.json';
import { featuresFor, parseFlags, pickFeatures, type Features, type FlagsConfig } from '../../shared/flags';
import type { Player } from './playerAccess';

/** Longest wait for the flags; after it the copy built into the page decides. */
const TIMEOUT_MS = 4000;

/**
 * The flags of this deploy: `flags.json` beside the page, read fresh (the backoffice publishes it with the site;
 * an own server may serve a newer one without a rebuild). The copy built into the page when it cannot be read,
 * and always on the development server.
 */
export async function fetchFlags(): Promise<FlagsConfig> {
    if (import.meta.env.DEV) return parseFlags(bundled);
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
 * The features of the player of this page (`shared/flags.ts`): with the account server (LOBBY_AUTH=server) the backend
 * decides from the signed-in account (`lobby/auth/flags`); with the browser's own profiles (GitHub Pages) the page decides
 * from flags.json and the profile's name. A guest (null) gets the values for everyone.
 * Start `file` early (`fetchFlags()`) so it loads while the sign-in is checked.
 */
export async function loadFeatures(player: Player | null, file: Promise<FlagsConfig> = fetchFlags()): Promise<Features> {
    const local = featuresFor(await file, player?.name);
    if (!player || player.local) return local;
    try {
        const response = await fetch(new URL('auth/flags', player.lobby), {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return { ...local, ...pickFeatures(await response.json()) };
    } catch {
        // The service is down: the published file decides.
    }
    return local;
}
