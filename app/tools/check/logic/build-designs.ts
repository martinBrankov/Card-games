/** Designs for the building games' simulations, written as beams between points: `[x1, y1, x2, y2, material]`. */
import { addBeam, beamEnd, emptyBlueprint, jointAt, type Blueprint } from '../../../src/game/build-kit/blueprint';
import type { MaterialId } from '../../../src/game/build-kit/materials';
import type { Vec } from '../../../src/game/physics/vec';

export type BeamSpec = [number, number, number, number, MaterialId];

/** A blueprint from beam specs (joints found or made at the points); throws when a beam cannot be placed. */
export function design(anchors: readonly Vec[], beams: readonly BeamSpec[]): Blueprint {
    let bp = emptyBlueprint(anchors);
    for (const [x1, y1, x2, y2, m] of beams) {
        let from = jointAt(bp, { x: x1, y: y1 }, 0.5);
        if (!from) {
            // a free end: start from the other end instead
            const other = jointAt(bp, { x: x2, y: y2 }, 0.5);
            if (!other) throw new Error(`beam ${x1},${y1} → ${x2},${y2}: neither end is a joint yet`);
            const end = beamEnd(bp, other, { x: x1, y: y1 }, m, () => true);
            if (!end.ok || end.x !== x1 || end.y !== y1) throw new Error(`beam ${x2},${y2} → ${x1},${y1} (${m}) cannot be placed`);
            bp = addBeam(bp, other, end, m);
            continue;
        }
        const end = beamEnd(bp, from, { x: x2, y: y2 }, m, () => true);
        if (!end.ok || end.x !== x2 || end.y !== y2) throw new Error(`beam ${x1},${y1} → ${x2},${y2} (${m}) cannot be placed`);
        bp = addBeam(bp, from, end, m);
    }
    return bp;
}

/** A chain of beams through points. */
export function chain(points: [number, number][], m: MaterialId): BeamSpec[] {
    return points.slice(1).map(([x, y], i) => [points[i][0], points[i][1], x, y, m]);
}

/** A Warren truss: a deck from x0 to x1 (step) at `deckY`, the other chord at `chordY` between, zigzag diagonals. */
export function warren(x0: number, x1: number, step: number, deckY: number, chordY: number, deck: MaterialId, web: MaterialId, chord: MaterialId = web): BeamSpec[] {
    const beams: BeamSpec[] = [];
    const deckX: number[] = [];
    for (let x = x0; x <= x1; x += step) deckX.push(x);
    beams.push(...chain(deckX.map((x) => [x, deckY]), deck));
    const mids = deckX.slice(1).map((x) => x - step / 2);
    mids.forEach((x, i) => {
        beams.push([deckX[i], deckY, x, chordY, web], [x, chordY, deckX[i + 1], deckY, web]);
        if (i > 0) beams.push([mids[i - 1], chordY, x, chordY, chord]);
    });
    return beams;
}

/**
 * A braced tower: columns at `xs` from row to row (`rows`: y values going up, the ground below the first);
 * a column with an anchor (`anchored`) stands on the ground, the others start on diagonals from their
 * neighbours; every panel has a beam across, posts and one diagonal (alternating); an optional apex above
 * the middle.
 */
export function tower(ground: number, anchored: number[], xs: number[], rows: number[], m: MaterialId, apex: number | null = null): BeamSpec[] {
    const beams: BeamSpec[] = [];
    const first = rows[0];
    for (const x of xs) if (anchored.includes(x)) beams.push([x, ground, x, first, m]);
    for (let i = 0; i + 1 < xs.length; i++) {
        const [a, b] = [xs[i], xs[i + 1]];
        if (anchored.includes(a)) beams.push([a, ground, b, first, m]);
        else if (anchored.includes(b)) beams.push([b, ground, a, first, m]);
    }
    rows.forEach((y, k) => {
        if (k > 0) for (const x of xs) beams.push([x, rows[k - 1], x, y, m]);
        for (let i = 0; i + 1 < xs.length; i++) beams.push([xs[i], y, xs[i + 1], y, m]);
        if (k === 0) return;
        const below = rows[k - 1];
        for (let i = 0; i + 1 < xs.length; i++) beams.push((i + k) % 2 ? [xs[i], below, xs[i + 1], y, m] : [xs[i + 1], below, xs[i], y, m]);
    });
    if (apex !== null) {
        const top = rows[rows.length - 1];
        const mid = (xs[0] + xs[xs.length - 1]) / 2;
        const near = xs.filter((x) => Math.abs(x - mid) <= 40);
        for (const x of near.length ? near : xs) beams.push([x, top, mid, apex, m]);
    }
    return beams;
}
