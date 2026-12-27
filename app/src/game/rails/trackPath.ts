import type { Vec } from '../physics/vec';
import type { Side } from './rules';

const SIDE_AT: Record<Side, Vec> = { 0: { x: 0.5, y: 0 }, 1: { x: 1, y: 0.5 }, 2: { x: 0.5, y: 1 }, 3: { x: 0, y: 0.5 } };

// Centre of the 128 px curve artwork, north to east. The bend bows out beyond a quarter circle.
const CURVE = [
    [64, 0], [62, 7], [59, 14], [56, 22], [54, 31], [53, 40], [56, 48], [60, 56], [66, 62],
    [74, 66], [82, 68], [91, 69], [100, 68], [108, 67], [115, 65], [122, 64], [128, 64],
];

/** Ordered unit-square waypoints shared by the golden trace and the locomotive. */
export function across(a: Side, b: Side): Vec[] {
    if ((a + 2) % 4 === b) return [SIDE_AT[a], SIDE_AT[b]];
    const clockwise = (a + 1) % 4 === b;
    const turns = clockwise ? a : b;
    const points = CURVE.map(([px, py]) => {
        let x = px / 128;
        let y = py / 128;
        for (let i = 0; i < turns; i++) [x, y] = [1 - y, x];
        return { x, y };
    });
    return clockwise ? points : points.reverse();
}
