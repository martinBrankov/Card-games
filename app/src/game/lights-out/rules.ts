/**
 * „Изгаси светлините“ as pure functions: a square of lights; a press toggles a light and its four neighbours.
 * Every puzzle is made by presses from all-dark, so it can be solved; the fewest presses are found exactly by
 * solving the presses as a linear system over GF(2) (and trying every free choice).
 */

export const LEVELS: Readonly<Record<string, { size: number; presses: [number, number] }>> = {
    easy: { size: 4, presses: [3, 5] },
    medium: { size: 5, presses: [6, 9] },
    hard: { size: 6, presses: [10, 14] },
};

/** The cells a press on `cell` toggles. */
export function reach(size: number, cell: number): number[] {
    const r = Math.floor(cell / size);
    const c = cell % size;
    const out = [cell];
    if (r > 0) out.push(cell - size);
    if (r < size - 1) out.push(cell + size);
    if (c > 0) out.push(cell - 1);
    if (c < size - 1) out.push(cell + 1);
    return out;
}

export function press(lights: readonly boolean[], size: number, cell: number): boolean[] {
    const next = [...lights];
    for (const c of reach(size, cell)) next[c] = !next[c];
    return next;
}

export const lit = (lights: readonly boolean[]) => lights.filter(Boolean).length;

/**
 * The fewest presses that put every light out (cells, each pressed once – twice is none), or null when there
 * is no way. Gaussian elimination over GF(2); with free variables every choice is tried.
 */
export function solve(lights: readonly boolean[], size: number): number[] | null {
    const n = size * size;
    // row i: which presses toggle light i, and whether light i must change
    const rows = Array.from({ length: n }, (_, i) => {
        const row = new Array<number>(n + 1).fill(0);
        for (const c of reach(size, i)) row[c] = 1;
        row[n] = lights[i] ? 1 : 0;
        return row;
    });
    const pivotOf: number[] = [];
    let r = 0;
    for (let col = 0; col < n && r < n; col++) {
        const p = rows.findIndex((row, k) => k >= r && row[col] === 1);
        if (p < 0) continue;
        [rows[r], rows[p]] = [rows[p], rows[r]];
        for (let k = 0; k < n; k++) if (k !== r && rows[k][col]) for (let j = col; j <= n; j++) rows[k][j] ^= rows[r][j];
        pivotOf[r] = col;
        r++;
    }
    for (let k = r; k < n; k++) if (rows[k][n]) return null;
    const pivots = new Set(pivotOf);
    const free = Array.from({ length: n }, (_, i) => i).filter((i) => !pivots.has(i));
    let best: number[] | null = null;
    for (let mask = 0; mask < 1 << free.length; mask++) {
        const x = new Array<number>(n).fill(0);
        free.forEach((f, k) => (x[f] = (mask >> k) & 1));
        for (let k = r - 1; k >= 0; k--) {
            let v = rows[k][n];
            for (const f of free) if (rows[k][f]) v ^= x[f];
            x[pivotOf[k]] = v;
        }
        const presses = x.flatMap((v, i) => (v ? [i] : []));
        if (!best || presses.length < best.length) best = presses;
    }
    return best;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** A puzzle: random different presses from all-dark, as many as the level asks; solvable by construction. */
export function makePuzzle(level: string, random: () => number = Math.random): { size: number; lights: boolean[]; fewest: number } {
    const { size, presses } = LEVELS[level] ?? LEVELS.medium;
    for (;;) {
        const k = presses[0] + Math.floor(random() * (presses[1] - presses[0] + 1));
        let lights = new Array<boolean>(size * size).fill(false);
        for (const cell of shuffled(Array.from({ length: size * size }, (_, i) => i), random).slice(0, k)) lights = press(lights, size, cell);
        const best = solve(lights, size);
        if (best && best.length >= presses[0]) return { size, lights, fewest: best.length };
    }
}
