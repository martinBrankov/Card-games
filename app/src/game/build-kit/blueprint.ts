/**
 * The player's design in the building games (pure): joints on a grid – the level's anchors and the ones the
 * player adds – and beams of a material between two joints. A beam is drawn from a joint; its other end
 * snaps to a joint near the finger or to the grid, never longer than its material allows.
 */
import type { Vec } from '../physics/vec';
import { MATERIALS, type MaterialId } from './materials';

export interface Joint {
    id: number;
    x: number;
    y: number;
    /** Fixed in the rock (the level's), never removed. */
    anchor: boolean;
}

export interface Beam {
    id: number;
    a: number;
    b: number;
    material: MaterialId;
}

export interface Blueprint {
    joints: Joint[];
    beams: Beam[];
    next: number;
}

/** Joints sit on this grid, px. */
export const GRID = 20;
/** A press this close to a joint takes it, px. */
export const REACH = 18;

/** Where a drag from a joint would end. */
export interface BeamEnd {
    x: number;
    y: number;
    /** The joint it ends on (an existing one), or null = a new joint there. */
    joint: Joint | null;
    ok: boolean;
}

export function emptyBlueprint(anchors: readonly Vec[]): Blueprint {
    return { joints: anchors.map((a, i) => ({ id: i + 1, x: a.x, y: a.y, anchor: true })), beams: [], next: anchors.length + 1 };
}

export const snap = (p: Vec): Vec => ({ x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID });

export function jointById(bp: Blueprint, id: number): Joint {
    const joint = bp.joints.find((j) => j.id === id);
    if (!joint) throw new Error(`no joint ${id}`);
    return joint;
}

/** The joint nearest `p` within `reach`, or null. */
export function jointAt(bp: Blueprint, p: Vec, reach = REACH): Joint | null {
    let best: Joint | null = null;
    let bestD = reach;
    for (const j of bp.joints) {
        const d = Math.hypot(j.x - p.x, j.y - p.y);
        if (d <= bestD) {
            best = j;
            bestD = d;
        }
    }
    return best;
}

/** The beam nearest `p` within `reach` (measured to its line), or null. */
export function beamAt(bp: Blueprint, p: Vec, reach = 10): Beam | null {
    let best: Beam | null = null;
    let bestD = reach;
    for (const beam of bp.beams) {
        const a = jointById(bp, beam.a);
        const b = jointById(bp, beam.b);
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey)));
        const d = Math.hypot(a.x + ex * t - p.x, a.y + ey * t - p.y);
        if (d <= bestD) {
            best = beam;
            bestD = d;
        }
    }
    return best;
}

export function beamLength(bp: Blueprint, beam: Beam): number {
    const a = jointById(bp, beam.a);
    const b = jointById(bp, beam.b);
    return Math.hypot(b.x - a.x, b.y - a.y);
}

/** What the design costs, лв. */
export function costOf(bp: Blueprint): number {
    return Math.round(bp.beams.reduce((sum, beam) => sum + beamLength(bp, beam) * MATERIALS[beam.material].cost, 0));
}

const joined = (bp: Blueprint, a: number, b: number) => bp.beams.some((beam) => (beam.a === a && beam.b === b) || (beam.a === b && beam.b === a));

/**
 * Where a beam of `material` drawn from `from` towards the finger at `p` ends: a joint near the finger
 * (when within reach of the material), else the grid point nearest to the finger – pulled back to the
 * longest beam the material allows. Not ok: too short, already joined, or where nothing may stand (`free`).
 */
export function beamEnd(bp: Blueprint, from: Joint, p: Vec, material: MaterialId, free: (q: Vec) => boolean): BeamEnd {
    const max = MATERIALS[material].maxLength;
    const near = jointAt(bp, p);
    if (near && near !== from && Math.hypot(near.x - from.x, near.y - from.y) <= max + 0.5) return { x: near.x, y: near.y, joint: near, ok: !joined(bp, from.id, near.id) };
    let tx = p.x;
    let ty = p.y;
    const d = Math.hypot(tx - from.x, ty - from.y);
    if (d > max) {
        tx = from.x + ((tx - from.x) / d) * max;
        ty = from.y + ((ty - from.y) / d) * max;
    }
    // the grid point nearest the (pulled back) finger that is within reach of the material
    let best: Vec | null = null;
    let bestD = Infinity;
    const c = snap({ x: tx, y: ty });
    for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++) {
            const q = { x: c.x + dx * GRID, y: c.y + dy * GRID };
            if (Math.hypot(q.x - from.x, q.y - from.y) > max + 0.5) continue;
            const dd = Math.hypot(q.x - tx, q.y - ty);
            if (dd < bestD) {
                best = q;
                bestD = dd;
            }
        }
    if (!best) return { x: from.x, y: from.y, joint: null, ok: false };
    const existing = bp.joints.find((j) => j.x === best.x && j.y === best.y) ?? null;
    const length = Math.hypot(best.x - from.x, best.y - from.y);
    const ok = length >= GRID * 0.9 && (existing ? existing !== from && !joined(bp, from.id, existing.id) : free(best));
    return { x: best.x, y: best.y, joint: existing, ok };
}

/** The design with a new beam from `from` to `end` (a new joint there when needed). */
export function addBeam(bp: Blueprint, from: Joint, end: BeamEnd, material: MaterialId): Blueprint {
    if (!end.ok) return bp;
    let next = bp.next;
    const joints = [...bp.joints];
    let to = end.joint;
    if (!to) {
        to = { id: next++, x: end.x, y: end.y, anchor: false };
        joints.push(to);
    }
    return { joints, beams: [...bp.beams, { id: next++, a: from.id, b: to.id, material }], next };
}

/** The design without a beam; joints left without beams go too (anchors stay). */
export function removeBeam(bp: Blueprint, beam: Beam): Blueprint {
    const beams = bp.beams.filter((b) => b.id !== beam.id);
    const used = new Set(beams.flatMap((b) => [b.a, b.b]));
    return { joints: bp.joints.filter((j) => j.anchor || used.has(j.id)), beams, next: bp.next };
}

/** A design from saved data, if it still fits the level's anchors (else empty). */
export function restoreBlueprint(saved: unknown, anchors: readonly Vec[]): Blueprint {
    const empty = emptyBlueprint(anchors);
    const bp = saved as Blueprint | null;
    if (!bp || !Array.isArray(bp.joints) || !Array.isArray(bp.beams) || typeof bp.next !== 'number') return empty;
    const fixed = bp.joints.filter((j) => j.anchor);
    if (fixed.length !== anchors.length || fixed.some((j, i) => j.x !== anchors[i].x || j.y !== anchors[i].y)) return empty;
    const ids = new Set(bp.joints.map((j) => j.id));
    if (bp.beams.some((b) => !ids.has(b.a) || !ids.has(b.b) || !(b.material in MATERIALS))) return empty;
    return bp;
}
