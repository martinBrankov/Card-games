/**
 * „Убийствено судоку“ as pure functions: a sudoku whose clues are cages – groups of cells with the sum of
 * their digits (no digit twice in a cage). Puzzles are made from a full grid: the cells are grown into cages,
 * then a solver that knows the sums checks the solution is unique; while it is not, a digit is shown.
 */
import { CELLS, PEERS, UNITS, fullGrid } from '../sudoku/rules';

export interface Cage {
    cells: number[];
    sum: number;
}

/** Cage sizes (smallest, largest) and digits shown at the start, by level. */
export const LEVELS: Readonly<Record<string, { min: number; max: number; shown: number }>> = {
    easy: { min: 2, max: 3, shown: 12 },
    medium: { min: 2, max: 4, shown: 4 },
    hard: { min: 3, max: 4, shown: 0 },
};

const NEIGHBOURS: readonly number[][] = Array.from({ length: CELLS }, (_, i) => {
    const r = Math.floor(i / 9);
    const c = i % 9;
    return [
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
    ]
        .filter(([rr, cc]) => rr >= 0 && rr < 9 && cc >= 0 && cc < 9)
        .map(([rr, cc]) => rr * 9 + cc);
});

function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Grows cages over a full grid: each from a random free cell, by touching free cells with digits not yet in it. */
export function makeCages(solution: readonly number[], level: string, random: () => number): Cage[] {
    const { min, max } = LEVELS[level] ?? LEVELS.medium;
    const owner = new Array<number>(CELLS).fill(-1);
    const cages: number[][] = [];
    for (const start of shuffled(Array.from({ length: CELLS }, (_, i) => i), random)) {
        if (owner[start] >= 0) continue;
        const target = min + Math.floor(random() * (max - min + 1));
        const cage = [start];
        owner[start] = cages.length;
        while (cage.length < target) {
            const digits = new Set(cage.map((c) => solution[c]));
            const options = [...new Set(cage.flatMap((c) => NEIGHBOURS[c]))].filter((n) => owner[n] < 0 && !digits.has(solution[n]));
            if (!options.length) break;
            const next = options[Math.floor(random() * options.length)];
            owner[next] = cages.length;
            cage.push(next);
        }
        cages.push(cage);
    }
    // a lone cell joins a neighbouring cage when its digit is new there
    cages.forEach((cage, k) => {
        if (cage.length !== 1) return;
        const cell = cage[0];
        const host = NEIGHBOURS[cell].map((n) => owner[n]).find((o) => o !== k && cages[o].length > 0 && !cages[o].some((c) => solution[c] === solution[cell]));
        if (host === undefined) return;
        cages[host].push(cell);
        owner[cell] = host;
        cages[k] = [];
    });
    return cages.filter((c) => c.length).map((cells) => ({ cells: cells.sort((a, b) => a - b), sum: cells.reduce((s, c) => s + solution[c], 0) }));
}

const COMBOS = new Map<number, number>();

/**
 * The digits that appear in some set of `k` different digits from `free` (bit d = digit d) adding up to
 * `total` – exact, from every subset of the free digits, cached.
 */
function comboDigits(free: number, k: number, total: number): number {
    const key = (free << 10) | (k << 6) | total;
    const known = COMBOS.get(key);
    if (known !== undefined) return known;
    let out = 0;
    if (k === 0) out = total === 0 ? 0b1 : 0;
    else if (total > 0 && total <= 45) {
        for (let sub = free; sub; sub = (sub - 1) & free) {
            let n = 0;
            let sum = 0;
            for (let d = 1; d <= 9; d++)
                if (sub & (1 << d)) {
                    n++;
                    sum += d;
                }
            if (n === k && sum === total) out |= sub;
        }
    }
    COMBOS.set(key, out);
    return out;
}

/**
 * Counts the solutions (up to `limit`) of a killer puzzle: the shown digits, the cages. Each solution found
 * goes into `found` (when given). Backtracking – a digit forced in a row / column / box first, else the cell
 * with the fewest digits –, each digit checked against its row / column / box and against the sums its cage
 * can still make. Past `budget` steps it gives up and answers −1.
 */
