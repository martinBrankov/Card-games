/**
 * Rules of „Танграм“: the seven pieces (two big triangles, a medium one, two small ones, a square and a
 * parallelogram – a 4 × 4 square cut the classic way) lie on a lattice and turn by quarter turns, so every piece
 * covers whole quarter-cells (a unit cell cut by both its diagonals into four triangles). A figure is solved when
 * the pieces cover its quarters exactly. Figures are made anew each time by joining the seven pieces edge to
 * edge (compact for the easier levels, with more arms for the hard one) – so each has a solution.
 */

export type Kind = 'big' | 'medium' | 'small' | 'square' | 'parallelogram';

/** The seven pieces, in this order everywhere. */
export const KINDS: Kind[] = ['big', 'big', 'medium', 'small', 'small', 'square', 'parallelogram'];

/** The board, in units (a big triangle's long side is 4). */
export const COLS = 12;
export const ROWS = 14;
/** The figure lies in the top rows. */
export const FIGURE_ROWS = 7;

export interface Level {
    /** The pieces' lines are drawn faintly inside the figure. */
    lines: boolean;
    /** Join pieces where they add the least edge (true) or anywhere (false). */
    compact: boolean;
    /** The figure's outline length must be within this range, units. */
    perimeter: [number, number];
}

export const LEVELS: Record<string, Level> = {
    easy: { lines: true, compact: true, perimeter: [0, 22] },
    medium: { lines: false, compact: true, perimeter: [0, 22] },
    hard: { lines: false, compact: false, perimeter: [25, 60] },
};

export type Point = [number, number];

/** Where a piece lies: quarter turns clockwise, mirrored (before turning), moved by x, y. */
export interface Placement {
    r: number;
    f: boolean;
    x: number;
    y: number;
}

const BASE: Record<Kind, Point[]> = {
    big: [[0, 0], [4, 0], [2, 2]],
    medium: [[0, 0], [2, 0], [0, 2]],
    small: [[0, 0], [2, 0], [1, 1]],
    square: [[1, 0], [2, 1], [1, 2], [0, 1]],
    parallelogram: [[0, 0], [2, 0], [3, 1], [1, 1]],
};

/** Where the pieces wait at the start (and after „Отначало“): two rows under the figure. */
export const HOME: Placement[] = [
    { r: 0, f: false, x: 0, y: 8 },
    { r: 2, f: false, x: 7, y: 10 },
    { r: 0, f: false, x: 9, y: 8 },
    { r: 0, f: false, x: 0, y: 11 },
    { r: 2, f: false, x: 4, y: 13 },
    { r: 0, f: false, x: 5, y: 11 },
    { r: 0, f: false, x: 8, y: 11 },
];

/** The piece's corners for a turn and a mirror, before moving. */
export function shapeOf(kind: Kind, r: number, f: boolean): Point[] {
    return BASE[kind].map(([x0, y0]) => {
        let x = f ? -x0 : x0;
        let y = y0;
        for (let k = 0; k < ((r % 4) + 4) % 4; k++) [x, y] = [-y, x];
        return [x, y] as Point;
    });
}

export function polygonOf(kind: Kind, p: Placement): Point[] {
    return shapeOf(kind, p.r, p.f).map(([x, y]) => [x + p.x, y + p.y] as Point);
}

