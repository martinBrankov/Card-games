/** „Слот“: the symbols, the reel strips, the paylines and what they pay. Pure. */

/** Symbols by index: what the pictures show. */
export const SYMBOLS = ['cherry', 'lemon', 'bell', 'star', 'diamond', 'crown'] as const;
export type SlotSymbol = (typeof SYMBOLS)[number];

export const REELS = 5;
export const ROWS = 3;

/**
 * How many of each symbol a reel holds (36 places): the rarer, the more it pays. With `PAYS` every line
 * returns ≈ 95,7 % of its bet (exact: Σ pay × P(k in a row from the left) with p = count / 36).
 */
const COUNTS = [10, 9, 7, 5, 3, 2];

/** A line pays this × its bet for 3, 4 or 5 of a kind from the left reel. */
export const PAYS: readonly (readonly [number, number, number])[] = [
    [8, 20, 80],
    [10, 30, 100],
    [15, 40, 150],
    [20, 80, 300],
    [40, 150, 750],
    [80, 400, 2000],
];

/** The paylines: the row on each reel (0 = top). */
export const LINES: readonly (readonly number[])[] = [
    [1, 1, 1, 1, 1],
    [0, 0, 0, 0, 0],
    [2, 2, 2, 2, 2],
    [0, 1, 2, 1, 0],
    [2, 1, 0, 1, 2],
    [0, 0, 1, 2, 2],
    [2, 2, 1, 0, 0],
    [1, 0, 0, 0, 1],
    [1, 2, 2, 2, 1],
    [1, 0, 1, 2, 1],
];

/** A fixed order of the 36 places per reel (each reel its own shuffle of the same counts). */
function strip(seed: number): number[] {
    const places = COUNTS.flatMap((n, symbol) => Array.from({ length: n }, () => symbol));
    let s = seed;
    const random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let i = places.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [places[i], places[j]] = [places[j], places[i]];
    }
    return places;
}

export const STRIPS: readonly (readonly number[])[] = Array.from({ length: REELS }, (_, r) => strip(7 + r * 101));
export const STRIP_LENGTH = COUNTS.reduce((a, b) => a + b, 0);

/** What the window shows for these stops: `grid[reel][row]` (a stop is the strip place in the middle row). */
export function gridOf(stops: readonly number[]): number[][] {
    return STRIPS.map((s, r) => {
        const stop = ((stops[r] ?? 0) % STRIP_LENGTH + STRIP_LENGTH) % STRIP_LENGTH;
        return [s[(stop + STRIP_LENGTH - 1) % STRIP_LENGTH], s[stop], s[(stop + 1) % STRIP_LENGTH]];
    });
}

/** A paying line: which line, what symbol, how many in a row and what it pays (× the line bet). */
export interface LineWin {
    line: number;
    symbol: number;
    count: number;
    pay: number;
}

/** The wins of a window on the first `lines` paylines. */
export function lineWins(grid: readonly (readonly number[])[], lines: number): LineWin[] {
    const wins: LineWin[] = [];
    LINES.slice(0, lines).forEach((rows, line) => {
        const symbol = grid[0][rows[0]];
        let count = 1;
        while (count < REELS && grid[count][rows[count]] === symbol) count++;
        if (count >= 3) wins.push({ line, symbol, count, pay: PAYS[symbol][count - 3] });
    });
    return wins;
}

/** The cells of a line win as [reel, row]. */
export function winCells(win: LineWin): [number, number][] {
    return LINES[win.line].slice(0, win.count).map((row, reel) => [reel, row]);
}

/** The exact return of one line (for the rules and the test). */
export function lineReturn(): number {
    let e = 0;
    COUNTS.forEach((c, symbol) => {
        const p = c / STRIP_LENGTH;
        for (let k = 3; k <= REELS; k++) e += PAYS[symbol][k - 3] * (k < REELS ? p ** k * (1 - p) : p ** k);
    });
    return e;
}
