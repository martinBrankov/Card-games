/** 2D vectors as plain `{ x, y }` objects and the few operations the physics needs. */

export interface Vec {
    x: number;
    y: number;
}

export const vec = (x = 0, y = 0): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, s: number): Vec => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
/** z of the 3D cross product a × b. */
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;
/** w × r for a rotation speed w (rad/s) and an arm r: the speed of the arm's end. */
export const crossSV = (w: number, r: Vec): Vec => ({ x: -w * r.y, y: w * r.x });
export const length = (a: Vec): number => Math.hypot(a.x, a.y);
export const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
export const normalize = (a: Vec): Vec => {
    const l = Math.hypot(a.x, a.y);
    return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
};
/** `a` turned by `angle` (radians, clockwise on screen: y points down). */
export const rotate = (a: Vec, angle: number): Vec => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
};
/** The point of segment a–b nearest to p. */
export function closestOnSegment(p: Vec, a: Vec, b: Vec): Vec {
    const ab = sub(b, a);
    const l2 = dot(ab, ab);
    const t = l2 > 1e-12 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
    return { x: a.x + ab.x * t, y: a.y + ab.y * t };
}
