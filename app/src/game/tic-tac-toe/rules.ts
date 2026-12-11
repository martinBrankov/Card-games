/**
 * „Морски шах“ (tic-tac-toe) as pure functions: a 3 × 3 board, 0 empty, 1 = X (the player), 2 = O (the
 * bot). Three in a row, column or diagonal wins; a full board without one is a draw.
 */

export const SIZE = 3;
export type Mark = 0 | 1 | 2;
export type Board = Mark[];

/** The eight lines of three. */
export const LINES: readonly (readonly [number, number, number])[] = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
];

export const emptyBoard = (): Board => new Array<Mark>(SIZE * SIZE).fill(0);
export const other = (mark: 1 | 2): 1 | 2 => (mark === 1 ? 2 : 1);
export const isFull = (board: readonly Mark[]) => board.every((m) => m !== 0);
export const freeCells = (board: readonly Mark[]) => board.flatMap((m, i) => (m === 0 ? [i] : []));

/** The three places of a finished line, or [] when nobody has one. */
export function winningLine(board: readonly Mark[]): number[] {
    const line = LINES.find(([a, b, c]) => board[a] !== 0 && board[a] === board[b] && board[a] === board[c]);
    return line ? [...line] : [];
}

export function winner(board: readonly Mark[]): Mark {
    const line = winningLine(board);
    return line.length ? board[line[0]] : 0;
}
