/** Мира, the bot of „Морски шах“: perfect play (minimax) with mistakes on the easier levels. Pure. */
import { freeCells, other, winner, type Board, type Mark } from './rules';

const memo = new Map<string, number>();

/** The value of the board for `toMove` with perfect play: +1 a win, 0 a draw, −1 a loss (sooner wins count more). */
function value(board: Board, toMove: 1 | 2): number {
    const key = board.join('') + toMove;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const w = winner(board);
    let result: number;
    if (w) result = w === toMove ? 10 : -10;
    else {
        const free = freeCells(board);
        if (!free.length) result = 0;
        else {
            result = -Infinity;
            for (const cell of free) {
                board[cell] = toMove;
                result = Math.max(result, -value(board, other(toMove)) * 0.9);
                board[cell] = 0;
            }
        }
    }
    memo.set(key, result);
    return result;
}

/** The moves that keep the best result for `me`. */
export function bestMoves(board: readonly Mark[], me: 1 | 2): number[] {
    const b = [...board];
    let best = -Infinity;
    let moves: number[] = [];
    for (const cell of freeCells(b)) {
        b[cell] = me;
        const v = -value(b, other(me));
        b[cell] = 0;
        if (v > best + 1e-9) {
            best = v;
            moves = [cell];
        } else if (Math.abs(v - best) <= 1e-9) moves.push(cell);
    }
    return moves;
}

/** A move that finishes a line of `mark`, or null. */
export function finishing(board: readonly Mark[], mark: 1 | 2): number | null {
    const b = [...board];
    for (const cell of freeCells(b)) {
        b[cell] = mark;
        const done = winner(b) === mark;
        b[cell] = 0;
        if (done) return cell;
    }
    return null;
}

/** How often each level plays a random move instead of the best one (it still takes a win it sees). */
export const MISTAKES: Readonly<Record<string, number>> = { easy: 0.6, medium: 0.25, hard: 0 };

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length) % list.length];

export function botMove(board: readonly Mark[], me: 1 | 2, level: string, random: () => number): number {
    const free = freeCells(board);
    const win = finishing(board, me);
    if (win !== null) return win;
    if (random() < (MISTAKES[level] ?? MISTAKES.medium)) {
        // an easy bot does not always see the player's threat
        const block = finishing(board, other(me));
        if (block !== null && level !== 'easy') return block;
        return pick(free, random);
    }
    return pick(bestMoves(board, me), random);
}
