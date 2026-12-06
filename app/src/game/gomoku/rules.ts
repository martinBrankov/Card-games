/**
 * „Пет в редица“ (gomoku, free style) as pure functions: stones on the crossings of a 13 × 13 board,
 * 0 empty, 1 black (the player, first), 2 white (Георги). Five or more in a line wins.
 */

export const SIZE = 13;
export type Stone = 0 | 1 | 2;
export type Board = Stone[];

/** The four line directions as (row, column) steps. */
export const LINES: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
];

export const emptyBoard = (): Board => new Array<Stone>(SIZE * SIZE).fill(0);

/** The stones in the longest line through `cell` of its colour (5+ = a win), or [] when shorter than 5. */
export function winningLine(board: readonly Stone[], cell: number): number[] {
    const color = board[cell];
    if (!color) return [];
    const r0 = Math.floor(cell / SIZE);
    const c0 = cell % SIZE;
    for (const [dr, dc] of LINES) {
        const line = [cell];
        for (const sign of [1, -1]) {
            let r = r0 + dr * sign;
            let c = c0 + dc * sign;
            while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === color) {
                line.push(r * SIZE + c);
                r += dr * sign;
                c += dc * sign;
            }
        }
        if (line.length >= 5) return line.sort((a, b) => a - b);
    }
    return [];
}

export const isFull = (board: readonly Stone[]) => board.every((s) => s !== 0);
