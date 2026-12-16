/** A die seen from above. Screen x points right, y down, z towards the viewer. */
interface Axis {
    x: number;
    y: number;
    z: number;
}

// Positive x, y, z faces for each result. Keep the same handedness on every roll.
const ORIENTATIONS = [[3, 2, 1], [1, 3, 2], [2, 1, 3], [1, 2, 4], [3, 1, 5], [2, 3, 6]];

/** Opposite faces add up to seven. The last positive axis faces the camera at rest. */
export function faceValues(result: number): number[] {
    return ORIENTATIONS[result - 1].flatMap((n) => [n, 7 - n]);
}

/** Columns of Rz · Ry · Rx. Projecting each face along z gives an affine Pixi transform. */
function axes(pitch: number, yaw: number, spin: number): Axis[] {
    const a = Math.cos(pitch), b = Math.sin(pitch);
    const c = Math.cos(yaw), d = Math.sin(yaw);
    const e = Math.cos(spin), f = Math.sin(spin);
    return [
        { x: e * c, y: f * c, z: -d },
        { x: e * d * b - f * a, y: f * d * b + e * a, z: c * b },
        { x: e * d * a + f * b, y: f * d * a - e * b, z: c * a },
    ];
}

const arc = (t: number) => 4 * t * (1 - t);

/** Ballistic flight and two shorter rebounds. Distances are in die widths. */
export function diePose(progress: number, index: number, count: number, variation: number) {
    const side = index % 2 ? 1 : -1;
    const t = Math.min(1, progress * (1 + 0.06 * variation));
    const remaining = 1 - t;
    const height = t < 0.58 ? arc(t / 0.58) * (1.04 + 0.22 * variation)
        : t < 0.85 ? 0.24 * arc((t - 0.58) / 0.27)
        : 0.055 * arc((1 - t) / 0.15);
    const offset = index - (count - 1) / 2;
    const travel = remaining * (1 - 0.55 * t);
    const turn = remaining * remaining;
    const rock = Math.sin(remaining * Math.PI * 8) * remaining * 0.48;
    return {
        x: -(count > 2 ? 0.49 : 0.78) * travel + offset * (count === 4 ? 0.11 : 0.19) * Math.sin(Math.PI * t),
        y: (count === 1 ? 0.12 : 0.54 + side * 0.11) * travel,
        height,
        axes: axes(
            0.21 + (8 + 2 * variation) * turn + rock,
            side * (0.15 + (4 + 3 * variation) * turn),
            side * (0.10 + 2.4 * travel),
        ),
    };
}
