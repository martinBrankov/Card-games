/** Shared helpers of the lobby's effects. */

/** The person asked the system for less motion: effects stay still (CSS does the same with its media query). */
export function reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type TransitionDocument = Document & { startViewTransition?: (update: () => void) => unknown };

/**
 * Runs `update` inside a View Transition when the browser has them (Chrome / Android, Safari 18):
 * every banner with a `view-transition-name` glides from its old place to its new one. Elsewhere,
 * and with reduced motion, it simply runs `update`.
 */
export function withViewTransition(update: () => void): void {
    const doc = document as TransitionDocument;
    if (typeof doc.startViewTransition === 'function' && !reducedMotion()) doc.startViewTransition(update);
    else update();
}

/** Clamps `v` to [min, max]. */
export function clamp(v: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, v));
}
