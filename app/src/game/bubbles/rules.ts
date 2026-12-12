/**
 * Rules of „Балончета“: coloured bubbles packed like a honeycomb hang from the ceiling (rows of 11 and 10 in
 * turn); a bubble shot from below flies straight, bounces off the side walls, sticks where it touches a bubble or
 * the ceiling and snaps into the nearest free cell. Three or more of one colour joined pop; bubbles no longer
 * hanging from the ceiling fall. After some shots that pop nothing a new row pushes in from the top; a bubble
 * down at the line ends the game, an empty ceiling wins it. Units: a bubble is 1 wide.
 */

export const COLS = 11;
/** Rows of cells; a bubble in the last row ends the game. */
export const ROWS = 12;
export const ROW_HEIGHT = Math.sqrt(3) / 2;
/** Where the shot starts (the cannon), in units. */
export const CANNON: [number, number] = [COLS / 2, ROWS * ROW_HEIGHT + 1.2];
/** The steepest aim, radians from straight up. */
export const MAX_ANGLE = (78 * Math.PI) / 180;

export interface Level {
    colours: number;
    rows: number;
    /** Shots that pop nothing before a new row comes. */
    every: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { colours: 4, rows: 5, every: 8 },
    medium: { colours: 5, rows: 6, every: 6 },
    hard: { colours: 6, rows: 7, every: 5 },
};

/**
 * The board: `ROWS × COLS` numbers, −1 empty, else a colour. In a row shifted half a bubble right (see `shifted`)
 * the last column does not exist.
 */
export type Board = number[];

/** Row r is shifted half a bubble to the right (it flips for every row pushed in at the top). */
export const shifted = (row: number, parity: number): boolean => (row + parity) % 2 === 1;

export const inside = (row: number, col: number, parity: number): boolean => row >= 0 && row < ROWS && col >= 0 && col < (shifted(row, parity) ? COLS - 1 : COLS);

export function centre(row: number, col: number, parity: number): [number, number] {
    return [col + 0.5 + (shifted(row, parity) ? 0.5 : 0), row * ROW_HEIGHT + 0.5];
}

export function neighbours(row: number, col: number, parity: number): [number, number][] {
    const s = shifted(row, parity) ? 1 : 0;
    const list: [number, number][] = [
        [row, col - 1],
        [row, col + 1],
        [row - 1, col - 1 + s],
        [row - 1, col + s],
        [row + 1, col - 1 + s],
        [row + 1, col + s],
    ];
    return list.filter(([r, c]) => inside(r, c, parity));
}

const at = (board: Board, row: number, col: number) => board[row * COLS + col];

/** The bubbles of one colour joined to (row, col). */
export function group(board: Board, row: number, col: number, parity: number): number[] {
    const colour = at(board, row, col);
    const seen = new Set([row * COLS + col]);
    const stack: [number, number][] = [[row, col]];
    while (stack.length) {
        const [r, c] = stack.pop() as [number, number];
        for (const [nr, nc] of neighbours(r, c, parity)) {
            const k = nr * COLS + nc;
            if (!seen.has(k) && board[k] === colour) {
                seen.add(k);
                stack.push([nr, nc]);
            }
        }
    }
    return [...seen];
}

/** Bubbles no longer hanging from the ceiling (through other bubbles). */
export function floating(board: Board, parity: number): number[] {
    const seen = new Set<number>();
    const stack: [number, number][] = [];
    for (let c = 0; c < COLS; c++) if (inside(0, c, parity) && at(board, 0, c) >= 0) {
        seen.add(c);
        stack.push([0, c]);
    }
    while (stack.length) {
        const [r, c] = stack.pop() as [number, number];
        for (const [nr, nc] of neighbours(r, c, parity)) {
            const k = nr * COLS + nc;
            if (!seen.has(k) && board[k] >= 0) {
                seen.add(k);
                stack.push([nr, nc]);
            }
        }
    }
    return board.flatMap((v, k) => (v >= 0 && !seen.has(k) ? [k] : []));
}

