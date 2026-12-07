/**
 * Shapes and contacts of the 2D physics (`World`): which pairs touch, along which normal, at which points.
 *
 * Shapes are centred on their body: a circle, a box (width × height, turned by the body's angle) and a
 * capsule (a segment of `length` along the body's x axis with round ends of `radius` – walls, rails,
 * flippers). Pairs: circle–circle, circle–box, circle–capsule, box–box (separating axes + clipping, up to
 * two points, like Box2D). Capsule–box and capsule–capsule are not needed by the games and never touch.
 * Pure functions; units are the game's pixels, y points down.
 */
import { closestOnSegment, dot, normalize, rotate, sub, type Vec } from './vec';

export type Shape = { type: 'circle'; radius: number } | { type: 'box'; width: number; height: number } | { type: 'capsule'; length: number; radius: number };

/** What the collision needs of a body: where it is and how it is turned. */
export interface Placed {
    x: number;
    y: number;
    angle: number;
    shape: Shape;
}

export interface ManifoldPoint {
    /** World point between the two surfaces. */
    p: Vec;
    /** Negative = overlap, px. */
    separation: number;
    /** Which features touch (keeps the impulse of a point from one step to the next). */
    id: number;
}

/** Contact of a pair: `normal` points from the first shape to the second. */
export interface Manifold {
    normal: Vec;
    points: ManifoldPoint[];
}

/** Shapes closer than this already count as touching (keeps resting contacts from flickering), px. */
export const CONTACT_MARGIN = 0.5;

/** The ends of a capsule, in the world. */
export function capsuleEnds(body: Placed & { shape: { type: 'capsule' } }): [Vec, Vec] {
    const half = rotate({ x: body.shape.length / 2, y: 0 }, body.angle);
    return [
        { x: body.x - half.x, y: body.y - half.y },
        { x: body.x + half.x, y: body.y + half.y },
    ];
}

/** The four corners of a box in the world, clockwise on screen from the top left. */
export function boxCorners(body: Placed & { shape: { type: 'box' } }): Vec[] {
    const hw = body.shape.width / 2;
    const hh = body.shape.height / 2;
    return [
        { x: -hw, y: -hh },
        { x: hw, y: -hh },
        { x: hw, y: hh },
        { x: -hw, y: hh },
    ].map((v) => {
        const r = rotate(v, body.angle);
        return { x: body.x + r.x, y: body.y + r.y };
    });
}

/** Radius of a circle around the shape (for the quick test before the exact one). */
export function boundingRadius(shape: Shape): number {
    if (shape.type === 'circle') return shape.radius;
    if (shape.type === 'box') return Math.hypot(shape.width, shape.height) / 2;
    return shape.length / 2 + shape.radius;
}

/** The contact of two shapes, or null when they are apart (or a pair that never touches). */
export function collide(a: Placed, b: Placed): Manifold | null {
    const ta = a.shape.type;
    const tb = b.shape.type;
    if (ta === 'circle' && tb === 'circle') return circles(a, b);
    if (ta === 'circle' && tb === 'box') return circleBox(a, b);
    if (ta === 'box' && tb === 'circle') return flip(circleBox(b, a));
    if (ta === 'circle' && tb === 'capsule') return circleCapsule(a, b);
    if (ta === 'capsule' && tb === 'circle') return flip(circleCapsule(b, a));
    if (ta === 'box' && tb === 'box') return boxes(a, b);
    return null;
}

function flip(m: Manifold | null): Manifold | null {
    return m && { normal: { x: -m.normal.x, y: -m.normal.y }, points: m.points };
}

function radius(p: Placed): number {
    return p.shape.type === 'box' ? 0 : p.shape.radius;
}

/** Two round things (centres + radii) → the contact, normal from the first to the second. */
function rounds(ca: Vec, ra: number, cb: Vec, rb: number): Manifold | null {
    const d = sub(cb, ca);
    const dist = Math.hypot(d.x, d.y);
    const separation = dist - ra - rb;
    if (separation > CONTACT_MARGIN) return null;
    const normal = dist > 1e-9 ? { x: d.x / dist, y: d.y / dist } : { x: 0, y: 1 };
    const reach = ra + separation / 2;
    return { normal, points: [{ p: { x: ca.x + normal.x * reach, y: ca.y + normal.y * reach }, separation, id: 0 }] };
}

function circles(a: Placed, b: Placed): Manifold | null {
    return rounds(a, radius(a), b, radius(b));
}

function circleCapsule(circle: Placed, capsule: Placed): Manifold | null {
    const [p1, p2] = capsuleEnds(capsule as Placed & { shape: { type: 'capsule' } });
    const q = closestOnSegment(circle, p1, p2);
    return rounds(circle, radius(circle), q, radius(capsule));
}

