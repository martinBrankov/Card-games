/**
 * Rules of „Блоков пъзел 10 × 10“: three pieces at a time are laid on a 10 × 10 board (no turning); full rows and
 * columns clear. Clearing again on the next piece grows a combo. Every new three has at least one piece that fits;
 * the game ends when none of the pieces left fits anywhere. A seeded random keeps the steps pure.
 */

export const SIZE = 10;

export type Cell = [number, number];

/** Our pieces (x right, y down). */
export const SHAPES: Record<string, Cell[]> = {
    dot: [[0, 0]],
    line2h: [[0, 0], [1, 0]],
    line2v: [[0, 0], [0, 1]],
    line3h: [[0, 0], [1, 0], [2, 0]],
    line3v: [[0, 0], [0, 1], [0, 2]],
    line4h: [[0, 0], [1, 0], [2, 0], [3, 0]],
    line4v: [[0, 0], [0, 1], [0, 2], [0, 3]],
    line5h: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
    line5v: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
    square2: [[0, 0], [1, 0], [0, 1], [1, 1]],
    square3: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
    rect2x3: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
    rect3x2: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    corner3a: [[0, 0], [1, 0], [0, 1]],
    corner3b: [[0, 0], [1, 0], [1, 1]],
    corner3c: [[1, 0], [0, 1], [1, 1]],
    corner3d: [[0, 0], [0, 1], [1, 1]],
    corner5a: [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]],
    corner5b: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
    corner5c: [[2, 0], [2, 1], [0, 2], [1, 2], [2, 2]],
    corner5d: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
    tUp: [[1, 0], [0, 1], [1, 1], [2, 1]],
    tDown: [[0, 0], [1, 0], [2, 0], [1, 1]],
    tLeft: [[1, 0], [0, 1], [1, 1], [1, 2]],
    tRight: [[0, 0], [0, 1], [1, 1], [0, 2]],
    stepH: [[1, 0], [2, 0], [0, 1], [1, 1]],
    stepV: [[0, 0], [0, 1], [1, 1], [1, 2]],
};

/** Each piece's colour index (by its kind). */
const COLOUR: Record<string, number> = {
    dot: 0, line2h: 1, line2v: 1, line3h: 2, line3v: 2, line4h: 3, line4v: 3, line5h: 4, line5v: 4, square2: 5, square3: 6, rect2x3: 7, rect3x2: 7,
    corner3a: 8, corner3b: 8, corner3c: 8, corner3d: 8, corner5a: 9, corner5b: 9, corner5c: 9, corner5d: 9, tUp: 10, tDown: 10, tLeft: 10, tRight: 10, stepH: 11, stepV: 11,
};
export const colourOf = (shape: string): number => COLOUR[shape] ?? 0;

/** How often each piece comes, by level (missing = never). */
export const LEVELS: Record<string, Record<string, number>> = {
    easy: { dot: 3, line2h: 3, line2v: 3, line3h: 3, line3v: 3, line4h: 1, line4v: 1, square2: 3, corner3a: 2, corner3b: 2, corner3c: 2, corner3d: 2, tUp: 1, tDown: 1, tLeft: 1, tRight: 1 },
    medium: {
        dot: 1, line2h: 2, line2v: 2, line3h: 2, line3v: 2, line4h: 2, line4v: 2, line5h: 1, line5v: 1, square2: 3, square3: 1, corner3a: 2, corner3b: 2, corner3c: 2, corner3d: 2,
        corner5a: 1, corner5b: 1, corner5c: 1, corner5d: 1, tUp: 1, tDown: 1, tLeft: 1, tRight: 1, stepH: 1, stepV: 1,
    },
    hard: {
        line3h: 1, line3v: 1, line4h: 2, line4v: 2, line5h: 2, line5v: 2, square2: 2, square3: 2, rect2x3: 2, rect3x2: 2, corner3a: 1, corner3b: 1, corner3c: 1, corner3d: 1,
        corner5a: 2, corner5b: 2, corner5c: 2, corner5d: 2, tUp: 1, tDown: 1, tLeft: 1, tRight: 1, stepH: 2, stepV: 2,
    },
};

/** Points for k lines cleared at once: 10, 30, 60, 100, … */
export const linePoints = (k: number): number => (10 * k * (k + 1)) / 2;
/** The most a combo multiplies by. */
export const MAX_COMBO = 5;

