import type { Observable } from 'rxjs';

/**
 * Data a game keeps on this device: best scores, a casino bank, progress, a saved game.
 * Core backs it with the browser's storage; it never throws (private browsing, a full disk).
 * Games get it as `host.storage` and never touch `localStorage` themselves.
 */
export interface GameStorage {
    get(key: string): string | null;
    /** Save a value; `null` removes the key. */
    set(key: string, value: string | null): void;
}

/** A storage that keeps values only in memory (tests, hosts without a page). */
export function memoryStorage(): GameStorage {
    const values = new Map<string, string>();
    return {
        get: (key) => values.get(key) ?? null,
        set: (key, value) => (value === null ? values.delete(key) : values.set(key, value)),
    };
}

/** A JSON value, or `fallback` when it is missing or not valid JSON. */
export function readJson<T>(storage: GameStorage, key: string, fallback: T): T {
    const raw = storage.get(key);
    if (raw === null) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

export function writeJson(storage: GameStorage, key: string, value: unknown): void {
    storage.set(key, JSON.stringify(value));
}

/** Numbers per level under one key (`{ easy: 120, hard: 40 }`): best scores, wins, solved counts. */
export function readLevels(storage: GameStorage, key: string): Record<string, number> {
    const value = readJson<unknown>(storage, key, {});
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, number>) : {};
}

/** Set one level's number, keeping the others. */
export function writeLevel(storage: GameStorage, key: string, level: string, value: number): void {
    writeJson(storage, key, { ...readLevels(storage, key), [level]: value });
}

/** Keep a result of a level when it beats the best one so far; true = a record. `fewer`: the smaller number wins (darts, moves). */
export function keepBest(storage: GameStorage, key: string, level: string, value: number, fewer = false): boolean {
    const best = readLevels(storage, key)[level];
    if (fewer ? best !== undefined && value >= best : value <= (best ?? 0)) return false;
    writeLevel(storage, key, level, value);
    return true;
}

/** Add to one level's count (wins, solved puzzles) and return the new count. */
export function addToLevel(storage: GameStorage, key: string, level: string, by = 1): number {
    const count = (readLevels(storage, key)[level] ?? 0) + by;
    writeLevel(storage, key, level, count);
    return count;
}

/** A number, or `fallback` when it is missing or not a number. */
export function readNumber(storage: GameStorage, key: string, fallback = 0): number {
    const raw = storage.get(key);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) ? value : fallback;
}

/** A key press on the page, for games played with a keyboard. */
export interface GameKey {
    /** `KeyboardEvent.key` ('a', 'Enter', ' ', 'ArrowLeft'). */
    readonly key: string;
    /** `KeyboardEvent.code` ('KeyA', 'Space'). */
    readonly code: string;
    /** Held down (the browser repeats it). */
    readonly repeat: boolean;
    /** Ctrl, Meta or Alt was held: usually a browser shortcut, not a game key. */
    readonly modified: boolean;
    /** The game used it: the page does nothing else with it (no scrolling on Space). */
    handled(): void;
}

/**
 * The page a game runs in, as far as a game may know it. Core implements it for the browser;
 * games never read `location`, `document` or `window` themselves.
 */
export interface GamePage {
    /** The page's address without the query (for invite links). */
    readonly url: string;
    /** A query parameter of the address (`?server=wss://…`), or null. */
    param(name: string): string | null;
    /** True while the page cannot be seen (another tab, a locked phone). */
    readonly hidden: boolean;
    /** `hidden` whenever it changes. */
    readonly hidden$: Observable<boolean>;
    /** Keys pressed while the game is on the page. */
    readonly keys$: Observable<GameKey>;
    /** Put text on the clipboard (an invite link); false when the page may not. */
    copy(text: string): Promise<boolean>;
}

/**
 * The game server the page asks for: `?server=wss://…` once is remembered on the device under `key`,
 * `?server=demo` forgets it (back to the server inside the page). Null = the server in the page.
 */
export function rememberedServer(page: GamePage, storage: GameStorage, key: string): string | null {
    const asked = page.param('server');
    if (asked === 'demo') {
        storage.set(key, null);
        return null;
    }
    const valid = asked && /^wss?:\/\//.test(asked) ? asked : null;
    if (valid) storage.set(key, valid);
    return storage.get(key) ?? valid;
}