export function boundsOf(points: Point[]): { minX: number; minY: number; maxX: number; maxY: number } {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

const centroid = (points: Point[]): Point => [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];

/** Quarter q of cell (i, j): 0 top, 1 right, 2 bottom, 3 left. */
const OFFSET = 64;
export const quarterKey = (i: number, j: number, q: number): number => ((j + OFFSET) * 256 + (i + OFFSET)) * 4 + q;
const fromKey = (key: number) => ({ q: key % 4, i: (Math.floor(key / 4) % 256) - OFFSET, j: Math.floor(key / 1024) - OFFSET });
const QUARTER_CENTRE: Point[] = [
    [0.5, 1 / 6],
    [5 / 6, 0.5],
    [0.5, 5 / 6],
    [1 / 6, 0.5],
];

function inside(poly: Point[], x: number, y: number): boolean {
    let sign = 0;
    for (let k = 0; k < poly.length; k++) {
        const [ax, ay] = poly[k];
        const [bx, by] = poly[(k + 1) % poly.length];
        const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
        if (Math.abs(cross) < 1e-9) return false;
        const s = Math.sign(cross);
        if (sign && s !== sign) return false;
        sign = s;
    }
    return true;
}

/** The quarter-cells a (lattice) polygon covers. */
export function quartersOf(poly: Point[]): number[] {
    const b = boundsOf(poly);
    const out: number[] = [];
    for (let j = Math.floor(b.minY); j < Math.ceil(b.maxY); j++) {
        for (let i = Math.floor(b.minX); i < Math.ceil(b.maxX); i++) {
            QUARTER_CENTRE.forEach(([cx, cy], q) => inside(poly, i + cx, j + cy) && out.push(quarterKey(i, j, q)));
        }
    }
    return out;
}

const HALF_DIAGONAL = Math.SQRT2 / 2;

/** The quarters touching a quarter along an edge, with the edge's length. */
function neighbours(key: number): [number, number][] {
    const { i, j, q } = fromKey(key);
    const across: [number, number, number][] = [
        [i, j - 1, 2],
        [i + 1, j, 3],
        [i, j + 1, 0],
        [i - 1, j, 1],
    ];
    const [ai, aj, aq] = across[q];
    return [
        [quarterKey(i, j, (q + 1) % 4), HALF_DIAGONAL],
        [quarterKey(i, j, (q + 3) % 4), HALF_DIAGONAL],
        [quarterKey(ai, aj, aq), 1],
    ];
}

/** The length of the outline of a set of quarters. */
export function perimeterOf(set: Set<number>): number {
    let length = 0;
    for (const key of set) for (const [other, l] of neighbours(key)) if (!set.has(other)) length += l;
    return length;
}

function contact(piece: number[], set: Set<number>): number {
    let length = 0;
    for (const key of piece) for (const [other, l] of neighbours(key)) if (set.has(other)) length += l;
    return length;
}

function cellBounds(set: Iterable<number>): { minI: number; minJ: number; maxI: number; maxJ: number } {
    let minI = Infinity;
    let minJ = Infinity;
    let maxI = -Infinity;
    let maxJ = -Infinity;
    for (const key of set) {
        const { i, j } = fromKey(key);
        minI = Math.min(minI, i);
        minJ = Math.min(minJ, j);
        maxI = Math.max(maxI, i);
        maxJ = Math.max(maxJ, j);
    }
    return { minI, minJ, maxI, maxJ };
}

/** No empty quarter is shut in by the figure. */
export function hasNoHoles(set: Set<number>): boolean {
    const b = cellBounds(set);
    const seen = new Set<number>();
    const start = quarterKey(b.minI - 1, b.minJ - 1, 0);
    const stack = [start];
    seen.add(start);
    while (stack.length) {
        const key = stack.pop() as number;
        for (const [other] of neighbours(key)) {
            const { i, j } = fromKey(other);
            if (seen.has(other) || set.has(other) || i < b.minI - 1 || i > b.maxI + 1 || j < b.minJ - 1 || j > b.maxJ + 1) continue;
            seen.add(other);
            stack.push(other);
        }
    }
    const empty = (b.maxI - b.minI + 3) * (b.maxJ - b.minJ + 3) * 4 - set.size;
    return seen.size === empty;
}

const randomInt = (random: () => number, lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));

