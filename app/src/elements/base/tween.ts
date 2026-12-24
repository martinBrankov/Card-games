import { Ticker } from 'pixi.js';

export type Easing = (t: number) => number;

export const ease = {
    linear: (t: number) => t,
    inQuad: (t: number) => t * t,
    outQuad: (t: number) => t * (2 - t),
    inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
    outBack: (t: number) => {
        const c = 1.70158;
        return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
    },
} satisfies Record<string, Easing>;

/** Keys of T whose values are numbers (x, y, alpha, rotation…). */
type NumericKeys<T> = { [K in keyof T]-?: T[K] extends number ? K : never }[keyof T];

export interface TweenHandle {
    /** Resolves when the tween finishes (or is stopped). */
    done: Promise<void>;
    stop(): void;
}

/**
 * Tiny numeric tween on the shared Pixi ticker.
 *
 * ```ts
 * await tween(card.scale, { x: 0 }, 120).done;
 * ```
 */
export function tween<T extends object>(
    target: T,
    to: Partial<Pick<T, NumericKeys<T>>>,
    duration: number,
    easing: Easing = ease.outQuad,
    /** Called after every frame's update. */
    onUpdate?: () => void,
): TweenHandle {
    // Nothing to move: a chain of animations went on after its part was destroyed.
    if (!target || (target as { destroyed?: boolean }).destroyed) return { done: Promise.resolve(), stop() {} };
    const keys = Object.keys(to) as NumericKeys<T>[];
    const from = keys.map((k) => target[k] as number);
    let elapsed = 0;
    let finish!: () => void;
    const done = new Promise<void>((r) => (finish = r));

    const step = (ticker: Ticker) => {
        // Target (or its owner) was destroyed mid-animation → just stop
        if ((target as { destroyed?: boolean }).destroyed) return stop();
        elapsed += ticker.deltaMS;
        const t = duration <= 0 ? 1 : Math.min(1, elapsed / duration);
        const k = easing(t);
        try {
            keys.forEach((key, i) => {
                (target as Record<NumericKeys<T>, number>)[key] = from[i] + ((to[key] as number) - from[i]) * k;
            });
            onUpdate?.();
        } catch {
            return stop(); // e.g. the point of a destroyed container
        }
        if (t >= 1) stop();
    };

    const stop = () => {
        Ticker.shared.remove(step);
        finish();
    };

    Ticker.shared.add(step);
    return { done, stop };
}
