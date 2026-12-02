/**
 * „Дама“ (nine men's morris / мелница) as pure functions.
 *
 * 24 points on three squares joined at their middles; each player has 9 pieces.
 * - Placing: in turn, each puts a piece from the hand on an empty point.
 * - Moving: when both hands are empty, a piece moves along a line to the next empty point.
 * - Flying: a player down to 3 pieces may move a piece to any empty point.
 * - Three of your pieces on one line (a mill, „дама“) take one of the other's pieces – one that is not
 *   in a mill, unless all of them are.
 * - Who has fewer than 3 pieces, or cannot move, loses. Draw: three times the same position, or 50 moves
 *   in a row without taking (after the placing).
 */

export type Color = 'w' | 'b';
export type Board = (Color | null)[];

/** Points a1 … g7 in this order (index = point number). */
export const POINTS = ['a1', 'd1', 'g1', 'b2', 'd2', 'f2', 'c3', 'd3', 'e3', 'a4', 'b4', 'c4', 'e4', 'f4', 'g4', 'c5', 'd5', 'e5', 'b6', 'd6', 'f6', 'a7', 'd7', 'g7'] as const;
export const COUNT = POINTS.length;
export const PIECES = 9;
export const QUIET_LIMIT = 50;

/** (column 0 … 6, row 0 … 6 from the bottom) of each point. */
export const COORDS: [number, number][] = POINTS.map((p) => ['abcdefg'.indexOf(p[0]), Number(p[1]) - 1]);

const at = (name: string) => POINTS.indexOf(name as (typeof POINTS)[number]);
/** Every line of three points. */
export const MILLS: number[][] = [
    ['a7', 'd7', 'g7'], ['b6', 'd6', 'f6'], ['c5', 'd5', 'e5'], ['a4', 'b4', 'c4'], ['e4', 'f4', 'g4'], ['c3', 'd3', 'e3'], ['b2', 'd2', 'f2'], ['a1', 'd1', 'g1'],
    ['a1', 'a4', 'a7'], ['b2', 'b4', 'b6'], ['c3', 'c4', 'c5'], ['d1', 'd2', 'd3'], ['d5', 'd6', 'd7'], ['e3', 'e4', 'e5'], ['f2', 'f4', 'f6'], ['g1', 'g4', 'g7'],
].map((line) => line.map(at));

/** Neighbours along the lines. */
export const ADJACENT: number[][] = (() => {
    const adj: number[][] = Array.from({ length: COUNT }, () => []);
    for (const [a, b, c] of MILLS) {
        adj[a].push(b);
        adj[b].push(a, c);
        adj[c].push(b);
    }
    return adj;
})();

export interface Position {
    board: Board;
    turn: Color;
    /** Pieces still in each hand. */
    hand: Record<Color, number>;
    /** Plies in a row without taking, once both hands are empty. */
    quiet: number;
}

/** A turn: place (from null) or move a piece, and the piece taken if it closes a mill. */
export interface Move {
    from: number | null;
    to: number;
    remove: number | null;
}

export type EndReason = 'fewPieces' | 'blocked' | 'repetition' | 'quiet' | 'resign' | 'agreed';
export interface Outcome {
    winner: Color | null;
    reason: EndReason;
}

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const onBoard = (board: Board, c: Color) => board.filter((x) => x === c).length;
export const total = (pos: Position, c: Color) => onBoard(pos.board, c) + pos.hand[c];

export function initialPosition(): Position {
    return { board: Array(COUNT).fill(null), turn: 'w', hand: { w: PIECES, b: PIECES }, quiet: 0 };
}

export type Stage = 'place' | 'move' | 'fly';
export function stage(pos: Position, c: Color = pos.turn): Stage {
    if (pos.hand[c] > 0) return 'place';
    return onBoard(pos.board, c) === 3 ? 'fly' : 'move';
}

/** The point is in a mill of its owner's colour on this board. */
export function inMill(board: Board, point: number): boolean {
    const c = board[point];
    return c !== null && MILLS.some((line) => line.includes(point) && line.every((p) => board[p] === c));
}

/** The pieces of `color` that may be taken: those outside mills, or any if all are in mills. */
export function removable(board: Board, color: Color): number[] {
    const all = board.flatMap((c, p) => (c === color ? [p] : []));
    const free = all.filter((p) => !inMill(board, p));
    return free.length ? free : all;
}

/** Placing / moving without the taking: [from, to] pairs. */
export function steps(pos: Position): [number | null, number][] {
    const empty = pos.board.flatMap((c, p) => (c === null ? [p] : []));
    const kind = stage(pos);
    if (kind === 'place') return empty.map((to) => [null, to]);
    const out: [number, number][] = [];
    pos.board.forEach((c, from) => {
        if (c !== pos.turn) return;
        const targets = kind === 'fly' ? empty : ADJACENT[from].filter((p) => pos.board[p] === null);
        for (const to of targets) out.push([from, to]);
    });
    return out;
}

/** The board after a placement / move (no taking, the turn does not change). */
export function stepBoard(pos: Position, from: number | null, to: number): Board {
    const board = [...pos.board];
    if (from !== null) board[from] = null;
    board[to] = pos.turn;
    return board;
}

/** Placing / moving to `to` closes a mill. */
export function closesMill(board: Board, to: number): boolean {
    return inMill(board, to);
}

/** Every legal move, taking included (one move per piece that may be taken). */
export function legalMoves(pos: Position): Move[] {
    const moves: Move[] = [];
    for (const [from, to] of steps(pos)) {
        const board = stepBoard(pos, from, to);
        if (closesMill(board, to)) {
            const targets = removable(board, other(pos.turn));
            if (targets.length) {
                for (const remove of targets) moves.push({ from, to, remove });
                continue;
            }
        }
        moves.push({ from, to, remove: null });
    }
    return moves;
}

export function makeMove(pos: Position, move: Move): Position {
    const board = stepBoard(pos, move.from, move.to);
    if (move.remove !== null) board[move.remove] = null;
    const hand = move.from === null ? { ...pos.hand, [pos.turn]: pos.hand[pos.turn] - 1 } : pos.hand;
    const placing = hand.w > 0 || hand.b > 0;
    const quiet = move.remove !== null || placing ? 0 : pos.quiet + 1;
    return { board, turn: other(pos.turn), hand, quiet };
}

export function positionKey(pos: Position): string {
    return `${pos.turn}${pos.hand.w}${pos.hand.b}:${pos.board.map((c) => c ?? '.').join('')}`;
}

/** How the game stands for the side to move (null: it goes on). `history` = keys of earlier positions. */
export function outcome(pos: Position, history: readonly string[]): Outcome | null {
    if (total(pos, pos.turn) < 3) return { winner: other(pos.turn), reason: 'fewPieces' };
    if (!steps(pos).length) return { winner: other(pos.turn), reason: 'blocked' };
    const key = positionKey(pos);
    if (history.filter((k) => k === key).length >= 2) return { winner: null, reason: 'repetition' };
    if (pos.quiet >= QUIET_LIMIT) return { winner: null, reason: 'quiet' };
    return null;
}
