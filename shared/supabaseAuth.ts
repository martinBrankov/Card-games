import project from './supabase.json';
import type { Session } from './playerSession';

/**
 * Player accounts on Supabase Auth (LOBBY_AUTH=supabase), shared by the lobby and the game pages. Plain REST calls to
 * `/auth/v1/*` with the project's publishable key from `shared/supabase.json` (a public value: it identifies the
 * project, it grants nothing that the database's row level security does not allow). No npm client.
 *
 * Players have a username, not an e-mail: the account's e-mail is derived from the lower-case name
 * (`p<hash>@players.gamuko.com`), so a name is unique and nobody can claim one that is already taken. No mail is ever
 * sent to it; the project must have "Confirm email" off.
 *
 * The sign-in lives in a cookie on `gamuko.com` and all its subdomains (the lobby, the games, the showcase of the
 * docs and later the game servers on `api.gamuko.com` see the same one); on any other host in `localStorage`.
 */

/** A Supabase project: its URL and publishable key. */
export interface SupabaseProject { url: string; key: string }

/** An error answer of Supabase Auth: HTTP status and its `error_code`. */
export class SupabaseError extends Error {
    constructor(readonly status: number, readonly code: string, message: string) {
        super(message);
    }
}

/** The signed-in account as the admin pages see it: its id, name and whether the project's owner made it an admin. */
export interface SupabaseAccount { id: string; name: string; admin: boolean }

/** What the browser keeps of a sign-in. `sid` is Supabase's session id: the lobby's and the games' `stamp`. */
interface Stored { access: string; refresh: string; expires: number; name: string; sid: string }

/** Answer of `/token` and `/signup` (with "Confirm email" off). */
interface TokenAnswer {
    access_token?: string;
    refresh_token?: string;
    expires_at?: number;
    expires_in?: number;
    user?: { email?: string; user_metadata?: { name?: unknown } };
}

const STORAGE = 'gamuko_session';
const SHARED_DOMAIN = 'gamuko.com';
const EMAIL_DOMAIN = 'players.gamuko.com';
const LOCK = 'gamuko.session';
const YEAR_S = 365 * 24 * 3600;
/** Renew the access token this long before it expires. */
const EARLY_S = 60;
const TIMEOUT_MS = 12000;
/** Supabase's own floor; the lobby asks 12 characters for new passwords. */
export const SUPABASE_MIN_PASSWORD = 6;

let current: SupabaseProject | null = configured(project);

function configured(value: Partial<SupabaseProject>): SupabaseProject | null {
    return value.url && value.key ? { url: value.url.replace(/\/+$/, ''), key: value.key } : null;
}

/** True when `shared/supabase.json` names a project. */
export function supabaseConfigured(): boolean {
    return current !== null;
}

/** The project's reference (`<ref>.supabase.co`), which names it in the Supabase dashboard; null without a project. */
export function supabaseProjectRef(): string | null {
    const host = current ? new URL(current.url).hostname : '';
    return host.endsWith('.supabase.co') ? host.split('.')[0] : null;
}

/** Replaces the project (tests). */
export function useSupabaseProject(value: SupabaseProject | null): void {
    current = value ? configured(value) : null;
}

