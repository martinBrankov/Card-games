/**
 * The site's live settings, saved by the backoffice into the database through our server (server/settings/site-store.mjs)
 * and read here from `https://api.gamuko.com/site/<name>.json`: the lobby (`lobby`, the shape of lobby/data/lobby.json)
 * and the feature flags (`flags`, the shape of shared/flags.json). Only the published sites read them (gamuko.com, its
 * subdomains, GitHub Pages); a local build, the checks and a failed request use the copy built into the page.
 */

/** Our server. */
export const SITE_API = 'https://api.gamuko.com/';
/** The hosts of the published site. */
const LIVE_HOST = /(^|\.)gamuko\.com$|^martinbrankov\.github\.io$/;

/** The platform's API on our server (Caddy: /platform/v1/…); POST play = a ticket for an online game. */
export const PLATFORM_API = SITE_API + 'platform/v1/';
/** The hosts whose players play online through our server: gamuko.com and its subdomains (their sign-in is shared). */
const ONLINE_HOST = /(^|\.)gamuko\.com$/;

/** True where the page may offer an online game against other players. */
export function playsOnline(host = globalThis.location?.hostname ?? ''): boolean {
    return ONLINE_HOST.test(host);
}

/** The setting names. */
export type SiteSetting = 'lobby' | 'flags';

/** True where the page reads the live settings. */
export function readsLiveSettings(host = globalThis.location?.hostname ?? ''): boolean {
    return LIVE_HOST.test(host);
}

declare const __NATIVE_APP__: boolean | undefined;
/** The mobile app (mobile/app.mjs) also starts without internet: it keeps the last settings it was given. */
const KEEPS = typeof __NATIVE_APP__ === 'boolean' && __NATIVE_APP__;
const KEPT = 'gamuko.site.';

/** The app's last live value of `name`: a game that was hidden stays hidden without internet. */
function lastSetting(name: SiteSetting): unknown {
    if (!KEEPS) return null;
    try {
        return JSON.parse(localStorage.getItem(KEPT + name) ?? 'null');
    } catch {
        return null;
    }
}

function keepSetting(name: SiteSetting, value: unknown): void {
    if (!KEEPS) return;
    try {
        localStorage.setItem(KEPT + name, JSON.stringify(value));
    } catch {
        // Storage is full or off: without internet the built settings are used.
    }
}

/** The live value of `name` (in the app without an answer: the last one), or null (not on the published site, no answer within `timeoutMs`, or not an object). */
export async function liveSetting(name: SiteSetting, timeoutMs = 2500): Promise<unknown> {
    if (!readsLiveSettings()) return null;
    try {
        const response = await fetch(SITE_API + 'site/' + name + '.json', {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) return lastSetting(name);
        const value = await response.json();
        if (!value || typeof value !== 'object' || Array.isArray(value)) return lastSetting(name);
        keepSetting(name, value);
        return value;
    } catch {
        return lastSetting(name);
    }
}