/** The squares a piece covers with its top-left at `cell`, or null when it does not fit. */
export function placeCells(board: number[], shape: string, cell: number): number[] | null {
    const x0 = cell % SIZE;
    const y0 = Math.floor(cell / SIZE);
    const out: number[] = [];
    for (const [x, y] of SHAPES[shape]) {
        const cx = x0 + x;
        const cy = y0 + y;
        if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE || board[cy * SIZE + cx]) return null;
        out.push(cy * SIZE + cx);
    }
    return out;
}

export const fitsAnywhere = (board: number[], shape: string): boolean => board.some((_, cell) => placeCells(board, shape, cell) !== null);

/** Lays the piece; then clears full rows and columns. */
export function lay(board: number[], shape: string, cells: number[]): { board: number[]; rows: number[]; cols: number[] } {
    const next = [...board];
    for (const c of cells) next[c] = colourOf(shape) + 1;
    const rows: number[] = [];
    const cols: number[] = [];
    for (let k = 0; k < SIZE; k++) {
        if (Array.from({ length: SIZE }, (_, i) => next[k * SIZE + i]).every(Boolean)) rows.push(k);
        if (Array.from({ length: SIZE }, (_, i) => next[i * SIZE + k]).every(Boolean)) cols.push(k);
    }
    for (const r of rows) for (let i = 0; i < SIZE; i++) next[r * SIZE + i] = 0;
    for (const c of cols) for (let i = 0; i < SIZE; i++) next[i * SIZE + c] = 0;
    return { board: next, rows, cols };
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

function pickShape(level: string, seed: number): { shape: string; seed: number } {
    const weights = Object.entries(LEVELS[level] ?? LEVELS.easy);
    const total = weights.reduce((s, [, w]) => s + w, 0);
    const r = nextRandom(seed);
    let at = r.value * total;
    for (const [shape, w] of weights) {
        at -= w;
        if (at < 0) return { shape, seed: r.seed };
    }
    return { shape: weights[weights.length - 1][0], seed: r.seed };
}

/** Three new pieces, at least one of which fits the board (when any piece of the level can). */
export function deal(board: number[], level: string, seed: number): { shapes: string[]; seed: number } {
    let s = seed;
    let shapes: string[] = [];
    for (let attempt = 0; attempt < 30; attempt++) {
        shapes = [];
        for (let k = 0; k < 3; k++) {
            const p = pickShape(level, s);
            s = p.seed;
            shapes.push(p.shape);
        }
        if (shapes.some((shape) => fitsAnywhere(board, shape))) break;
    }
    return { shapes, seed: s };
}

/**
 * How good a board is to play on: compact (few edges between empty and filled squares), no lone empty squares,
 * room left for the big pieces.
 */
export function boardValue(board: number[]): number {
    let edges = 0;
    let lonely = 0;
    for (let i = 0; i < SIZE * SIZE; i++) {
        const x = i % SIZE;
        const y = Math.floor(i / SIZE);
        if (x + 1 < SIZE && !board[i] !== !board[i + 1]) edges++;
        if (y + 1 < SIZE && !board[i] !== !board[i + SIZE]) edges++;
        if (board[i]) continue;
        const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && x + dx < SIZE && y + dy >= 0 && y + dy < SIZE && !board[(y + dy) * SIZE + x + dx]);
        if (!open) lonely++;
    }
    const room = (fitsAnywhere(board, 'square3') ? 30 : 0) + (fitsAnywhere(board, 'line5h') ? 15 : 0) + (fitsAnywhere(board, 'line5v') ? 15 : 0);
    return -edges * 2 - lonely * 20 + room;
}

/** The best place for one of the pieces (a hint): the most lines cleared, then the best board left – or null when none fits. */
export function bestPlace(board: number[], shapes: (string | null)[]): { slot: number; cell: number } | null {
    let best: { slot: number; cell: number } | null = null;
    let bestScore = -Infinity;
    for (let slot = 0; slot < shapes.length; slot++) {
        const shape = shapes[slot];
        if (!shape) continue;
        for (let cell = 0; cell < SIZE * SIZE; cell++) {
            const cells = placeCells(board, shape, cell);
            if (!cells) continue;
            const done = lay(board, shape, cells);
            const score = (done.rows.length + done.cols.length) * 100 + boardValue(done.board) - ((cell % SIZE) + Math.floor(cell / SIZE)) * 0.01;
            if (score > bestScore) {
                bestScore = score;
                best = { slot, cell };
            }
        }
    }
    return best;
}