/** The account e-mail of a username: case-insensitive, the same spelling rules as the lobby's `credentials`. */
export async function emailFor(name: string): Promise<string> {
    const key = name.trim().normalize('NFC').toLowerCase();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
    const hex = [...digest.slice(0, 16)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    return `p${hex}@${EMAIL_DOMAIN}`;
}

// ---- storage ---------------------------------------------------------------------------------------------------

function sharedDomain(): string | null {
    // the iPhone app's pages (capacitor://gamuko.com) have no cookies
    if (globalThis.location?.protocol === 'capacitor:') return null;
    const host = globalThis.location?.hostname ?? '';
    return host === SHARED_DOMAIN || host.endsWith('.' + SHARED_DOMAIN) ? SHARED_DOMAIN : null;
}

function load(): Stored | null {
    let text: string | null = null;
    try {
        if (sharedDomain()) {
            const pair = document.cookie.split('; ').find(part => part.startsWith(STORAGE + '='));
            text = pair ? decodeURIComponent(pair.slice(STORAGE.length + 1)) : null;
        } else {
            text = localStorage.getItem(STORAGE);
        }
        if (!text) return null;
        const value = JSON.parse(text);
        const ok = ['access', 'refresh', 'name', 'sid'].every(key => typeof value?.[key] === 'string' && value[key])
            && Number.isFinite(value.expires);
        return ok ? value : null;
    } catch {
        return null;
    }
}

function save(value: Stored | null): void {
    const text = value ? JSON.stringify(value) : '';
    const domain = sharedDomain();
    if (domain) {
        document.cookie = `${STORAGE}=${encodeURIComponent(text)}; Domain=${domain}; Path=/; Max-Age=${value ? YEAR_S : 0}; Secure; SameSite=Lax`;
        return;
    }
    try {
        if (value) localStorage.setItem(STORAGE, text);
        else localStorage.removeItem(STORAGE);
    } catch {
        // Storage is off: the sign-in lasts as long as the page.
    }
}

function sessionOf(value: Stored): Session {
    return { name: value.name, stamp: value.sid };
}

function expiring(value: Stored): boolean {
    return value.expires - EARLY_S <= Date.now() / 1000;
}

/** One renewal at a time per site: Supabase rotates the refresh token on use. */
function exclusive<T>(run: () => Promise<T>): Promise<T> {
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request(LOCK, run) as Promise<T> : run();
}

// ---- requests --------------------------------------------------------------------------------------------------

async function call(path: string, body: unknown, token?: string, method = 'POST'): Promise<TokenAnswer> {
    if (!current) throw new SupabaseError(0, 'not_configured', 'shared/supabase.json names no project');
    const headers: Record<string, string> = { apikey: current.key, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(`${current.url}/auth/v1/${path}`, {
        method, headers, body: JSON.stringify(body), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        // Newer Auth answers { error_code, msg }, the password grant of older ones { error, error_description }.
        const code = String(data.error_code ?? data.error ?? '');
        throw new SupabaseError(response.status, code, String(data.msg ?? data.message ?? data.error_description ?? response.statusText));
    }
    return data;
}

/** The claims of an access token, unchecked: Supabase signs them, the pages only read them. */
interface Claims { session_id?: string; sub?: string; app_metadata?: { admin?: unknown } }

function claims(token: string): Claims {
    try {
        const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(atob(part + '='.repeat((4 - part.length % 4) % 4)));
    } catch {
        return {};
    }
}

/** True if `name` is the username the account `email` was made for. */
async function owns(email: unknown, name: unknown): Promise<boolean> {
    return typeof email === 'string' && typeof name === 'string' && !!name && email === await emailFor(name);
}

/** Keep a fresh session. The name is the registered spelling if it matches the account, else the one used to sign in. */
async function remember(data: TokenAnswer, typed: string): Promise<Stored> {
    if (!data.access_token || !data.refresh_token) {
        throw new SupabaseError(500, 'no_session', 'Supabase gave no session: turn off "Confirm email" in the project');
    }
    const email = data.user?.email;
    const registered = data.user?.user_metadata?.name;
    const name = await owns(email, registered) ? registered as string : await owns(email, typed) ? typed.trim().normalize('NFC') : null;
    if (!name) throw new SupabaseError(500, 'name_mismatch', 'The account does not belong to this username');
    const value: Stored = {
        access: data.access_token,
        refresh: data.refresh_token,
        expires: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
        name,
        sid: claims(data.access_token).session_id ?? crypto.randomUUID(),
    };
    save(value);
    return value;
}

/**
 * A new access token, or null if Supabase no longer knows the sign-in. Offline the old one stays. `force`: renew
 * even a token that is still good (its claims are those of the moment it was made, so a new admin needs a new one).
 */
function renew(force = false): Promise<Stored | null> {
    return exclusive(async () => {
        const saved = load();
        if (!saved || (!force && !expiring(saved))) return saved; // another tab renewed it meanwhile
        try {
            return await remember(await call('token?grant_type=refresh_token', { refresh_token: saved.refresh }), saved.name);
        } catch (reason) {
            if (reason instanceof SupabaseError && reason.status >= 400 && reason.status < 500 && reason.status !== 429) {
                save(null);
                return null;
            }
            return saved;
        }
    });
}

// ---- the account API of the lobby and the games -----------------------------------------------------------------

/**
 * The signed-in player. Without `validate` only the stored sign-in is read (games check it every 15 s, offline too);
 * with it (the lobby) an access token near its end is renewed first, and a sign-in Supabase refuses is dropped.
 */
export async function supabaseSession(validate = false): Promise<Session> {
    const saved = load();
    if (!saved) return null;
    if (!validate || !expiring(saved)) return sessionOf(saved);
    const fresh = await renew();
    return fresh ? sessionOf(fresh) : null;
}

/**
 * The signed-in account with its admin mark (`app_metadata.admin`, which only the project's owner can set). The token
 * is renewed near its end, and always with `fresh` (after the owner made the account an admin). Null: not signed in.
 */
export async function supabaseAccount(fresh = false): Promise<SupabaseAccount | null> {
    let saved = load();
    if (saved && (fresh || expiring(saved))) saved = await renew(fresh);
    if (!saved) return null;
    const value = claims(saved.access);
    return { id: typeof value.sub === 'string' ? value.sub : '', name: saved.name, admin: value.app_metadata?.admin === true };
}

/** A valid access token of the signed-in account (renewed near its end), or null: for APIs that check the Supabase JWT. */
export async function supabaseAccessToken(): Promise<string | null> {
    let saved = load();
    if (saved && expiring(saved)) saved = await renew();
    return saved?.access ?? null;
}

/** Creates the account `name` and signs in. */
export async function supabaseRegister(name: string, password: string): Promise<Session> {
    const data = await call('signup', { email: await emailFor(name), password, data: { name: name.trim().normalize('NFC') } });
    return sessionOf(await remember(data, name));
}

/** Signs in with the username and password. */
export async function supabaseLogin(name: string, password: string): Promise<Session> {
    const data = await call('token?grant_type=password', { email: await emailFor(name), password });
    return sessionOf(await remember(data, name));
}

/** Signs out in this browser; the stored sign-in goes first, so a lost connection still signs out. */
export async function supabaseLogout(): Promise<Session> {
    const saved = load();
    save(null);
    if (saved) await call('logout?scope=local', {}, saved.access).catch(() => undefined);
    return null;
}

/** Sets a new password for the signed-in player; Supabase signs out the player's other devices. */
export async function supabaseChangePassword(password: string): Promise<Session> {
    const saved = load();
    const fresh = saved && expiring(saved) ? await renew() : saved;
    if (!fresh) throw new SupabaseError(401, 'no_session', 'Not signed in');
    await call('user', { password }, fresh.access, 'PUT');
    return sessionOf(load() ?? fresh);
}
