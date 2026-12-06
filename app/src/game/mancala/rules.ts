/**
 * „Манкала“ (Kalah, 6 pits, 4 seeds) as pure functions. Places: the player's pits 0–5 and store 6,
 * Георги's pits 7–12 and store 13; seeds go counter-clockwise, skipping the other's store.
 * The last seed in your store = another turn; in an empty pit of yours with seeds across = you take
 * both. When one side is empty, each takes what is left on its side.
 */

export const PITS = 6;
export const SEEDS = 4;
export const STORE: Record<1 | 2, number> = { 1: 6, 2: 13 };

export const other = (p: 1 | 2): 1 | 2 => (p === 1 ? 2 : 1);
export const pitsOf = (p: 1 | 2): number[] => (p === 1 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]);
export const opposite = (pit: number) => 12 - pit;

export function startBoard(seeds = SEEDS): number[] {
    return [...new Array(PITS).fill(seeds), 0, ...new Array(PITS).fill(seeds), 0];
}

export const canSow = (board: readonly number[], player: 1 | 2, pit: number) => pitsOf(player).includes(pit) && board[pit] > 0;

export const sideEmpty = (board: readonly number[], player: 1 | 2) => pitsOf(player).every((p) => board[p] === 0);
export const finished = (board: readonly number[]) => sideEmpty(board, 1) || sideEmpty(board, 2);

export interface Sowing {
    board: number[];
    /** The board after every seed (and after a capture / the sweep at the end). */
    frames: number[][];
    /** The last seed fell in the sower's store. */
    extra: boolean;
    captured: number;
    over: boolean;
}

export function sow(start: readonly number[], player: 1 | 2, pit: number): Sowing {
    const board = [...start];
    const frames: number[][] = [];
    let seeds = board[pit];
    board[pit] = 0;
    frames.push([...board]);
    let i = pit;
    while (seeds > 0) {
        i = (i + 1) % 14;
        if (i === STORE[other(player)]) continue;
        board[i]++;
        seeds--;
        frames.push([...board]);
    }
    const extra = i === STORE[player];
    let captured = 0;
    if (!extra && pitsOf(player).includes(i) && board[i] === 1 && board[opposite(i)] > 0) {
        captured = board[opposite(i)] + 1;
        board[STORE[player]] += captured;
        board[i] = 0;
        board[opposite(i)] = 0;
        frames.push([...board]);
    }
    const over = finished(board);
    if (over) {
        for (const p of [1, 2] as const) for (const q of pitsOf(p)) {
            board[STORE[p]] += board[q];
            board[q] = 0;
        }
        frames.push([...board]);
    }
    return { board, frames, extra: extra && !over, captured, over };
}
