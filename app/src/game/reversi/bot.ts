import { count, legalMoves, other, play, type Disc } from './rules';

/** How much each place is worth: corners most, the places next to them least. */
const WEIGHTS = [
    100, -20, 10, 5, 5, 10, -20, 100,
    -20, -50, -2, -2, -2, -2, -50, -20,
    10, -2, 1, 1, 1, 1, -2, 10,
    5, -2, 1, 0, 0, 1, -2, 5,
    5, -2, 1, 0, 0, 1, -2, 5,
    10, -2, 1, 1, 1, 1, -2, 10,
    -20, -50, -2, -2, -2, -2, -50, -20,
    100, -20, 10, 5, 5, 10, -20, 100,
];

/** Search depth per level. */
export const DEPTH: Record<string, number> = { easy: 1, medium: 3, hard: 5 };

function evaluate(board: readonly Disc[], me: 1 | 2): number {
    const them = other(me);
    const mine = legalMoves(board, me).length;
    const theirs = legalMoves(board, them).length;
    if (!mine && !theirs) {
        const { black, white } = count(board);
        const diff = me === 1 ? black - white : white - black;
        return diff > 0 ? 10000 + diff : diff < 0 ? -10000 + diff : 0;
    }
    let score = 0;
    for (let i = 0; i < 64; i++) if (board[i] === me) score += WEIGHTS[i];
    else if (board[i] === them) score -= WEIGHTS[i];
    return score + (mine - theirs) * 5;
}

function search(board: readonly Disc[], toMove: 1 | 2, me: 1 | 2, depth: number, alpha: number, beta: number): number {
    if (depth === 0) return evaluate(board, me);
    const moves = legalMoves(board, toMove);
    if (!moves.length) {
        if (!legalMoves(board, other(toMove)).length) return evaluate(board, me);
        return search(board, other(toMove), me, depth - 1, alpha, beta);
    }
    if (toMove === me) {
        let best = -Infinity;
        for (const m of moves) {
            best = Math.max(best, search(play(board, m, toMove), other(toMove), me, depth - 1, alpha, beta));
            alpha = Math.max(alpha, best);
            if (alpha >= beta) break;
        }
        return best;
    }
    let best = Infinity;
    for (const m of moves) {
        best = Math.min(best, search(play(board, m, toMove), other(toMove), me, depth - 1, alpha, beta));
        beta = Math.min(beta, best);
        if (alpha >= beta) break;
    }
    return best;
}

/** Георги's move (null = he must pass). Easy plays the best of one look with some chance; harder levels look further. */
export function botMove(board: readonly Disc[], me: 1 | 2, level: string, random: () => number = Math.random): number | null {
    const moves = legalMoves(board, me);
    if (!moves.length) return null;
    const depth = DEPTH[level] ?? DEPTH.medium;
    const scored = moves.map((m) => ({ m, s: search(play(board, m, me), other(me), me, depth - 1, -Infinity, Infinity) + (level === 'easy' ? random() * 60 : random() * 0.5) }));
    scored.sort((a, b) => b.s - a.s);
    return scored[0].m;
}
