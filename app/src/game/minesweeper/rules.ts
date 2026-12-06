/**
 * Minesweeper as pure functions. A field is `rows × cols` cells in reading order; mines are laid
 * only at the first reveal, never on that cell or around it, so the first tap always opens an area.
 */

/** The size and the mines of a level. */
export interface MinesLevel {
    rows: number;
    cols: number;
    mines: number;
}

export const LEVELS: Record<string, MinesLevel> = {
    easy: { rows: 9, cols: 9, mines: 10 },
    medium: { rows: 14, cols: 10, mines: 22 },
    hard: { rows: 20, cols: 14, mines: 45 },
};

/** The (up to 8) cells around a cell. */
export function neighbours(cell: number, rows: number, cols: number): number[] {
    const r = Math.floor(cell / cols);
    const c = cell % cols;
    const out: number[] = [];
    for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const rr = r + dr;
            const cc = c + dc;
            if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.push(rr * cols + cc);
        }
    return out;
}

/** `mines` mines anywhere but on `safe` and around it. */
export function layMines(level: MinesLevel, safe: number, random: () => number = Math.random): boolean[] {
    const { rows, cols, mines } = level;
    const kept = new Set([safe, ...neighbours(safe, rows, cols)]);
    const free = Array.from({ length: rows * cols }, (_, i) => i).filter((i) => !kept.has(i));
    for (let i = free.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [free[i], free[j]] = [free[j], free[i]];
    }
    const field = new Array<boolean>(rows * cols).fill(false);
    for (const cell of free.slice(0, mines)) field[cell] = true;
    return field;
}

/** Mines around every cell. */
export function countAround(field: readonly boolean[], rows: number, cols: number): number[] {
    return field.map((_, cell) => neighbours(cell, rows, cols).filter((n) => field[n]).length);
}

/**
 * Cells opened by revealing `cell`: the cell, and when it has no mine around, every cell reached
 * through such cells (flagged cells stay closed).
 */
export function flood(cell: number, counts: readonly number[], revealed: readonly boolean[], flags: readonly boolean[], rows: number, cols: number): number[] {
    const opened: number[] = [];
    const seen = new Set<number>();
    const queue = [cell];
    while (queue.length) {
        const c = queue.pop()!;
        if (seen.has(c) || revealed[c] || flags[c]) continue;
        seen.add(c);
        opened.push(c);
        if (counts[c] === 0) for (const n of neighbours(c, rows, cols)) if (!seen.has(n)) queue.push(n);
    }
    return opened;
}
