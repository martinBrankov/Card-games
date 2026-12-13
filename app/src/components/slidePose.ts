/** Simulation time keeps the pose stable across pauses, replays and renderer changes. */
export function slidePose(elapsed: number, left: number) {
    const u = Math.max(0, Math.min(1, elapsed / 0.105, left / 0.14));
    return u * u * (3 - 2 * u);
}
