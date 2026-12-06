/** Shared helpers of the lobby's effects. */

/** The person asked the system for less motion: effects stay still (CSS does the same with its media query). */
export function reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Clamps `v` to [min, max]. */
export function clamp(v: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, v));
}
