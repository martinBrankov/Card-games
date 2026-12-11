/**
 * „Какуро“ as pure functions: a grid of dark clue cells and white cells. Each run of white cells (across or
 * down) adds up to the sum in the clue cell before it and has no digit twice. Puzzles are made at random: a
 * symmetric pattern without one-cell runs, digits that keep every run's digits apart, the sums; a solver that
 * knows which digits can make each sum checks the solution is unique (else new digits, and at last a digit
 * shown where two solutions differ).
 */

export interface Run {
    cells: number[];
    sum: number;
    dir: 'across' | 'down';
    /** The clue cell it starts after. */
    clue: number;
}

export interface KakuroPuzzle {
    size: number;
    /** Dark cells. */
    blocks: boolean[];
    runs: Run[];
    /** Digits shown at the start (0 = to fill; blocks 0). */
    givens: number[];
    /** The digits of the white cells (blocks 0). */
    solution: number[];
}

/** Grid side (the first row and column are clues) and the longest run, by level. */
export const LEVELS: Readonly<Record<string, { size: number; maxRun: number; dark: number }>> = {
    easy: { size: 6, maxRun: 5, dark: 0.18 },
    medium: { size: 8, maxRun: 6, dark: 0.22 },
    hard: { size: 9, maxRun: 7, dark: 0.2 },
};

function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** The runs of a pattern (each white cell in one across and one down run). */
export function runsOf(size: number, blocks: readonly boolean[]): { cells: number[]; dir: 'across' | 'down'; clue: number }[] {
    const runs: { cells: number[]; dir: 'across' | 'down'; clue: number }[] = [];
    for (const dir of ['across', 'down'] as const) {
        for (let a = 0; a < size; a++) {
            let run: number[] = [];
            let clue = -1;
            for (let b = 0; b <= size; b++) {
                const cell = b < size ? (dir === 'across' ? a * size + b : b * size + a) : -1;
                if (cell >= 0 && !blocks[cell]) {
                    run.push(cell);
                    continue;
                }
                if (run.length) runs.push({ cells: run, dir, clue });
                run = [];
                clue = cell;
            }
        }
    }
    return runs;
}

/**
 * A symmetric pattern: the first row and column dark; dark cells are added in mirrored pairs only where no run
 * of one cell is left – first to cut runs longer than `maxRun`, then at random up to `dark` of the cells.
 */
export function makePattern(size: number, maxRun: number, dark: number, random: () => number): boolean[] {
    const blocks = new Array<boolean>(size * size).fill(false);
    for (let i = 0; i < size; i++) {
        blocks[i] = true;
        blocks[i * size] = true;
    }
    // the playable part is rows and columns 1 … size − 1: the pattern turns round its middle
    const mirror = (i: number) => (size - Math.floor(i / size)) * size + (size - (i % size));
    const valid = () => runsOf(size, blocks).every((r) => r.cells.length >= 2);
    const tryDark = (i: number): boolean => {
        const m = mirror(i);
        if (blocks[i] || blocks[m]) return false;
        blocks[i] = blocks[m] = true;
        if (valid()) return true;
        blocks[i] = blocks[m] = false;
        return false;
    };
    const inner = Array.from({ length: size * size }, (_, i) => i).filter((i) => Math.floor(i / size) > 0 && i % size > 0);
    for (let guard = 0; guard < 60; guard++) {
        const long = runsOf(size, blocks).filter((r) => r.cells.length > maxRun);
        if (!long.length) break;
        const run = long[Math.floor(random() * long.length)];
        if (!shuffled(run.cells.slice(2, -2), random).some((c) => tryDark(c))) break;
    }
    const target = Math.round(inner.length * dark);
    for (const i of shuffled(inner, random)) {
        if (blocks.filter(Boolean).length - (2 * size - 1) >= target) break;
        tryDark(i);
    }
    return blocks;
}

/** Digits for the white cells, no digit twice in a run (random backtracking); null when none fits. */
function fillDigits(size: number, runs: { cells: number[] }[], blocks: readonly boolean[], random: () => number): number[] | null {
    const grid = new Array<number>(size * size).fill(0);
    const runsOfCell = new Map<number, number[][]>();
    for (const r of runs) for (const c of r.cells) runsOfCell.set(c, [...(runsOfCell.get(c) ?? []), r.cells]);
    const whites = blocks.flatMap((b, i) => (b ? [] : [i]));
    let steps = 0;
    const go = (k: number): boolean => {
        if (k === whites.length) return true;
        if (++steps > 20000) return false;
        const cell = whites[k];
        const taken = new Set((runsOfCell.get(cell) ?? []).flat().map((c) => grid[c]));
        for (const d of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], random)) {
            if (taken.has(d)) continue;
            grid[cell] = d;
            if (go(k + 1)) return true;
        }
        grid[cell] = 0;
        return false;
    };
    return go(0) ? grid : null;
}

const COMBOS = new Map<number, number>();