/** A circle against a box: normal from the circle to the box. */
function circleBox(circle: Placed, box: Placed): Manifold | null {
    const { width, height } = box.shape as { width: number; height: number };
    const hw = width / 2;
    const hh = height / 2;
    const r = radius(circle);
    const local = rotate(sub(circle, box), -box.angle);
    const inside = Math.abs(local.x) <= hw && Math.abs(local.y) <= hh;
    let normalLocal: Vec;
    let separation: number;
    let surface: Vec;
    if (inside) {
        // the centre is in the box: out through the nearest face
        const dx = hw - Math.abs(local.x);
        const dy = hh - Math.abs(local.y);
        if (dx < dy) {
            normalLocal = { x: Math.sign(local.x) || 1, y: 0 };
            separation = -dx - r;
            surface = { x: normalLocal.x * hw, y: local.y };
        } else {
            normalLocal = { x: 0, y: Math.sign(local.y) || 1 };
            separation = -dy - r;
            surface = { x: local.x, y: normalLocal.y * hh };
        }
    } else {
        surface = { x: Math.max(-hw, Math.min(hw, local.x)), y: Math.max(-hh, Math.min(hh, local.y)) };
        const d = sub(local, surface);
        const dist = Math.hypot(d.x, d.y);
        separation = dist - r;
        if (separation > CONTACT_MARGIN) return null;
        normalLocal = { x: d.x / dist, y: d.y / dist };
    }
    // box → circle in the world; the contact asks circle → box
    const n = rotate(normalLocal, box.angle);
    const s = rotate(surface, box.angle);
    const p = { x: box.x + s.x + n.x * (separation / 2), y: box.y + s.y + n.y * (separation / 2) };
    return { normal: { x: -n.x, y: -n.y }, points: [{ p, separation, id: 0 }] };
}

/** Outward normal of the edge from `a` to `b` of a box (corners clockwise on screen). */
function edgeNormal(a: Vec, b: Vec): Vec {
    return normalize({ x: b.y - a.y, y: -(b.x - a.x) });
}

/** The edge of `poly` along which `other` is farthest out, and how far (negative = overlap). */
function maxSeparation(poly: Vec[], other: Vec[]): { separation: number; edge: number } {
    let best = { separation: -Infinity, edge: 0 };
    for (let i = 0; i < poly.length; i++) {
        const n = edgeNormal(poly[i], poly[(i + 1) % poly.length]);
        let least = Infinity;
        for (const v of other) least = Math.min(least, dot(n, sub(v, poly[i])));
        if (least > best.separation) best = { separation: least, edge: i };
    }
    return best;
}

/** Keeps the part of segment [p0, p1] where dot(normal, p) ≤ offset. */
function clip(points: { p: Vec; id: number }[], normal: Vec, offset: number): { p: Vec; id: number }[] {
    const [a, b] = points;
    const da = dot(normal, a.p) - offset;
    const db = dot(normal, b.p) - offset;
    const out: { p: Vec; id: number }[] = [];
    if (da <= 0) out.push(a);
    if (db <= 0) out.push(b);
    if (da * db < 0) {
        const t = da / (da - db);
        out.push({ p: { x: a.p.x + (b.p.x - a.p.x) * t, y: a.p.y + (b.p.y - a.p.y) * t }, id: da > 0 ? a.id : b.id });
    }
    return out;
}

/** Two boxes: separating axes, then the incident edge clipped to the reference face (up to two points). */
function boxes(a: Placed, b: Placed): Manifold | null {
    const va = boxCorners(a as Placed & { shape: { type: 'box' } });
    const vb = boxCorners(b as Placed & { shape: { type: 'box' } });
    const sa = maxSeparation(va, vb);
    if (sa.separation > CONTACT_MARGIN) return null;
    const sb = maxSeparation(vb, va);
    if (sb.separation > CONTACT_MARGIN) return null;
    const flipped = sb.separation > sa.separation + 0.05;
    const ref = flipped ? vb : va;
    const inc = flipped ? va : vb;
    const edge = flipped ? sb.edge : sa.edge;
    const v1 = ref[edge];
    const v2 = ref[(edge + 1) % 4];
    const n = edgeNormal(v1, v2);
    // the incident edge: the one of the other box facing the reference face the most
    let k = 0;
    let least = Infinity;
    for (let i = 0; i < 4; i++) {
        const d = dot(n, edgeNormal(inc[i], inc[(i + 1) % 4]));
        if (d < least) {
            least = d;
            k = i;
        }
    }
    const tangent = normalize(sub(v2, v1));
    let points = [
        { p: inc[k], id: (edge << 4) | k },
        { p: inc[(k + 1) % 4], id: (edge << 4) | ((k + 1) % 4) },
    ];
    points = clip(points, { x: -tangent.x, y: -tangent.y }, -dot(tangent, v1));
    if (points.length < 2) return null;
    points = clip(points, tangent, dot(tangent, v2));
    if (points.length < 2) return null;
    const manifold: ManifoldPoint[] = [];
    for (const { p, id } of points) {
        const separation = dot(n, sub(p, v1));
        if (separation > CONTACT_MARGIN) continue;
        manifold.push({ p: { x: p.x - n.x * (separation / 2), y: p.y - n.y * (separation / 2) }, separation, id: id | (flipped ? 0x100 : 0) });
    }
    if (!manifold.length) return null;
    return { normal: flipped ? { x: -n.x, y: -n.y } : n, points: manifold };
}

/** Whether a point lies inside a shape (taps on bodies). */
export function containsPoint(body: Placed, p: Vec): boolean {
    const s = body.shape;
    if (s.type === 'circle') return Math.hypot(p.x - body.x, p.y - body.y) <= s.radius;
    if (s.type === 'capsule') {
        const [p1, p2] = capsuleEnds(body as Placed & { shape: { type: 'capsule' } });
        const q = closestOnSegment(p, p1, p2);
        return Math.hypot(p.x - q.x, p.y - q.y) <= s.radius;
    }
    const local = rotate(sub(p, body), -body.angle);
    return Math.abs(local.x) <= s.width / 2 && Math.abs(local.y) <= s.height / 2;
}
