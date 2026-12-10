/**
 * The dressing of a building game's field (pure): the floor reaching on past the field's edges – shown in the
 * field's bleed, where it melts into the landscape – and the pictures standing on it (tufts, bushes, stones,
 * piles), spread along the edges that face up, the same each time for a level. Martin: the parts of the
 * building games must not end in a hard edge against the background.
 */
import type { FieldBleed, FieldDecor, FieldPoint } from '../../components';

/** The field of a building game, px (= the structure's units). */
export const BUILD_FIELD = { width: 360, height: 440 };
/** How far a building game's field shows its world around itself, fading out (`PhysicsField.bleed`), px. */
export const BUILD_BLEED: FieldBleed = { x: 72, top: 16, bottom: 460, fade: 40 };
/** How far the player may zoom into a field where things are built or placed, × (`PhysicsField.zoom`). */
export const BUILD_ZOOM = 3;
/** Floor outside its bounds is pushed this much further out (beyond the bleed: its end is never seen), px. */
const FAR = { x: 160, y: 700 };

/** The edges of the floor: points at or past them are pushed further out. */
export interface FloorBounds {
    left: number;
    right: number;
    bottom: number;
}

/** A kind of standing picture: its variants, how wide (from–to, px), how far apart along an edge. */
export interface DecorKind {
    pictures: (string | null)[];
    width: [number, number];
    /** About this far apart, px (scatter only). */
    every?: number;
    /** The foot this far into the floor, px. */
    sink?: number;
    depth?: FieldDecor['depth'];
    alpha?: number;
}

/** Where pictures may stand: between `from` and `to` (x), outside the `keepOut` ranges. */
export interface DecorSpan {
    from: number;
    to: number;
    keepOut?: [number, number][];
}

type Edge = [FieldPoint, FieldPoint];

/** The polygon with every point on or past its bounds pushed further out (left, right, down). */
export function reach(points: readonly FieldPoint[], bounds: FloorBounds): FieldPoint[] {
    return points.map((p) => ({
        x: p.x <= bounds.left ? p.x - FAR.x : p.x >= bounds.right ? p.x + FAR.x : p.x,
        y: p.y >= bounds.bottom ? p.y + FAR.y : p.y,
    }));
}

/** The edges of a polygon whose outside faces up (its top), each from left to right. */
export function topEdges(points: readonly FieldPoint[]): Edge[] {
    let area2 = 0;
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        area2 += a.x * b.y - b.x * a.y;
    }
    const turn = area2 > 0 ? 1 : -1;
    const edges: Edge[] = [];
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < 2 || (turn * -(b.x - a.x)) / length >= -0.6) continue;
        edges.push(a.x <= b.x ? [a, b] : [b, a]);
    }
    return edges;
}

/** A small seeded random generator (mulberry32): the same dressing every time for a level. */
export function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function allowed(x: number, span: DecorSpan): boolean {
    return x >= span.from && x <= span.to && !(span.keepOut ?? []).some(([a, b]) => x >= a && x <= b);
}

function one(kind: DecorKind, pictures: string[], at: FieldPoint, slope: number, random: () => number): FieldDecor {
    return {
        picture: pictures[Math.floor(random() * pictures.length)],
        x: at.x,
        y: at.y + (kind.sink ?? 0),
        width: kind.width[0] + random() * (kind.width[1] - kind.width[0]),
        depth: kind.depth,
        mirror: random() < 0.5,
        alpha: kind.alpha,
        angle: slope * 0.6,
    };
}

/** Pictures of a kind along the edges, about every `kind.every` px (none when it has no pictures). */
export function scatter(edges: readonly Edge[], kind: DecorKind, seed: number, span: DecorSpan): FieldDecor[] {
    const pictures = kind.pictures.filter((p): p is string => !!p);
    if (!pictures.length) return [];
    const random = seeded(seed);
    const every = kind.every ?? 60;
    const out: FieldDecor[] = [];
    for (const [a, b] of edges) {
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const slope = Math.atan2(b.y - a.y, b.x - a.x);
        for (let d = random() * every; d < length; d += every * (0.7 + random() * 0.6)) {
            const at = { x: a.x + ((b.x - a.x) * d) / length, y: a.y + ((b.y - a.y) * d) / length };
            if (allowed(at.x, span)) out.push(one(kind, pictures, at, slope, random));
        }
    }
    return out;
}

/** A picture of a kind at each end of an edge where the floor falls away (a bush on a cliff's brink), a little inwards. */
export function brinks(edges: readonly Edge[], kind: DecorKind, seed: number, span: DecorSpan): FieldDecor[] {
    const pictures = kind.pictures.filter((p): p is string => !!p);
    if (!pictures.length) return [];
    const random = seeded(seed);
    const joined = (p: FieldPoint) => edges.filter(([a, b]) => (a.x === p.x && a.y === p.y) || (b.x === p.x && b.y === p.y)).length > 1;
    const out: FieldDecor[] = [];
    for (const [a, b] of edges) {
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const inward = Math.min(length / 2, kind.width[1] * 0.4);
        const slope = Math.atan2(b.y - a.y, b.x - a.x);
        for (const [end, other] of [[a, b], [b, a]] as const) {
            if (joined(end) || !allowed(end.x, span)) continue;
            const at = { x: end.x + ((other.x - end.x) * inward) / length, y: end.y + ((other.y - end.y) * inward) / length };
            out.push(one(kind, pictures, at, slope, random));
        }
    }
    return out;
}

/** Pictures at the given x on the edges (a pile beside the foundation), each standing on the edge below it. */
export function standing(edges: readonly Edge[], kind: DecorKind, xs: readonly number[], seed: number): FieldDecor[] {
    const pictures = kind.pictures.filter((p): p is string => !!p);
    if (!pictures.length) return [];
    const random = seeded(seed);
    const out: FieldDecor[] = [];
    for (const x of xs) {
        const edge = edges.find(([a, b]) => x >= a.x && x <= b.x);
        if (!edge) continue;
        const [a, b] = edge;
        const t = b.x === a.x ? 0 : (x - a.x) / (b.x - a.x);
        out.push(one(kind, pictures, { x, y: a.y + (b.y - a.y) * t }, Math.atan2(b.y - a.y, b.x - a.x), random));
    }
    return out;
}
