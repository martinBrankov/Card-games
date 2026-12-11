/**
 * „Китайска дама“ (Chinese checkers for two) as pure functions: a six-pointed star of 121 holes in 17 rows;
 * each side starts with 10 marbles in its point and races them into the opposite point. A move is a step to
 * a neighbouring hole, or a chain of jumps over single marbles (anyone's) into the empty hole behind.
 */

/** Holes per row, top to bottom. */
export const ROW_SIZES = [1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1] as const;
export const ROWS = ROW_SIZES.length;
export const MARBLES = 10;
/** Moves (both sides together) after which an unfinished game is a draw. */
export const MOVE_LIMIT = 400;

export type Side = 'player' | 'bot';
export const otherSide = (side: Side): Side => (side === 'player' ? 'bot' : 'player');

/** A hole: its row and its column in half-steps (`x2`, neighbours in a row are 2 apart). */
export interface Hole {
    row: number;
    x2: number;
}

export const HOLES: readonly Hole[] = ROW_SIZES.flatMap((n, row) => Array.from({ length: n }, (_, i) => ({ row, x2: 2 * i - (n - 1) })));

const INDEX = new Map(HOLES.map((h, i) => [`${h.row},${h.x2}`, i]));
export const holeAt = (row: number, x2: number): number => INDEX.get(`${row},${x2}`) ?? -1;

/** The six directions as (row, x2) steps. */
const DIRECTIONS: readonly [number, number][] = [
    [0, 2],
    [0, -2],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

/** For every hole: its neighbours, and for each neighbour the hole behind it (−1 when off the board). */
export const LINKS: readonly { next: number; behind: number }[][] = HOLES.map((h) =>
    DIRECTIONS.map(([dr, dx]) => ({ next: holeAt(h.row + dr, h.x2 + dx), behind: holeAt(h.row + 2 * dr, h.x2 + 2 * dx) })).filter((l) => l.next >= 0),
);

/** The points: the bot starts at the top (rows 0–3), the player at the bottom (rows 13–16). */
export const HOME: Readonly<Record<Side, readonly number[]>> = {
    bot: HOLES.flatMap((h, i) => (h.row <= 3 ? [i] : [])),
    player: HOLES.flatMap((h, i) => (h.row >= ROWS - 4 ? [i] : [])),
};
export const TARGET: Readonly<Record<Side, readonly number[]>> = { player: HOME.bot, bot: HOME.player };

/** 0 = empty, 1 = the player's marble, 2 = the bot's. */
export type Cell = 0 | 1 | 2;
export type Board = Cell[];
export const markOf = (side: Side): 1 | 2 => (side === 'player' ? 1 : 2);

export function startBoard(): Board {
    const board = new Array<Cell>(HOLES.length).fill(0);
    for (const i of HOME.player) board[i] = 1;
    for (const i of HOME.bot) board[i] = 2;
    return board;
}

/** Where a marble at `from` can go this move, each with its path (a step, or the shortest chain of jumps). */
export function destinations(board: readonly Cell[], from: number): Map<number, number[]> {
    const out = new Map<number, number[]>();
    if (!board[from]) return out;
    for (const { next } of LINKS[from]) if (board[next] === 0) out.set(next, [from, next]);
    // jumps: breadth first, so each landing keeps its shortest chain
    const seen = new Set([from]);
    const queue: number[][] = [[from]];
    while (queue.length) {
        const path = queue.shift() as number[];
        const at = path[path.length - 1];
        for (const { next, behind } of LINKS[at]) {
            if (behind < 0 || board[next] === 0 || board[behind] !== 0 || seen.has(behind)) continue;
            seen.add(behind);
            const longer = [...path, behind];
            if (!out.has(behind)) out.set(behind, longer);
            queue.push(longer);
        }
    }
    return out;
}

export interface Move {
    from: number;
    to: number;
    path: number[];
}

export function allMoves(board: readonly Cell[], side: Side): Move[] {
    const mark = markOf(side);
    const moves: Move[] = [];
    board.forEach((cell, from) => {
        if (cell !== mark) return;
        for (const [to, path] of destinations(board, from)) moves.push({ from, to, path });
    });
    return moves;
}

/** A side has won when its target point is full and at least one marble there is its own (a marble left at home cannot block). */
export function hasWon(board: readonly Cell[], side: Side): boolean {
    const target = TARGET[side];
    const mark = markOf(side);
    return target.every((i) => board[i] !== 0) && target.some((i) => board[i] === mark);
}

/** How far a side still has to go: rows to its target's tip for each marble, plus a little for straying sideways. */
export function distance(board: readonly Cell[], side: Side): number {
    const mark = markOf(side);
    let sum = 0;
    board.forEach((cell, i) => {
        if (cell !== mark) return;
        const h = HOLES[i];
        sum += (side === 'player' ? h.row : ROWS - 1 - h.row) + Math.abs(h.x2) * 0.15;
    });
    return sum;
}
