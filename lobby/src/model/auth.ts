import { ACTIVE, STORE, activeSession, openStore, read, type AuthMode } from '../../../shared/playerSession';
import {
    SUPABASE_MIN_PASSWORD, SupabaseError, supabaseChangePassword, supabaseLogin, supabaseLogout, supabaseRegister,
} from '../../../shared/supabaseAuth';
import { credentials, MIN_PASSWORD, type AccountAction, type Session } from './account';

/** The account store of this build (`LOBBY_AUTH`, written into index.html). */
export const authMode = document.documentElement.dataset.auth as AuthMode;
export const localProfiles = authMode === 'local';
/** The player can change the password here (the browser's own profiles and Supabase). */
export const passwordChange = authMode !== 'server';
export class AccountError extends Error {}
/** Registration of a name that exists: the form switches to sign-in and keeps the password. */
export class ExistingProfile extends AccountError {}

export type PasswordUse = 'login' | 'register' | 'change';

/**
 * The shortest password the form accepts. New passwords: 12. Sign-in on Supabase: Supabase's own floor, so a profile
 * moved from this browser keeps its password. The local exception applies to this existing profile only.
 */
export function passwordMinimum(username: string, use: PasswordUse): number {
    if (use === 'register') return MIN_PASSWORD;
    if (authMode === 'supabase') return use === 'login' ? SUPABASE_MIN_PASSWORD : MIN_PASSWORD;
    return localProfiles && username.trim().toLowerCase() === 'martin' ? 9 : MIN_PASSWORD;
}

const errors: Record<number, string> = {
    400: 'Провери името и паролата.',
    401: 'Грешно потребителско име или парола.',
    409: 'Името е заето. Избери друго или влез в профила си.',
    429: 'Твърде много опити. Опитай пак след минута.',
};

/** The build picks exactly one store. A service outage must never create a local account. */
export async function account(action: AccountAction, username = '', password = ''): Promise<Session> {
    if (action === 'session') return activeSession(authMode, new URL('./', location.href), true);
    if (localProfiles) return localAccount(action, username, password);
    if (authMode === 'supabase') return cloudAccount(action, username, password);
    const response = await fetch('./auth/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new AccountError(errors[response.status] ?? 'Услугата е недостъпна. Опитай пак.');
    return response.json();
}

// GitHub Pages has no API. Local profiles are a browser convenience with no server privileges.
interface Profile { name: string; salt: string; verifier: string }

/** Only this browser's profile names are shown. Never query the server for a user list. */
export async function savedNames(): Promise<string[]> {
    if (!localProfiles) return [];
    const db = await openStore();
    try {
        return await new Promise<string[]>((resolve, reject) => {
            const names: string[] = [];
            const request = db.transaction(STORE).objectStore(STORE).openCursor();
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                const cursor = request.result;
                if (!cursor) return resolve(names);
                if (cursor.key !== ACTIVE) names.push(cursor.value.name);
                cursor.continue();
            };
        });
    } finally {
        db.close();
    }
}

/** Issue a sign-in only if another tab has not replaced the password during verification. */
function save(db: IDBDatabase, session: Session, key?: string, profile?: Profile, verified?: Profile): Promise<void> {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error?.name === 'ConstraintError' ? new ExistingProfile(errors[409])
            : tx.error ?? new AccountError('Паролата е променена. Влез отново.'));
        const store = tx.objectStore(STORE);
        if (verified && key) {
            const current = store.get(key);
            current.onsuccess = () => {
                if (current.result?.verifier !== verified.verifier) tx.abort();
            };
        }
        if (profile) store.add(profile, key);
        if (session) store.put(session, ACTIVE);
        else store.delete(ACTIVE);
    });
}

/** Replace the verifier only while the same local sign-in is still active. */
export async function changePassword(session: Session, password: string): Promise<Session> {
    if (!passwordChange || !session) throw new AccountError('Влез отново в профила си.');
    if (authMode === 'supabase') return supabaseChangePassword(password).catch(reason => { throw cloudError(reason); });
    const user = credentials(session.name, password, passwordMinimum(session.name, 'change'));
    if (!user) throw new AccountError(errors[400]);
    const salt = crypto.randomUUID();
    const verifier = await derive(password, salt);
    const next = { name: session.name, stamp: crypto.randomUUID() };
    const db = await openStore();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error ?? new AccountError('Сесията е променена. Влез отново.'));
            const store = tx.objectStore(STORE);
            const active = store.get(ACTIVE);
            const profile = store.get(user.key);
            profile.onsuccess = () => {
                if (!session.stamp || active.result?.stamp !== session.stamp || active.result.name !== session.name ||
                    profile.result?.name !== session.name) {
                    tx.abort();
                    return;
                }
                store.put({ ...profile.result, salt, verifier }, user.key);
                store.put(next, ACTIVE);
            };
        });
        return next;
    } finally {
        db.close();
    }
}