export interface Shot {
    /** The flight: start, each bounce, the end. */
    path: [number, number][];
    /** The cell it sticks in (row × COLS + col), or −1 when there is none (should not happen). */
    cell: number;
}

/** Flies a bubble at `angle` (radians from straight up, + to the right) and finds where it sticks. */
export function trace(board: Board, parity: number, angle: number): Shot {
    const a = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angle));
    let [x, y] = CANNON;
    let dx = Math.sin(a);
    const dy = -Math.cos(a);
    const path: [number, number][] = [[x, y]];
    const STEP = 0.05;
    const bubbles = board.flatMap((v, k) => (v >= 0 ? [centre(Math.floor(k / COLS), k % COLS, parity)] : []));
    for (let i = 0; i < 4000; i++) {
        x += dx * STEP;
        y += dy * STEP;
        if (x < 0.5) {
            x = 1 - x;
            dx = -dx;
            path.push([0.5, y]);
        } else if (x > COLS - 0.5) {
            x = 2 * (COLS - 0.5) - x;
            dx = -dx;
            path.push([COLS - 0.5, y]);
        }
        // a touch: a little less than a whole bubble, so shots can slip through narrow gaps
        const hit = y <= 0.5 || bubbles.some(([bx, by]) => (bx - x) ** 2 + (by - y) ** 2 < 0.8 ** 2);
        if (!hit) continue;
        path.push([x, Math.max(0.5, y)]);
        return { path, cell: snap(board, parity, x, Math.max(0.5, y)) };
    }
    return { path, cell: -1 };
}

/** The free cell nearest to where the bubble stopped that touches the ceiling or a bubble. */
function snap(board: Board, parity: number, x: number, y: number): number {
    let best = -1;
    let bestD = Infinity;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!inside(r, c, parity) || at(board, r, c) >= 0) continue;
            const supported = r === 0 || neighbours(r, c, parity).some(([nr, nc]) => at(board, nr, nc) >= 0);
            if (!supported) continue;
            const [cx, cy] = centre(r, c, parity);
            const d = (cx - x) ** 2 + (cy - y) ** 2;
            if (d < bestD) {
                bestD = d;
                best = r * COLS + c;
            }
        }
    }
    return best;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** The colours still on the board. */
export const coloursLeft = (board: Board): number[] => [...new Set(board.filter((v) => v >= 0))].sort((a, b) => a - b);

/** A random colour of those given. */
export function pickColour(colours: number[], seed: number): { colour: number; seed: number } {
    const r = nextRandom(seed);
    return { colour: colours[Math.floor(r.value * colours.length)] ?? 0, seed: r.seed };
}

/** A new board of a level: `rows` full rows of random colours. */
export function makeBoard(level: string, seed: number): { board: Board; seed: number } {
    const { colours, rows } = LEVELS[level] ?? LEVELS.easy;
    const all = Array.from({ length: colours }, (_, i) => i);
    const board: Board = Array(ROWS * COLS).fill(-1);
    let s = seed;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!inside(r, c, 0)) continue;
            const p = pickColour(all, s);
            s = p.seed;
            board[r * COLS + c] = p.colour;
        }
    }
    return { board, seed: s };
}

/** Pushes a new row in at the top (the rows move down a row; the parity flips). */
export function pushRow(board: Board, parity: number, colours: number[], seed: number): { board: Board; parity: number; seed: number } {
    const next: Board = Array(ROWS * COLS).fill(-1);
    const p = 1 - parity;
    for (let r = ROWS - 1; r >= 1; r--) for (let c = 0; c < COLS; c++) next[r * COLS + c] = board[(r - 1) * COLS + c];
    let s = seed;
    for (let c = 0; c < COLS; c++) {
        if (!inside(0, c, p)) continue;
        const pick = pickColour(colours, s);
        s = pick.seed;
        next[c] = pick.colour;
    }
    return { board: next, parity: p, seed: s };
}

/** A bubble down in the last row. */
export const lost = (board: Board): boolean => board.slice((ROWS - 1) * COLS).some((v) => v >= 0);
