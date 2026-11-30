import { Ticker } from 'pixi.js';

/**
 * Pause for everything that runs in the page: the game logic (XState delays, bots thinking),
 * the app's waits (`setTimeout`) and its animations (tweens on Pixi's shared ticker).
 *
 * `install()` replaces `setTimeout` / `clearTimeout` of the page with versions that can be
 * frozen: while paused no timer fires, and each keeps its remaining time for `resume()`.
 * Only the design tool does this; the app itself is untouched.
 */
interface Timer {
    fn: () => void;
    due: number;
    remaining: number;
    real: ReturnType<typeof setTimeout> | null;
}

const timers = new Map<number, Timer>();
let nextId = 1_000_000;
let paused = false;
let installed = false;
let realSet: typeof setTimeout = globalThis.setTimeout.bind(globalThis);
let realClear: typeof clearTimeout = globalThis.clearTimeout.bind(globalThis);

export function install(): void {
    if (installed) return;
    installed = true;
    realSet = globalThis.setTimeout.bind(globalThis);
    realClear = globalThis.clearTimeout.bind(globalThis);
    const shimSet = (handler: TimerHandler, ms = 0, ...args: unknown[]): number => {
        const id = nextId++;
        const fn = () => {
            timers.delete(id);
            if (typeof handler === 'function') (handler as (...a: unknown[]) => void)(...args);
        };
        const timer: Timer = { fn, due: performance.now() + Math.max(0, ms), remaining: Math.max(0, ms), real: null };
        timers.set(id, timer);
        if (!paused) timer.real = realSet(fn, ms);
        return id;
    };
    const shimClear = (id?: number | ReturnType<typeof setTimeout>): void => {
        const timer = typeof id === 'number' ? timers.get(id) : undefined;
        if (timer) {
            if (timer.real !== null) realClear(timer.real);
            timers.delete(id as number);
        } else if (id !== undefined) realClear(id as ReturnType<typeof setTimeout>);
    };
    globalThis.setTimeout = shimSet as unknown as typeof setTimeout;
    globalThis.clearTimeout = shimClear as unknown as typeof clearTimeout;
}

export function isPaused(): boolean {
    return paused;
}

/** Freeze timers and animations. */
export function pause(): void {
    if (paused) return;
    paused = true;
    const now = performance.now();
    for (const timer of timers.values()) {
        if (timer.real !== null) realClear(timer.real);
        timer.real = null;
        timer.remaining = Math.max(0, timer.due - now);
    }
    Ticker.shared.stop();
}

/** Let everything run on from where it stopped. */
export function resume(): void {
    if (!paused) return;
    paused = false;
    const now = performance.now();
    for (const timer of timers.values()) {
        timer.due = now + timer.remaining;
        timer.real = realSet(timer.fn, timer.remaining);
    }
    Ticker.shared.start();
}

/** A timer of the design tool itself: it runs even while the game is paused. */
export function toolTimeout(fn: () => void, ms: number): void {
    realSet(fn, ms);
}
