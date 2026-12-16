/** Shared by the lobby and the Node 24 account service. No operator credentials here. */
export const SESSION_MS = 12 * 60 * 60 * 1000;
export const MAX_NAME = 24;
export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 128;

export type AccountAction = 'register' | 'login' | 'logout' | 'session';
export type Session = { name: string; expires: number } | null;

/** Keep the display spelling, but reserve a single case-insensitive key per name. */
export function credentials(username: unknown, password: unknown) {
    if (typeof username !== 'string' || typeof password !== 'string') return null;
    const name = username.trim().normalize('NFC');
    if (!/^[\p{L}\p{N}_-]+$/u.test(name) || name.length < 3 || name.length > MAX_NAME) return null;
    if ([...password].length < MIN_PASSWORD || password.length > MAX_PASSWORD || !password.trim()) return null;
    return { name, key: name.toLowerCase(), password };
}
