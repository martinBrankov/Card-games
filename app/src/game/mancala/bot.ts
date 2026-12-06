import { STORE, canSow, other, pitsOf, sow } from './rules';

/** Moves looked ahead per level (an extra turn does not count as a move of the other). */
export const DEPTH: Record<string, number> = { easy: 1, medium: 4, hard: 7 };

function search(board: number[], toMove: 1 | 2, me: 1 | 2, depth: number, alpha: number, beta: number): number {
    const moves = pitsOf(toMove).filter((p) => canSow(board, toMove, p));
    if (depth <= 0 || !moves.length) return board[STORE[me]] - board[STORE[other(me)]];
    const maximise = toMove === me;
    let best = maximise ? -Infinity : Infinity;
    for (const pit of moves) {
        const s = sow(board, toMove, pit);
        const next = s.over ? toMove : s.extra ? toMove : other(toMove);
        const value = s.over ? (s.board[STORE[me]] - s.board[STORE[other(me)]]) * 10 : search(s.board, next, me, s.extra ? depth : depth - 1, alpha, beta);
        if (maximise) {
            best = Math.max(best, value);
            alpha = Math.max(alpha, best);
        } else {
            best = Math.min(best, value);
            beta = Math.min(beta, best);
        }
        if (alpha >= beta) break;
    }
    return best;
}

/** Георги's pit: the best by a look `DEPTH[level]` moves ahead (easy: one move, with some chance). */
export function botMove(board: number[], me: 1 | 2, level: string, random: () => number = Math.random): number {
    const depth = DEPTH[level] ?? DEPTH.medium;
    const moves = pitsOf(me).filter((p) => canSow(board, me, p));
    let best = moves[0];
    let bestValue = -Infinity;
    for (const pit of moves) {
        const s = sow(board, me, pit);
        const value = (s.over ? (s.board[STORE[me]] - s.board[STORE[other(me)]]) * 10 : search(s.board, s.extra ? me : other(me), me, s.extra ? depth : depth - 1, -Infinity, Infinity)) + random() * (level === 'easy' ? 4 : 0.1);
        if (value > bestValue) {
            bestValue = value;
            best = pit;
        }
    }
    return best;
}
