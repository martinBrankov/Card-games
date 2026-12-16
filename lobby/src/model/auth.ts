import { ACTIVE, STORE, activeSession, openStore, read } from '../../../shared/playerSession';
import { credentials, MIN_PASSWORD, type AccountAction, type Session } from './account';

export const localProfiles = document.documentElement.dataset.auth === 'local';
export class AccountError extends Error {}
export class ExistingLocalProfile extends AccountError {}

// The local exception applies to this existing profile only. New registrations keep the default.
export function passwordMinimum(username: string, register: boolean): number {
    return localProfiles && !register && username.trim().toLowerCase() === 'martin' ? 9 : MIN_PASSWORD;
}

const errors: Record<number, string> = {
    400: 'Провери името и паролата.',
    401: 'Грешно потребителско име или парола.',
    409: 'Името е заето. Избери друго или влез в профила си.',
    429: 'Твърде много опити. Опитай пак след минута.',
};

/** The build picks exactly one store. A service outage must never create a local account. */
export async function account(action: AccountAction, username = '', password = ''): Promise<Session> {
    if (action === 'session') return activeSession(localProfiles, new URL('./', location.href));
    if (localProfiles) return localAccount(action, username, password);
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
        tx.onabort = () => reject(tx.error?.name === 'ConstraintError' ? new ExistingLocalProfile(errors[409])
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
    if (!localProfiles || !session) throw new AccountError('Влез отново в профила си.');
    const user = credentials(session.name, password, passwordMinimum(session.name, false));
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
        const user = credentials(username, password, passwordMinimum(username, action === 'register'));
        if (!user) throw new AccountError(errors[400]);
        const profile = await read<Profile>(db, user.key);
        if (action === 'register') {
            if (profile) throw new ExistingLocalProfile(errors[409]);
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