async function derive(password: string, salt: string): Promise<string> {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
        name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 600_000,
    }, key, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

async function localAccount(action: AccountAction, username: string, password: string): Promise<Session> {
    const db = await openStore();
    try {
        if (action === 'logout') {
            await save(db, null);
            return null;
        }
        const user = credentials(username, password, passwordMinimum(username, action === 'register' ? 'register' : 'login'));
        if (!user) throw new AccountError(errors[400]);
        const profile = await read<Profile>(db, user.key);
        if (action === 'register') {
            if (profile) throw new ExistingProfile(errors[409]);
            const salt = crypto.randomUUID();
            const verifier = await derive(password, salt);
            const session = { name: user.name, stamp: crypto.randomUUID() };
            await save(db, session, user.key, { name: user.name, salt, verifier });
            return session;
        }
        if (!profile) throw new AccountError('В този браузър няма профил с това име. Провери в кой браузър се регистрира.');
        // Check the exact original first, including deliberate spaces. Only retry a padded paste
        // if removing the outer whitespace produces the exact stored verifier.
        const matches = async (value: string) => await derive(value, profile.salt) === profile.verifier;
        if (!await matches(password) && (password === password.trim() || !await matches(password.trim()))) {
            throw new AccountError('Паролата не съвпада. Натисни „Покажи“ и провери езика на клавиатурата и главните букви.');
        }
        const session = { name: profile.name, stamp: crypto.randomUUID() };
        await save(db, session, user.key, undefined, profile);
        return session;
    } finally {
        db.close();
    }
}

/** Supabase's refusals as the lobby's messages. A lost connection stays a network error (the form says so). */
function cloudError(reason: unknown): unknown {
    if (!(reason instanceof SupabaseError)) return reason;
    const known: Record<string, string> = {
        invalid_credentials: errors[401],
        invalid_grant: errors[401],
        user_already_exists: errors[409],
        weak_password: 'Паролата е твърде слаба. Избери по-дълга.',
        same_password: 'Новата парола е същата като старата.',
        signup_disabled: 'Регистрацията е временно спряна.',
        over_request_rate_limit: errors[429],
        no_session: 'Влез отново в профила си.',
    };
    if (reason.code === 'user_already_exists') return new ExistingProfile(errors[409]);
    if (reason.status === 429) return new AccountError(errors[429]);
    if (!known[reason.code]) console.warn('Supabase', reason.status, reason.code, reason.message);
    return new AccountError(known[reason.code] ?? 'Услугата е недостъпна. Опитай пак.');
}

/** True if this browser holds a local profile `username` (from before Supabase) with this password. */
async function localPasswordMatches(username: string, password: string): Promise<boolean> {
    const user = credentials(username, password, 1);
    if (!user || !('indexedDB' in window)) return false;
    const db = await openStore();
    try {
        const profile = await read<Profile>(db, user.key);
        return !!profile && await derive(password, profile.salt) === profile.verifier;
    } finally {
        db.close();
    }
}

async function cloudAccount(action: AccountAction, username: string, password: string): Promise<Session> {
    try {
        if (action === 'logout') return await supabaseLogout();
        if (action === 'register') return await supabaseRegister(username, password);
        try {
            return await supabaseLogin(username, password);
        } catch (reason) {
            if (!(reason instanceof SupabaseError) || !['invalid_credentials', 'invalid_grant'].includes(reason.code)) throw reason;
            // A profile made in this browser before the accounts moved to Supabase moves on its first sign-in.
            if (!await localPasswordMatches(username, password).catch(() => false)) throw reason;
            return await supabaseRegister(username, password).catch((taken: unknown) => {
                throw taken instanceof SupabaseError && taken.code === 'user_already_exists' ? reason : taken;
            });
        }
    } catch (reason) {
        throw cloudError(reason);
    }
}
