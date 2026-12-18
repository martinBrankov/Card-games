import { supabaseSession } from './supabaseAuth';

/** The lobby and games use the stamp to distinguish sign-ins. It cannot authenticate a request. */
export type Session = { name: string; stamp: string } | null;

/**
 * Where the accounts of a deploy live, fixed when the lobby is built (`LOBBY_AUTH`, in `lobby/version.json`):
 * `local` = profiles in this browser only, `server` = the Node service `server/lobby-auth`, `supabase` = Supabase Auth.
 */
export type AuthMode = 'local' | 'server' | 'supabase';
export const AUTH_MODES: readonly string[] = ['local', 'server', 'supabase'];
export const SESSION_CHANNEL = 'card-games.lobby.session';
export const PLAYER_PAGES = ['play.html', 'sprint.html', 'wolf.html', 'carrot.html', 'showcase.html'];

export const STORE = 'profiles';
export const ACTIVE = '$active';

export function openStore(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('card-games.lobby.profiles', 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}

export function read<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
        const request = db.transaction(STORE).objectStore(STORE).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/** Promote only a still-valid legacy sign-in, atomically with the profile check and logout. */
function remembered(db: IDBDatabase): Promise<Session> {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        let session: Session = null;
        tx.oncomplete = () => resolve(session);
        tx.onabort = () => reject(tx.error);
        const request = store.get(ACTIVE);
        request.onsuccess = () => {
            const saved = request.result;
            if (!saved || typeof saved.name !== 'string' || !saved.name || saved.name.startsWith('$')) return;
            const profile = store.get(saved.name.toLowerCase());
            profile.onsuccess = () => {
                if (profile.result?.name !== saved.name) return;
                if ('expires' in saved) {
                    if (!Number.isFinite(saved.expires) || saved.expires <= Date.now()) {
                        store.delete(ACTIVE);
                        return;
                    }
                    session = { name: saved.name, stamp: crypto.randomUUID() };
                    store.put(session, ACTIVE);
                } else if (typeof saved.stamp === 'string' && saved.stamp) {
                    session = saved;
                }
            };
        };
    });
}

/** The signed-in player of this browser, or null. `validate`: Supabase renews a token near its end first (the lobby). */
export async function activeSession(mode: AuthMode, lobby: URL, validate = false): Promise<Session> {
    if (mode === 'supabase') return supabaseSession(validate);
    if (mode === 'local') {
        const db = await openStore();
        try {
            return await remembered(db);
        } finally {
            db.close();
        }
    }
    const response = await fetch(new URL('auth/session', lobby), {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('Session unavailable');
    const session: Session = await response.json();
    return session && typeof session.name === 'string' && session.name &&
        typeof session.stamp === 'string' && session.stamp ? session : null;
}
