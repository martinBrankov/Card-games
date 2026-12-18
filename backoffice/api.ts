/**
 * The platform's API for the whole backoffice: the operator sections (platform.ts) and the site's settings (site.ts)
 * share one sign-in. The address comes from `<meta name="platform">` ('/v1/' on admin.gamuko.com, proxied to our
 * server, and on the platform's own server; '' = no platform, e.g. GitHub Pages). The sign-in is the Supabase admin's
 * access token (fresh for every request) or, in the local demo, the admin key.
 */
let base = '';
let key = '';
let token: (() => Promise<string | null>) | null = null;

/** A refused request: its HTTP status. */
export class ApiError extends Error {
    constructor(readonly status: number) {
        super('HTTP ' + status);
    }
}

export function useApi(path: string): void {
    base = path;
}

/** True where the backoffice has the platform. */
export const hasApi = (): boolean => base !== '';
/** True once the backoffice signed in to the platform. */
export const signedIn = (): boolean => token !== null || key !== '';

export function signInWithKey(value: string): void {
    key = value;
    token = null;
}

export function signInWithToken(source: () => Promise<string | null>): void {
    token = source;
    key = '';
}

export function signOutOfApi(): void {
    key = '';
    token = null;
}

/** One request to `<api>/<path>`; JSON both ways. */
export async function apiRequest<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const bearer = token ? (await token()) ?? '' : key;
    const res = await fetch(base + path, {
        method,
        headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new ApiError(res.status);
    return res.json();
}
