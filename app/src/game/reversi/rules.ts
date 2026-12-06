/**
 * Reversi as pure functions: 64 places, 0 empty, 1 black (the player, moves first), 2 white (Георги).
 * A move must turn over at least one line of the other colour, closed by the new disc.
 */

export const SIZE = 8;
export type Disc = 0 | 1 | 2;
export type Board = Disc[];

const DIRS = [-9, -8, -7, -1, 1, 7, 8, 9];

export const other = (player: 1 | 2): 1 | 2 => (player === 1 ? 2 : 1);

/** The four discs in the middle (white d4 / e5, black e4 / d5). */
export function startBoard(): Board {
    const b: Board = new Array<Disc>(64).fill(0);
    b[27] = 2;
    b[28] = 1;
    b[35] = 1;
    b[36] = 2;
    return b;
}

/** The discs a disc on `cell` would turn over. */
export function flips(board: readonly Disc[], cell: number, player: 1 | 2): number[] {
    if (board[cell]) return [];
    const out: number[] = [];
    const them = other(player);
    for (const d of DIRS) {
        const line: number[] = [];
        let p = cell;
        for (;;) {
            const col = p % SIZE;
            p += d;
            // stop at the board's edge (a step left / right must not wrap to the next row)
            if (p < 0 || p >= 64 || Math.abs((p % SIZE) - col) > 1) break;
            if (board[p] === them) line.push(p);
            else {
                if (board[p] === player && line.length) out.push(...line);
                break;
            }
        }
    }
    return out;
}

export function legalMoves(board: readonly Disc[], player: 1 | 2): number[] {
    const moves: number[] = [];
    for (let cell = 0; cell < 64; cell++) if (!board[cell] && flips(board, cell, player).length) moves.push(cell);
    return moves;
}

/** The board after `player` puts a disc on `cell` (the move must be legal). */
export function play(board: readonly Disc[], cell: number, player: 1 | 2): Board {
    const out = [...board];
    out[cell] = player;
    for (const f of flips(board, cell, player)) out[f] = player;
    return out;
}

export function count(board: readonly Disc[]): { black: number; white: number } {
    let black = 0;
    let white = 0;
    for (const d of board) {
        if (d === 1) black++;
        else if (d === 2) white++;
    }
    return { black, white };
}
