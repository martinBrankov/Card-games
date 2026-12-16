/** Session contract for the lobby and the published game pages. */
export type Session = { name: string; expires: number } | null;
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

export async function activeSession(local: boolean, lobby: URL): Promise<Session> {
    let session: Session;
    if (local) {
        const db = await openStore();
        try {
            session = await read<Session>(db, ACTIVE) ?? null;
            if (session && !await read(db, session.name.toLowerCase())) return null;
        } finally {
            db.close();
        }
    } else {
        const response = await fetch(new URL('auth/session', lobby), {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error('Session unavailable');
        session = await response.json();
    }
    return session && typeof session.name === 'string' && session.name.length > 0 &&
        Number.isFinite(session.expires) && session.expires > Date.now() ? session : null;
}
