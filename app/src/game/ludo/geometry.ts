import { HOME, PIECES, PLAYERS, YARD, trackField } from './rules';

/**
 * Where everything is on the classic 11 × 11 cross-shaped board, as grid cells (column, row; row 0 at the top),
 * and the board fields the game numbers for `PathBoard`:
 *   0 … 39 the track (clockwise; player p starts on 10 · p), 40 … 55 the yards (4 per player),
 *   56 … 71 the home rows (4 per player, from the track inwards).
 * Seats: 0 bottom-left (you), 1 top-left, 2 top-right, 3 bottom-right.
 */
export const GRID = 11;

/** The 40 track cells, starting with player 0's start field. */
const TRACK_CELLS: [number, number][] = [
    [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5],
    [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0],
    [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5],
    [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10],
];
const YARD_CELLS: [number, number][][] = [
    [[0, 9], [1, 9], [0, 10], [1, 10]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[9, 0], [10, 0], [9, 1], [10, 1]],
    [[9, 9], [10, 9], [9, 10], [10, 10]],
];
const HOME_CELLS: [number, number][][] = [
    [[5, 9], [5, 8], [5, 7], [5, 6]],
    [[1, 5], [2, 5], [3, 5], [4, 5]],
    [[5, 1], [5, 2], [5, 3], [5, 4]],
    [[9, 5], [8, 5], [7, 5], [6, 5]],
];

/** Every field's cell, in field order (72 fields). */
export const FIELD_CELLS: [number, number][] = [...TRACK_CELLS, ...YARD_CELLS.flat(), ...HOME_CELLS.flat()];

/** Field centres as parts of the board picture (0 … 1), for a picture with `margin` around the grid. */
export function fieldPoints(margin: number): { x: number; y: number }[] {
    const cell = (1 - 2 * margin) / GRID;
    return FIELD_CELLS.map(([c, r]) => ({ x: margin + (c + 0.5) * cell, y: margin + (r + 0.5) * cell }));
}

/** The board field of a piece. */
export function fieldOf(player: number, piece: number, progress: number): number {
    if (progress === YARD) return 40 + player * PIECES + piece;
    if (progress >= HOME) return 56 + player * PIECES + (progress - HOME);
    return trackField(player, progress);
}

export const pieceId = (player: number, piece: number) => `${player}-${piece}`;

/** All pieces as board pieces. */
export function boardPieces(pieces: number[][], kinds: readonly string[]): { id: string; kind: string; field: number }[] {
    const out: { id: string; kind: string; field: number }[] = [];
    for (let p = 0; p < PLAYERS; p++) {
        pieces[p].forEach((progress, i) => out.push({ id: pieceId(p, i), kind: kinds[p], field: fieldOf(p, i, progress) }));
    }
    return out;
}