/** One try at joining the seven pieces into a figure no bigger than the figure area; null when it got stuck. */
function grow(random: () => number, compact: boolean): Placement[] | null {
    const placements: Placement[] = [];
    const figure = new Set<number>();
    const order = [0, ...[1, 2, 3, 4, 5, 6].sort(() => random() - 0.5)];
    for (const index of order) {
        const kind = KINDS[index];
        if (!figure.size) {
            const p = { r: randomInt(random, 0, 3), f: false, x: 0, y: 0 };
            placements[index] = p;
            for (const key of quartersOf(polygonOf(kind, p))) figure.add(key);
            continue;
        }
        const fb = cellBounds(figure);
        const tries: { p: Placement; keys: number[]; score: number }[] = [];
        for (let attempt = 0; attempt < 500 && tries.length < (compact ? 14 : 5); attempt++) {
            const r = randomInt(random, 0, kind === 'parallelogram' ? 1 : 3);
            const f = kind === 'parallelogram' && random() < 0.5;
            const sb = boundsOf(shapeOf(kind, r, f));
            const p = { r, f, x: randomInt(random, fb.minI - sb.maxX, fb.maxI + 1 - sb.minX), y: randomInt(random, fb.minJ - sb.maxY, fb.maxJ + 1 - sb.minY) };
            const keys = quartersOf(polygonOf(kind, p));
            if (keys.some((k) => figure.has(k)) || contact(keys, figure) < 0.99) continue;
            const all = new Set([...figure, ...keys]);
            const b = cellBounds(all);
            if (b.maxI - b.minI + 1 > COLS - 5 || b.maxJ - b.minJ + 1 > FIGURE_ROWS) continue;
            tries.push({ p, keys, score: perimeterOf(all) + random() * 0.5 });
        }
        if (!tries.length) return null;
        const pick = compact ? tries.reduce((a, b) => (b.score < a.score ? b : a)) : tries[Math.floor(random() * tries.length)];
        placements[index] = pick.p;
        for (const key of pick.keys) figure.add(key);
    }
    return placements;
}

export interface Figure {
    /** One way to lay the pieces (in KINDS order). */
    solution: Placement[];
    /** The quarters the figure covers. */
    quarters: number[];
    perimeter: number;
}

/** A new figure of a level, placed in the middle of the figure area. */
export function makeFigure(level: string, random: () => number = Math.random): Figure {
    const { compact, perimeter } = LEVELS[level] ?? LEVELS.easy;
    let fallback: Figure | null = null;
    for (let attempt = 0; attempt < 400; attempt++) {
        const grown = grow(random, compact);
        if (!grown) continue;
        const set = new Set(grown.flatMap((p, i) => quartersOf(polygonOf(KINDS[i], p))));
        if (!hasNoHoles(set)) continue;
        const b = cellBounds(set);
        const dx = Math.floor((COLS - (b.maxI - b.minI + 1)) / 2) - b.minI;
        const dy = Math.floor((FIGURE_ROWS - (b.maxJ - b.minJ + 1)) / 2) - b.minJ;
        const solution = grown.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
        const quarters = solution.flatMap((p, i) => quartersOf(polygonOf(KINDS[i], p))).sort((a, c) => a - c);
        const length = perimeterOf(set);
        const figure = { solution, quarters, perimeter: length };
        if (length >= perimeter[0] && length <= perimeter[1]) return figure;
        fallback ??= figure;
    }
    return fallback ?? { solution: HOME, quarters: HOME.flatMap((p, i) => quartersOf(polygonOf(KINDS[i], p))), perimeter: 0 };
}

/** The pieces cover the figure exactly (all 64 quarters, none twice – the pieces have 64 together). */
export function solved(pieces: Placement[], quarters: number[]): boolean {
    const target = new Set(quarters);
    const covered = new Set<number>();
    for (let i = 0; i < pieces.length; i++) for (const key of quartersOf(polygonOf(KINDS[i], pieces[i]))) if (target.has(key)) covered.add(key);
    return covered.size === target.size;
}

/** The next way a tap turns a piece: a quarter turn; the parallelogram also goes through its mirror image. */
export function turned(kind: Kind, p: Placement): Placement {
    const next = kind === 'parallelogram' ? (p.r % 2 === 0 ? { r: 1, f: p.f } : { r: 0, f: !p.f }) : { r: (p.r + 1) % 4, f: p.f };
    // keep the piece where it was (its middle stays, then onto the lattice)
    const [cx, cy] = centroid(polygonOf(kind, p));
    const [sx, sy] = centroid(shapeOf(kind, next.r, next.f));
    return keepOnBoard(kind, { ...next, x: Math.round(cx - sx), y: Math.round(cy - sy) });
}

/** Moves a placement so that the whole piece is on the board. */
export function keepOnBoard(kind: Kind, p: Placement): Placement {
    const b = boundsOf(shapeOf(kind, p.r, p.f));
    return { ...p, x: Math.min(COLS - b.maxX, Math.max(-b.minX, p.x)), y: Math.min(ROWS - b.maxY, Math.max(-b.minY, p.y)) };
}

/** The same quarters (a piece in a spot of the solution). */
export const sameSpot = (a: number[], b: number[]): boolean => a.length === b.length && a.every((k) => b.includes(k));