/** The digits in some set of `k` different digits from `free` adding up to `total` (exact, cached). */
function comboDigits(free: number, k: number, total: number): number {
    const key = (free << 10) | (k << 6) | total;
    const known = COMBOS.get(key);
    if (known !== undefined) return known;
    let out = 0;
    if (k > 0 && total > 0 && total <= 45) {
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
 * Counts the solutions (up to `limit`, each into `found`); past `budget` steps answers −1. Backtracking on
 * the white cell with the fewest digits, each digit allowed by the sums both its runs can still make.
 */
export function countKakuro(puzzle: KakuroPuzzle, limit = 2, found?: number[][], budget = Infinity): number {
    const { size, runs, blocks } = puzzle;
    const work = [...puzzle.givens];
    const across = new Array<number>(size * size).fill(-1);
    const down = new Array<number>(size * size).fill(-1);
    runs.forEach((r, k) => r.cells.forEach((c) => ((r.dir === 'across' ? across : down)[c] = k)));
    const used = runs.map(() => 0);
    const sum = runs.map(() => 0);
    const left = runs.map((r) => r.cells.length);
    const place = (c: number, d: number, sign: 1 | -1) => {
        for (const k of [across[c], down[c]]) {
            if (sign > 0) used[k] |= 1 << d;
            else used[k] &= ~(1 << d);
            sum[k] += sign * d;
            left[k] -= sign;
        }
    };
    for (let c = 0; c < work.length; c++) if (!blocks[c] && work[c]) place(c, work[c], 1);
    const whites = blocks.flatMap((b, i) => (b ? [] : [i]));
    let count = 0;
    let steps = 0;
    const options = (c: number) => {
        let mask = 0b1111111110;
        for (const k of [across[c], down[c]]) mask &= comboDigits(0b1111111110 & ~used[k], left[k], runs[k].sum - sum[k]);
        return mask;
    };
    const search = (): boolean => {
        if (++steps > budget) return true;
        let best = -1;
        let bestMask = 0;
        let bestCount = 10;
        for (const c of whites) {
            if (work[c]) continue;
            const mask = options(c);
            let n = 0;
            for (let m = mask; m; m &= m - 1) n++;
            if (n === 0) return false;
            if (n < bestCount) {
                best = c;
                bestMask = mask;
                bestCount = n;
                if (n === 1) break;
            }
        }
        if (best < 0) {
            count++;
            found?.push([...work]);
            return count >= limit;
        }
        for (let d = 1; d <= 9; d++) {
            if (!(bestMask & (1 << d))) continue;
            work[best] = d;
            place(best, d, 1);
            const stop = search();
            place(best, d, -1);
            work[best] = 0;
            if (stop) return true;
        }
        return false;
    };
    search();
    return steps > budget ? -1 : count;
}

/** Solver steps one uniqueness check may take while a puzzle is made. */
export const CHECK_BUDGET = 30_000;
/** Patterns and fillings tried for one puzzle (the one needing the fewest shown digits wins). */
export const TRIES = 60;

/** Shows digits (where two solutions differ, or anywhere when the check runs long) until the solution is unique. */
function showUntilUnique(puzzle: KakuroPuzzle, random: () => number): number {
    for (let guard = 0; guard < 40; guard++) {
        const found: number[][] = [];
        const n = countKakuro(puzzle, 2, found, CHECK_BUDGET);
        if (n === 1) break;
        const pool =
            n === 2
                ? puzzle.solution.flatMap((_, i) => (!puzzle.blocks[i] && found[0][i] !== found[1][i] ? [i] : []))
                : puzzle.blocks.flatMap((b, i) => (b || puzzle.givens[i] ? [] : [i]));
        if (!pool.length) break;
        const cell = pool[Math.floor(random() * pool.length)];
        puzzle.givens[cell] = puzzle.solution[cell];
    }
    return puzzle.givens.filter(Boolean).length;
}

/** A puzzle with exactly one solution, with as few digits shown as the tries could find (often none). */
export function makeKakuro(level: string, random: () => number = Math.random): KakuroPuzzle {
    const { size, maxRun, dark } = LEVELS[level] ?? LEVELS.medium;
    let best: { puzzle: KakuroPuzzle; shown: number } | null = null;
    for (let attempt = 0; attempt < TRIES * 4 && !(best && (best.shown === 0 || attempt >= TRIES)); attempt++) {
        const blocks = makePattern(size, maxRun, dark, random);
        const shape = runsOf(size, blocks);
        // runs one too long are let through only when nothing better has been found
        if (shape.some((r) => r.cells.length < 2 || r.cells.length > maxRun + (best ? 0 : 1))) continue;
        const solution = fillDigits(size, shape, blocks, random);
        if (!solution) continue;
        const runs: Run[] = shape.map((r) => ({ ...r, sum: r.cells.reduce((sum, c) => sum + solution[c], 0) }));
        const puzzle: KakuroPuzzle = { size, blocks, runs, givens: new Array<number>(size * size).fill(0), solution };
        const shown = showUntilUnique(puzzle, random);
        if (!best || shown < best.shown) best = { puzzle, shown };
    }
    return (best as { puzzle: KakuroPuzzle }).puzzle;
}
