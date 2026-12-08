/** „Скратч“: the symbols under the foil, how a ticket is printed and what three of a kind pay. Pure. */

/** Symbols by index, from the smallest prize up. */
export const SYMBOLS = ['clover', 'star', 'gem', 'coin'] as const;
/** Three of a symbol pay this × the ticket. */
export const PRIZES: readonly number[] = [2, 4, 10, 50];
/**
 * How often a ticket wins with each symbol (the rest win nothing): 16 % · 6 % · 2 % · 0,4 % – so the
 * tickets return 96 % (0,32 + 0,24 + 0,2 + 0,2) and about one in four wins.
 */
export const CHANCES: readonly number[] = [0.16, 0.06, 0.02, 0.004];
export const CELLS = 6;

/** The symbol that appears three times (the win), or null. */
export function winnerOf(cells: readonly number[]): number | null {
    const counts = new Array(SYMBOLS.length).fill(0);
    for (const s of cells) counts[s]++;
    const i = counts.findIndex((c) => c >= 3);
    return i < 0 ? null : i;
}

export function prizeOf(cells: readonly number[]): number {
    const s = winnerOf(cells);
    return s === null ? 0 : PRIZES[s];
}

/**
 * A new ticket: first its prize by `CHANCES`, then the six cells – three of the winning symbol (if any),
 * the rest at most two of any other symbol.
 */
export function printTicket(random: () => number): number[] {
    const roll = random();
    let acc = 0;
    let win: number | null = null;
    for (let s = 0; s < CHANCES.length; s++) {
        acc += CHANCES[s];
        if (roll < acc) {
            win = s;
            break;
        }
    }
    for (;;) {
        const cells: number[] = win === null ? [] : [win, win, win];
        while (cells.length < CELLS) {
            const s = Math.floor(random() * SYMBOLS.length);
            if (s === win) continue;
            if (cells.filter((c) => c === s).length >= 2) continue;
            cells.push(s);
        }
        // shuffle the places
        for (let i = cells.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [cells[i], cells[j]] = [cells[j], cells[i]];
        }
        if (winnerOf(cells) === win) return cells;
    }
}

/** The cells of the three winning symbols. */
export function winningCells(cells: readonly number[]): number[] {
    const s = winnerOf(cells);
    return s === null ? [] : cells.map((c, i) => (c === s ? i : -1)).filter((i) => i >= 0);
}
