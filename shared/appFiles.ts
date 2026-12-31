/**
 * The mobile app (mobile/app.mjs) has the code of every game inside, but only the pictures, models and sounds of the
 * most played ones. The others come from the site the first time and stay on the phone: the native part answers
 * `/app/state` and `/app/need`, and keeps every file that a page asks for (mobile/android/AppFiles.java).
 * On the site nothing of this runs.
 */
declare const __NATIVE_APP__: boolean | undefined;
export const NATIVE_APP = typeof __NATIVE_APP__ === 'boolean' && __NATIVE_APP__;

/** `games`: game → bytes it still has to download (a game that is inside the app is not there); `all`: of all games. */
export interface AppState { games: Record<string, number>; all: number }
/** `room`: whether it fits on the phone. */
export interface Need { missing: [path: string, bytes: number][]; bytes: number; room: boolean }

/** Files at once. */
const LINES = 6;

/** The app's address, whatever page of it asks. */
const at = (path: string) => new URL('/' + path, location.href).href;

async function ask<T>(path: string): Promise<T> {
    const response = await fetch(at(path));
    if (!response.ok) throw new Error(path + ': ' + response.status);
    return response.json();
}

export const appState = () => ask<AppState>('app/state');

/** What `game` still needs. `play`: it is being opened, so games not played for long may make room for it. */
export const gameNeeds = (game: string, play: boolean) => ask<Need>(`app/need?game=${encodeURIComponent(game)}${play ? '&play=1' : ''}`);

/** Downloads them; `progress` gets the bytes so far. Rejects at the first file that does not come (the others stay). */
export async function download({ missing }: Need, progress: (bytes: number) => void): Promise<void> {
    const queue = [...missing];
    let done = 0;
    let failed = false;
    const line = async () => {
        for (let next = queue.shift(); next && !failed; next = queue.shift()) {
            try {
                const response = await fetch(at(next[0]));
                if (!response.ok) throw new Error(next[0] + ': ' + response.status);
                await response.arrayBuffer();
            } catch (error) {
                failed = true;
                throw error;
            }
            progress(done += next[1]);
        }
    };
    await Promise.all(Array.from({ length: LINES }, line));
}

/** „32 MB“, at least 1. */
export const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1e6)) + ' MB';
