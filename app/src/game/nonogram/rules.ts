/**
 * „Японски кръстословици“ (nonograms) as pure functions: a picture hidden in a grid; the numbers by each row
 * and column are the lengths of its filled runs in order. A line solver (every placement of a line's runs
 * that fits what is known; what all of them agree on is decided) solves a puzzle without guessing – puzzles
 * are only those it solves completely, so their solution is unique.
 */

export const LEVELS: Readonly<Record<string, { size: number; slots: number }>> = {
    easy: { size: 5, slots: 3 },
    medium: { size: 10, slots: 5 },
    hard: { size: 12, slots: 6 },
};

/** Our own little pictures ('#' = filled), by size; the name is shown when it is solved. */
export const PICTURES: Readonly<Record<number, readonly { name: string; rows: string[] }[]>> = {
    5: [
        { name: 'Сърце', rows: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
        { name: 'Елха', rows: ['..#..', '.###.', '#####', '..#..', '..#..'] },
        { name: 'Стрелка', rows: ['..#..', '.###.', '#.#.#', '..#..', '..#..'] },
        { name: 'Звезда', rows: ['..#..', '#####', '.###.', '.#.#.', '#...#'] },
        { name: 'Чаша', rows: ['####.', '#####', '####.', '####.', '.##..'] },
        { name: 'Лодка', rows: ['..#..', '..##.', '..#..', '#####', '.###.'] },
    ],
    10: [
        { name: 'Къща', rows: ['....##....', '...####...', '..######..', '.########.', '##########', '.#......#.', '.#.##.#.#.', '.#.##.#.#.', '.#.##...#.', '.########.'] },
        { name: 'Сърце', rows: ['.##....##.', '####..####', '##########', '##########', '##########', '.########.', '..######..', '...####...', '....##....', '..........'] },
        { name: 'Елха', rows: ['....##....', '...####...', '..######..', '...####...', '..######..', '.########.', '##########', '....##....', '....##....', '...####...'] },
        { name: 'Котка', rows: ['.#......#.', '.##....##.', '.########.', '##.####.##', '##########', '###.##.###', '.###..###.', '..######..', '...####...', '..........'] },
        { name: 'Гъба', rows: ['...####...', '.########.', '##.####.##', '##########', '#.##..##.#', '...####...', '...####...', '...####...', '..######..', '..........'] },
        { name: 'Чадър', rows: ['....##....', '..######..', '.########.', '##########', '#.#.##.#.#', '....##....', '....##....', '....##....', '.#..##....', '..##......'] },
    ],
};

/** Lengths of the filled runs of a line. */
export function runsOf(line: readonly boolean[]): number[] {
    const out: number[] = [];
    let n = 0;
    for (const v of line) {
        if (v) n++;
        else if (n) {
            out.push(n);
            n = 0;
        }
    }
    if (n) out.push(n);
    return out;
}

export interface Nonogram {
    size: number;
    name: string | null;
    solution: boolean[];
    rows: number[][];
    cols: number[][];
}

export const rowOf = (cells: readonly boolean[], size: number, r: number) => cells.slice(r * size, r * size + size);
export const colOf = (cells: readonly boolean[], size: number, c: number) => Array.from({ length: size }, (_, r) => cells[r * size + c]);

export function cluesOf(solution: readonly boolean[], size: number): { rows: number[][]; cols: number[][] } {
    return {
        rows: Array.from({ length: size }, (_, r) => runsOf(rowOf(solution, size, r))),
        cols: Array.from({ length: size }, (_, c) => runsOf(colOf(solution, size, c))),
    };
}

/** 1 filled, 0 empty, −1 unknown. */
type Cell = 1 | 0 | -1;

/** What every placement of `runs` that fits `line` agrees on (null when none fits). */
function solveLine(line: readonly Cell[], runs: readonly number[]): Cell[] | null {
    const n = line.length;
    let agreed: Cell[] | null = null;
    const work = new Array<Cell>(n).fill(0);
    const place = (k: number, from: number): void => {
        if (k === runs.length) {
            for (let i = from; i < n; i++) if (line[i] === 1) return;
            for (let i = from; i < n; i++) work[i] = 0;
            if (!agreed) agreed = [...work];
            else for (let i = 0; i < n; i++) if (agreed[i] !== work[i]) agreed[i] = -1;
            return;
        }
        const len = runs[k];
        const restMin = runs.slice(k + 1).reduce((s, r) => s + r + 1, 0);
        for (let start = from; start + len + restMin <= n; start++) {
            // the gap before the run must be empty
            if (start > from && line[start - 1] === 1) break;
            let ok = true;
            for (let i = start; i < start + len; i++) if (line[i] === 0) ok = false;
            if (!ok || (start + len < n && line[start + len] === 1)) continue;
            for (let i = from; i < start; i++) work[i] = 0;
            for (let i = start; i < start + len; i++) work[i] = 1;
            if (start + len < n) work[start + len] = 0;
            place(k + 1, start + len + 1);
        }
    };
    place(0, 0);
    return agreed;
}

/** Solves by lines alone; the grid when it is fully decided, else null (a guess would be needed, or none fits). */
export function lineSolve(size: number, rows: readonly number[][], cols: readonly number[][]): boolean[] | null {
    const grid = new Array<Cell>(size * size).fill(-1);
    for (let changed = true; changed; ) {
        changed = false;
        for (let r = 0; r < size; r++) {
            const line = grid.slice(r * size, r * size + size);
            const next = solveLine(line, rows[r]);
            if (!next) return null;
            next.forEach((v, c) => {
                if (v !== -1 && grid[r * size + c] === -1) {
                    grid[r * size + c] = v;
                    changed = true;
                }
            });
        }
        for (let c = 0; c < size; c++) {
            const line = Array.from({ length: size }, (_, r) => grid[r * size + c]);
            const next = solveLine(line, cols[c]);
            if (!next) return null;
            next.forEach((v, r) => {
                if (v !== -1 && grid[r * size + c] === -1) {
                    grid[r * size + c] = v;
                    changed = true;
                }
            });
        }
    }
    return grid.every((v) => v !== -1) ? grid.map((v) => v === 1) : null;
}

/** A random picture mirrored left to right, about half filled. */
function randomPicture(size: number, random: () => number): boolean[] {
    const cells = new Array<boolean>(size * size).fill(false);
    for (let r = 0; r < size; r++)
        for (let c = 0; c < Math.ceil(size / 2); c++) {
            const v = random() < 0.56;
            cells[r * size + c] = v;
            cells[r * size + (size - 1 - c)] = v;
        }
    return cells;
}

/** A puzzle of a level: one of our pictures (one not just played, when given) or a mirrored random one, solvable by lines. */
export function makeNonogram(level: string, random: () => number = Math.random, avoid: string | null = null): Nonogram {
    const { size } = LEVELS[level] ?? LEVELS.medium;
    const pictures = (PICTURES[size] ?? []).filter((p) => p.name !== avoid);
    const options = random() < 0.7 ? [...pictures].sort(() => random() - 0.5) : [];
    for (const p of options) {
        const solution = p.rows.join('').split('').map((ch) => ch === '#');
        const clues = cluesOf(solution, size);
        if (lineSolve(size, clues.rows, clues.cols)) return { size, name: p.name, solution, ...clues };
    }
    for (;;) {
        const solution = randomPicture(size, random);
        const clues = cluesOf(solution, size);
        const solved = lineSolve(size, clues.rows, clues.cols);
        if (solved && solved.join() === solution.join() && clues.rows.every((r) => r.length <= (LEVELS[level] ?? LEVELS.medium).slots) && clues.cols.every((c) => c.length <= (LEVELS[level] ?? LEVELS.medium).slots)) return { size, name: null, solution, ...clues };
    }
}
