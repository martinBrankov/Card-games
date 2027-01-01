/**
 * Broken cliff walls (pure): the walls of a building level's rock that drop into a gap are made a ragged
 * line, leaning a little into the gap lower down (Martin: the chasms must not go so straight down). The
 * anchors on a wall keep it straight around them (their bolts sit on the rock), and so does the brink.
 * Every corner stays steep, so the wall keeps its ragged-face strip (`PhysicsField` trims, `side`).
 */
import type { Vec } from '../physics/vec';
import { seeded } from '../base/random';
import { BUILD_FIELD } from './dressing';

/** How far apart the corners of a broken wall are, from–to, px. */
const STEP: [number, number] = [20, 32];
/** A slow bulge in and out of the wall: how far, and how long one bulge is (from–to), px. */
const BULGE = 5;
const BULGE_LENGTH: [number, number] = [110, 160];
/** How far a corner stands out of the wall or into it on top of the bulge, px. */
const JAG = 3;
/** The wall stays straight this far below the brink and around each anchor on it, px. */
const KEEP = 10;
/** Below its last anchor a wall leans into the gap this much per px down (up to the level's `lean`). */
const LEAN = 0.14;
/** Between two corners a wall goes at most this far sideways per px down (it stays a steep face). */
const STEEP = 0.7;
/** The ragged part ends this far above the rock's bottom, px. */
const FOOT = 20;

/** How a level's walls are broken: how far they lean into the gap at most (px), and the seed of their corners. */
export interface BreakOptions {
    lean: number;
    seed: number;
}

/**
 * The rock polygon with its walls broken: every upright edge inside the field that drops to the bottom of
 * the field (and of the polygon) and is longer than a short step. Edges at or past the field's sides stay.
 */
export function broken(points: readonly Vec[], anchors: readonly Vec[], o: BreakOptions): Vec[] {
    const bottom = Math.max(...points.map((p) => p.y));
    const turn = clockwise(points) ? 1 : -1;
    const random = seeded(o.seed);
    const out: Vec[] = [];
    points.forEach((a, i) => {
        out.push(a);
        const b = points[(i + 1) % points.length];
        const wall = a.x === b.x && a.x > 4 && a.x < BUILD_FIELD.width - 4 && Math.max(a.y, b.y) === bottom && bottom >= BUILD_FIELD.height && Math.abs(b.y - a.y) > 4 * STEP[1];
        if (!wall) return;
        const down = b.y > a.y;
        const top = Math.min(a.y, b.y);
        const keep = anchors.filter((p) => Math.abs(p.x - a.x) < 1 && p.y > top && p.y < bottom).map((p) => p.y);
        const corners = wallCorners(top, bottom, keep, o.lean, random).map(([y, off]) => ({ x: a.x + turn * (down ? 1 : -1) * off, y }));
        out.push(...(down ? corners : corners.reverse()));
    });
    return out;
}

/** Whether the polygon goes round clockwise on screen (y down). */
function clockwise(points: readonly Vec[]): boolean {
    let area2 = 0;
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        area2 += a.x * b.y - b.x * a.y;
    }
    return area2 > 0;
}

/** The corners of one wall from below its brink to above its foot: [y, how far into the gap], top first. */
function wallCorners(top: number, bottom: number, keep: readonly number[], lean: number, random: () => number): [number, number][] {
    const spans = [[top, top + KEEP], ...keep.map((y) => [y - KEEP, y + KEEP])];
    const kept = (y: number) => spans.some(([a, b]) => y >= a && y <= b);
    const near = (y: number) => spans.some(([a, b]) => y > a - STEP[0] / 2 && y < b + STEP[0] / 2);
    const last = Math.max(...spans.map(([, b]) => b));
    const ys = new Set(spans.flat().filter((y) => y > top && y < bottom - FOOT));
    for (let y = top + KEEP + STEP[0] + random() * (STEP[1] - STEP[0]); y < bottom - FOOT; y += STEP[0] + random() * (STEP[1] - STEP[0])) {
        if (!near(y)) ys.add(Math.round(y));
    }
    const length = BULGE_LENGTH[0] + random() * (BULGE_LENGTH[1] - BULGE_LENGTH[0]);
    const phase = random() * 2 * Math.PI;
    const corners = [...ys]
        .sort((p, q) => p - q)
        .map((y): [number, number] => {
            if (kept(y)) return [y, 0];
            const leaning = y > last ? Math.min(lean, (y - last) * LEAN) : 0;
            return [y, leaning + BULGE * Math.sin((2 * Math.PI * (y - top)) / length + phase) + JAG * (2 * random() - 1)];
        });
    // steep between corners: limit each step from the one above, then from the one below (kept ones stay)
    const limit = (i: number, j: number) => {
        const [y, off] = corners[i];
        if (kept(y)) return;
        const room = STEEP * Math.abs(y - corners[j][0]);
        corners[i] = [y, Math.max(corners[j][1] - room, Math.min(corners[j][1] + room, off))];
    };
    for (let i = 1; i < corners.length; i++) limit(i, i - 1);
    for (let i = corners.length - 2; i >= 0; i--) limit(i, i + 1);
    return corners;
}
