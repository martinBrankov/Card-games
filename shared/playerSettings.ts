/** The player's settings kept in this browser, shared by the games and the profile page of the lobby. */

const MUTED = 'card-games:muted';

export function soundMuted(): boolean {
    try {
        return localStorage.getItem(MUTED) === '1';
    } catch {
        return false; // storage unavailable
    }
}

export function saveSoundMuted(muted: boolean): void {
    try {
        localStorage.setItem(MUTED, muted ? '1' : '0');
    } catch {
        // nowhere to keep it
    }
}
