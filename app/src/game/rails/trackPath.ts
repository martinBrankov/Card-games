import type { Vec } from '../physics/vec';
import type { Side } from './rules';

const SIDE_AT: Record<Side, Vec> = { 0: { x: 0.5, y: 0 }, 1: { x: 1, y: 0.5 }, 2: { x: 0.5, y: 1 }, 3: { x: 0, y: 0.5 } };

// The curved rails are a quarter circle around the north-east corner.
const CURVE = Array.from({ length: 17 }, (_, i) => {
    const angle = i * Math.PI / 32;
    return [1 - 0.5 * Math.cos(angle), 0.5 * Math.sin(angle)];
});

/** Ordered unit-square waypoints shared by the golden trace and the locomotive. */
export function across(a: Side, b: Side): Vec[] {
    if ((a + 2) % 4 === b) return [SIDE_AT[a], SIDE_AT[b]];
    const clockwise = (a + 1) % 4 === b;
    const turns = clockwise ? a : b;
    const points = CURVE.map(([x, y]) => {
        for (let i = 0; i < turns; i++) [x, y] = [1 - y, x];
        return { x, y };
    });
    return clockwise ? points : points.reverse();
}

/** Follow the route by distance, keeping trailing cars at the platform until departure. */
export function alongTrack(path: Vec[], distance: number) {
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const length = Math.hypot(dx, dy);
        if (!length) continue;
        if (distance <= length || i === path.length - 1) {
            const t = Math.max(0, Math.min(1, distance / length));
            return { x: a.x + dx * t, y: a.y + dy * t, angle: Math.atan2(dy, dx) };
        }
        distance -= length;
    }
    throw new Error('Empty train route');
}
