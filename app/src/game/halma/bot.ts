/** Георги at „Китайска дама“: the move that brings his marbles nearest the target, looking one move further on hard. Pure. */
import { HOLES, ROWS, TARGET, allMoves, distance, hasWon, type Board, type Move, type Side } from './rules';

const after = (board: Board, move: Move): Board => {
    const b = [...board];
    b[move.to] = b[move.from];
    b[move.from] = 0;
    return b;
};

/** Progress of a move (rows gained), with a nudge for the rearmost marbles and against leaving the target point. */
function gain(board: Board, side: Side, move: Move): number {
    const next = after(board, move);
    if (hasWon(next, side)) return 1000;
    let v = distance(board, side) - distance(next, side);
    const target = TARGET[side];
    if (target.includes(move.from) && !target.includes(move.to)) v -= 3;
    // moving a marble from far behind is worth a little more: nobody is left alone at the back
    const rowOf = (i: number) => (side === 'bot' ? ROWS - 1 - HOLES[i].row : HOLES[i].row);
    v += rowOf(move.from) * 0.04;
    return v;
}

/** easy: a random forward move; medium: the best gain; hard: the best gain plus the best follow-up. */
export function botMove(board: Board, side: Side, level: string, random: () => number): Move | null {
    const moves = allMoves(board, side);
    if (!moves.length) return null;
    const scored = moves.map((m) => ({ m, v: gain(board, side, m) }));
    if (level === 'easy') {
        const forward = scored.filter((s) => s.v > 0.5);
        const pool = forward.length && random() < 0.8 ? forward : scored;
        return pool[Math.floor(random() * pool.length) % pool.length].m;
    }
    let best = -Infinity;
    let chosen: Move[] = [];
    for (const { m, v } of scored) {
        let total = v;
        if (level === 'hard' && v > -1 && v < 1000) {
            const next = after(board, m);
            const follow = allMoves(next, side).reduce((top, f) => Math.max(top, gain(next, side, f)), -Infinity);
            total += 0.6 * Math.max(0, follow);
        }
        if (total > best + 1e-9) {
            best = total;
            chosen = [m];
        } else if (Math.abs(total - best) <= 1e-9) chosen.push(m);
    }
    return chosen[Math.floor(random() * chosen.length) % chosen.length];
}
