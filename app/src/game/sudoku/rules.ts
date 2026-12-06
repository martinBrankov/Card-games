/**
 * Sudoku as pure functions: a board is 81 numbers in reading order, 0 = empty.
 * A full grid is made by randomized backtracking; a puzzle takes clues away one by one and keeps
 * only those removals after which the puzzle still has exactly one solution.
 */

export const SIZE = 9;
export const CELLS = 81;

export const rowOf = (cell: number) => Math.floor(cell / SIZE);
export const colOf = (cell: number) => cell % SIZE;
export const boxOf = (cell: number) => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3);

/** The cells of every row, column and box (27 units). */
export const UNITS: readonly number[][] = [
    ...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
    ...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
    ...Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3))),
];

/** The other cells of a cell's row, column and box (20 each). */
export const PEERS: readonly number[][] = Array.from({ length: CELLS }, (_, cell) => {
    const set = new Set<number>();
    for (const unit of UNITS) if (unit.includes(cell)) for (const other of unit) if (other !== cell) set.add(other);
    return [...set];
});

/** Digits a cell can still take (bit d = digit d). */
function candidates(board: readonly number[], cell: number): number {
    let mask = 0b1111111110;
    for (const p of PEERS[cell]) mask &= ~(1 << board[p]);
    return mask;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/**
 * Counts solutions up to `limit` (backtracking, the cell with the fewest candidates first).
 * `fill` (when given) receives the first solution found.
 */
export function countSolutions(board: readonly number[], limit = 2, random?: () => number, fill?: number[]): number {
    const work = [...board];
    let found = 0;
    const search = (): boolean => {
        let best = -1;
        let bestMask = 0;
        let bestCount = 10;
        for (let cell = 0; cell < CELLS; cell++) {
            if (work[cell]) continue;
            const mask = candidates(work, cell);
            const count = popcount(mask);
            if (count === 0) return false;
            if (count < bestCount) {
                best = cell;
                bestMask = mask;
                bestCount = count;
                if (count === 1) break;
            }
        }
        if (best < 0) {
            found++;
            if (fill && found === 1) fill.splice(0, CELLS, ...work);
            return found >= limit;
        }
        const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => bestMask & (1 << d));
        for (const d of random ? shuffled(digits, random) : digits) {
            work[best] = d;
            if (search()) return true;
        }
        work[best] = 0;
        return false;
    };
    search();
    return found;
}

function popcount(mask: number): number {
    let n = 0;
    for (let m = mask; m; m &= m - 1) n++;
    return n;
}

/** A random complete, valid grid. */
export function fullGrid(random: () => number = Math.random): number[] {
    const grid = new Array<number>(CELLS).fill(0);
    countSolutions(grid, 1, random, grid);
    return grid;
}

/** How many clues a puzzle of each level keeps (at least: removals stop when the solution would no longer be unique). */
export const CLUES: Record<string, number> = { easy: 40, medium: 32, hard: 26 };

export interface Puzzle {
    /** The clues, 0 = empty. */
    puzzle: number[];
    solution: number[];
}

/** A puzzle with exactly one solution and about `CLUES[level]` clues. */
export function makePuzzle(level: string, random: () => number = Math.random): Puzzle {
    const solution = fullGrid(random);
    const puzzle = [...solution];
    const target = CLUES[level] ?? CLUES.medium;
    let clues = CELLS;
    for (const cell of shuffled(Array.from({ length: CELLS }, (_, i) => i), random)) {
        if (clues <= target) break;
        const keep = puzzle[cell];
        puzzle[cell] = 0;
        if (countSolutions(puzzle, 2) !== 1) puzzle[cell] = keep;
        else clues--;
    }
    return { puzzle, solution };
}

/** Is the board full and every unit has 1–9 once? */
export function isSolved(board: readonly number[]): boolean {
    return UNITS.every((unit) => new Set(unit.map((c) => board[c]).filter(Boolean)).size === 9);
}

/** Cells whose digit appears again in their row, column or box. */
export function conflicts(board: readonly number[]): number[] {
    return board.flatMap((d, cell) => (d && PEERS[cell].some((p) => board[p] === d) ? [cell] : []));
}

/** Units (rows, columns, boxes) containing `cell` that are now full and right. */
export function completedUnits(board: readonly number[], solution: readonly number[], cell: number): number[][] {
    return UNITS.filter((unit) => unit.includes(cell) && unit.every((c) => board[c] === solution[c]));
}