export function countKiller(shown: readonly number[], cages: readonly Cage[], limit = 2, found?: number[][], budget = Infinity): number {
    let steps = 0;
    const work = [...shown];
    const cageOf = new Array<number>(CELLS).fill(-1);
    cages.forEach((cage, k) => cage.cells.forEach((c) => (cageOf[c] = k)));
    const used = cages.map(() => 0);
    const sum = cages.map(() => 0);
    const left = cages.map((c) => c.cells.length);
    for (let c = 0; c < CELLS; c++) {
        const d = work[c];
        if (!d) continue;
        const k = cageOf[c];
        used[k] |= 1 << d;
        sum[k] += d;
        left[k]--;
    }
    let count = 0;
    const options = (cell: number): number => {
        let mask = 0b1111111110;
        for (const p of PEERS[cell]) mask &= ~(1 << work[p]);
        const k = cageOf[cell];
        const remaining = cages[k].sum - sum[k];
        return mask & comboDigits(0b1111111110 & ~used[k], left[k], remaining);
    };
    const masks = new Array<number>(CELLS).fill(0);
    /** One step down: the cell and its digits to try – a forced cell first, else the one with the fewest digits; null = a dead end. */
    const choose = (): { cell: number; mask: number } | null | 'solved' => {
        let best = -1;
        let bestMask = 0;
        let bestCount = 10;
        for (let c = 0; c < CELLS; c++) {
            if (work[c]) continue;
            const mask = options(c);
            masks[c] = mask;
            let n = 0;
            for (let m = mask; m; m &= m - 1) n++;
            if (n === 0) return null;
            if (n < bestCount) {
                best = c;
                bestMask = mask;
                bestCount = n;
            }
        }
        if (best < 0) return 'solved';
        if (bestCount === 1) return { cell: best, mask: bestMask };
        // a digit with one place left in a row, column or box goes there; with none, this branch is dead
        for (const unit of UNITS) {
            let placed = 0;
            for (const c of unit) if (work[c]) placed |= 1 << work[c];
            for (let d = 1; d <= 9; d++) {
                if (placed & (1 << d)) continue;
                let where = -1;
                let n = 0;
                for (const c of unit) {
                    if (!work[c] && masks[c] & (1 << d)) {
                        n++;
                        where = c;
                        if (n > 1) break;
                    }
                }
                if (n === 0) return null;
                if (n === 1) return { cell: where, mask: 1 << d };
            }
        }
        return { cell: best, mask: bestMask };
    };
    const search = (): boolean => {
        if (++steps > budget) return true;
        const next = choose();
        if (next === null) return false;
        if (next === 'solved') {
            count++;
            found?.push([...work]);
            return count >= limit;
        }
        const { cell: best, mask: bestMask } = next;
        const k = cageOf[best];
        for (let d = 1; d <= 9; d++) {
            if (!(bestMask & (1 << d))) continue;
            work[best] = d;
            used[k] |= 1 << d;
            sum[k] += d;
            left[k]--;
            const stop = search();
            work[best] = 0;
            used[k] &= ~(1 << d);
            sum[k] -= d;
            left[k]++;
            if (stop) return true;
        }
        return false;
    };
    search();
    return steps > budget ? -1 : count;
}

export interface KillerPuzzle {
    /** Digits shown at the start (0 = to fill). */
    puzzle: number[];
    solution: number[];
    cages: Cage[];
}

/** Solver steps one uniqueness check may take while a puzzle is made (past it, one more digit is shown). */
export const CHECK_BUDGET = 20_000;

/**
 * A killer puzzle with exactly one solution: cages over a full grid; a digit is shown where two solutions
 * differ, or when the check takes too long (so a puzzle is made in about a second at most).
 */
export function makeKiller(level: string, random: () => number = Math.random): KillerPuzzle {
    const solution = fullGrid(random);
    const cages = makeCages(solution, level, random);
    const puzzle = new Array<number>(CELLS).fill(0);
    const { shown } = LEVELS[level] ?? LEVELS.medium;
    for (const cell of shuffled(Array.from({ length: CELLS }, (_, i) => i), random).slice(0, shown)) puzzle[cell] = solution[cell];
    for (let guard = 0; guard < 81; guard++) {
        const found: number[][] = [];
        const count = countKiller(puzzle, cages, 2, found, CHECK_BUDGET);
        if (count === 1) break;
        const differ = count === 2 && found.length === 2 ? Array.from({ length: CELLS }, (_, i) => i).filter((i) => found[0][i] !== found[1][i]) : [];
        const empty = Array.from({ length: CELLS }, (_, i) => i).filter((i) => !puzzle[i]);
        const pool = differ.length ? differ : empty;
        const cell = pool.length ? pool[Math.floor(random() * pool.length)] : -1;
        if (cell < 0) break;
        puzzle[cell] = solution[cell];
    }
    return { puzzle, solution, cages };
}
