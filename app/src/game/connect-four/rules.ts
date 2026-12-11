/**
 * „Четири в редица“ as pure functions: an upright board of 7 columns × 6 rows, places in reading order
 * from the top row; 0 empty, 1 = the player, 2 = the bot. A disc falls to the lowest empty place of its
 * column; four or more in a row, column or diagonal win, a full board is a draw.
 */

export const COLUMNS = 7;
export const ROWS = 6;
export const WIN = 4;
export type Disc = 0 | 1 | 2;
export type Board = Disc[];

const DIRECTIONS: readonly [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
];

export const emptyBoard = (): Board => new Array<Disc>(COLUMNS * ROWS).fill(0);
export const other = (d: 1 | 2): 1 | 2 => (d === 1 ? 2 : 1);
export const isFull = (board: readonly Disc[]) => board.every((d) => d !== 0);

/** Where a disc dropped into `column` lands, or −1 when the column is full. */
export function landing(board: readonly Disc[], column: number): number {
    if (!Number.isInteger(column) || column < 0 || column >= COLUMNS) return -1;
    for (let row = ROWS - 1; row >= 0; row--) if (board[row * COLUMNS + column] === 0) return row * COLUMNS + column;
    return -1;
}

export const openColumns = (board: readonly Disc[]) => Array.from({ length: COLUMNS }, (_, c) => c).filter((c) => board[c] === 0);

/** The discs of the longest line of four or more through `cell` of its colour, or [] when shorter. */
export function winningLine(board: readonly Disc[], cell: number): number[] {
    const color = board[cell];
    if (!color) return [];
    const r0 = Math.floor(cell / COLUMNS);
    const c0 = cell % COLUMNS;
    for (const [dr, dc] of DIRECTIONS) {
        const line = [cell];
        for (const sign of [1, -1]) {
            let r = r0 + dr * sign;
            let c = c0 + dc * sign;
            while (r >= 0 && r < ROWS && c >= 0 && c < COLUMNS && board[r * COLUMNS + c] === color) {
                line.push(r * COLUMNS + c);
                r += dr * sign;
                c += dc * sign;
            }
        }
        if (line.length >= WIN) return line.sort((a, b) => a - b);
    }
    return [];
}
