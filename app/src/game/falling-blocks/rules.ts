/**
 * Rules of „Падащи блокчета“ (our own falling-blocks game): a well 9 wide and 16 deep; pieces of 3, 4 or 5 squares
 * (by level) fall, move, turn and lock; full rows clear and score, every 8 rows the fall speeds up. Pieces come
 * from a shuffled bag of the level's set; a seeded random keeps the steps pure.
 */

export const COLS = 9;
export const ROWS = 16;

export type Cell = [number, number];

/** Our pieces: their squares (x right, y down). */
export const PIECES: Record<string, Cell[]> = {
    I3: [[0, 0], [1, 0], [2, 0]],
    V3: [[0, 0], [0, 1], [1, 1]],
    I4: [[0, 0], [1, 0], [2, 0], [3, 0]],
    O4: [[0, 0], [1, 0], [0, 1], [1, 1]],
    T4: [[0, 0], [1, 0], [2, 0], [1, 1]],
    S4: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z4: [[0, 0], [1, 0], [1, 1], [2, 1]],
    L4: [[0, 0], [0, 1], [0, 2], [1, 2]],
    J4: [[1, 0], [1, 1], [1, 2], [0, 2]],
    P5: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]],
    U5: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    L5: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]],
    I5: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
};

/** Each piece's colour index. */
export const COLOUR: Record<string, number> = { I3: 0, V3: 1, I4: 2, O4: 3, T4: 4, S4: 5, Z4: 6, L4: 7, J4: 8, P5: 9, U5: 10, L5: 11, I5: 0 };

export interface Level {
    pieces: string[];
    /** The first fall step, ms. */
    start: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { pieces: ['I3', 'V3', 'I4', 'O4', 'T4', 'L4', 'J4'], start: 900 },
    medium: { pieces: ['I3', 'V3', 'I4', 'O4', 'T4', 'S4', 'Z4', 'L4', 'J4'], start: 750 },
    hard: { pieces: ['I4', 'O4', 'T4', 'S4', 'Z4', 'L4', 'J4', 'P5', 'L5', 'I5'], start: 600 },
};

/** Rows that speed the fall up by one step. */
export const ROWS_PER_SPEED = 8;
/** Points for 1, 2, 3, 4+ rows at once (times the speed). */
const POINTS = [0, 100, 300, 600, 1000];

export interface Piece {
    kind: string;
    /** Quarter turns. */
    turn: number;
    x: number;
    y: number;
}

/** The piece's squares for a number of quarter turns, moved to start at 0, 0. */
export function shape(kind: string, turn: number): Cell[] {
    let cells = PIECES[kind].map(([x, y]) => [x, y] as Cell);
    for (let k = 0; k < ((turn % 4) + 4) % 4; k++) cells = cells.map(([x, y]) => [-y, x] as Cell);
    const minX = Math.min(...cells.map((c) => c[0]));
    const minY = Math.min(...cells.map((c) => c[1]));
    return cells.map(([x, y]) => [x - minX, y - minY] as Cell);
}

export const cellsOf = (p: Piece): Cell[] => shape(p.kind, p.turn).map(([x, y]) => [x + p.x, y + p.y] as Cell);

/** The piece fits: inside the walls and floor (above the top is allowed), on empty squares. */
export function fits(board: number[], p: Piece): boolean {
    return cellsOf(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || board[y * COLS + x] === 0));
}

/** How far the piece can still fall. */
export function dropDistance(board: number[], p: Piece): number {
    let d = 0;
    while (fits(board, { ...p, y: p.y + d + 1 })) d++;
    return d;
}

/** A turn that fits, nudged sideways (or up) when a wall or a block is in the way; null when none fits. */
export function turned(board: number[], p: Piece): Piece | null {
    const before = shape(p.kind, p.turn);
    const after = shape(p.kind, p.turn + 1);
    const w0 = Math.max(...before.map((c) => c[0]));
    const w1 = Math.max(...after.map((c) => c[0]));
    const h0 = Math.max(...before.map((c) => c[1]));
    const h1 = Math.max(...after.map((c) => c[1]));
    // keep the middle where it was
    const base = { ...p, turn: (p.turn + 1) % 4, x: p.x + Math.floor((w0 - w1) / 2), y: p.y + Math.floor((h0 - h1) / 2) };
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]) {
        const q = { ...base, x: base.x + dx, y: base.y + dy };
        if (fits(board, q)) return q;
    }
    return null;
}

/** A new piece at the top, in the middle. */
export function spawn(kind: string): Piece {
    const w = Math.max(...shape(kind, 0).map((c) => c[0])) + 1;
    return { kind, turn: 0, x: Math.floor((COLS - w) / 2), y: 0 };
}

/** Puts the piece into the board; then removes full rows. */
export function lock(board: number[], p: Piece): { board: number[]; rows: number[]; above: boolean } {
    const next = [...board];
    let above = false;
    for (const [x, y] of cellsOf(p)) {
        if (y < 0) above = true;
        else next[y * COLS + x] = COLOUR[p.kind] + 1;
    }
    const rows: number[] = [];
    for (let y = 0; y < ROWS; y++) if (next.slice(y * COLS, (y + 1) * COLS).every((c) => c > 0)) rows.push(y);
    if (!rows.length) return { board: next, rows, above };
    const kept = Array.from({ length: ROWS }, (_, y) => y).filter((y) => !rows.includes(y));
    const cleared = [...Array(rows.length * COLS).fill(0), ...kept.flatMap((y) => next.slice(y * COLS, (y + 1) * COLS))];
    return { board: cleared, rows, above };
}

export const pointsFor = (rows: number, speed: number): number => POINTS[Math.min(rows, 4)] * speed;

/** The fall step at a speed, ms. */
export const stepMs = (level: string, speed: number): number => Math.max(90, (LEVELS[level] ?? LEVELS.easy).start - (speed - 1) * 65);

/** The next number of a seeded random (Park–Miller); returns the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** A shuffled bag of the level's pieces. */
export function bag(level: string, seed: number): { kinds: string[]; seed: number } {
    const kinds = [...(LEVELS[level] ?? LEVELS.easy).pieces];
    let s = seed;
    for (let i = kinds.length - 1; i > 0; i--) {
        const r = nextRandom(s);
        s = r.seed;
        const j = Math.floor(r.value * (i + 1));
        [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    return { kinds, seed: s };
}
