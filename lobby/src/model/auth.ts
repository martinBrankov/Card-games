import { credentials, SESSION_MS, type AccountAction, type Session } from './account';

export const localProfiles = document.documentElement.dataset.auth === 'local';
export class AccountError extends Error {}

const errors: Record<number, string> = {
    400: 'Провери името и паролата.',
    401: 'Грешно потребителско име или парола.',
    409: 'Името е заето. Избери друго или влез в профила си.',
    429: 'Твърде много опити. Опитай пак след минута.',
};

/** The build picks exactly one store. A service outage must never create a local account. */
export async function account(action: AccountAction, username = '', password = ''): Promise<Session> {
    if (localProfiles) return localAccount(action, username, password);
    const response = await fetch('./auth/' + action, {
        method: action === 'session' ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: action === 'session' ? undefined : JSON.stringify({ username, password }),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new AccountError(errors[response.status] ?? 'Услугата е недостъпна. Опитай пак.');
    return response.json();
}

// GitHub Pages has no API. Local profiles are a browser convenience with no server privileges.
const STORE = 'profiles';
const ACTIVE = '$active';
interface Profile { name: string; salt: string; verifier: string }

function openStore(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('card-games.lobby.profiles', 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}

function read<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
        const request = db.transaction(STORE).objectStore(STORE).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/** Commit registration and sign-in together. add() also handles simultaneous registrations in two tabs. */
function save(db: IDBDatabase, session: Session, key?: string, profile?: Profile): Promise<void> {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error?.name === 'ConstraintError' ? new AccountError(errors[409]) : tx.error);
        const store = tx.objectStore(STORE);
        if (profile) store.add(profile, key);
        if (session) store.put(session, ACTIVE);
        else store.delete(ACTIVE);
    });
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
        if (action === 'session') {
            const active = await read<Session>(db, ACTIVE);
            return active && active.expires > Date.now() ? active : null;
        }
        if (action === 'logout') {
            await save(db, null);
            return null;
        }
        const user = credentials(username, password);
        if (!user) throw new AccountError(errors[400]);
        const profile = await read<Profile>(db, user.key);
        const salt = profile?.salt ?? crypto.randomUUID();
        const verifier = await derive(password, salt);
        if (action === 'login' && profile?.verifier !== verifier) throw new AccountError(errors[401]);
        const session = { name: profile?.name ?? user.name, expires: Date.now() + SESSION_MS };
        await save(db, session, user.key, action === 'register' ? { name: user.name, salt, verifier } : undefined);
        return session;
    } finally {
        db.close();
    }
}
