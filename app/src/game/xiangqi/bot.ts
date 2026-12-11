/** Георги at „Китайски шах“: alpha-beta to a depth by level, captures searched on at the leaves. Pure. */
import { ADVISOR, CANNON, CHARIOT, COLS, ELEPHANT, GENERAL, HORSE, SOLDIER, fileOf, legalMoves, otherSide, rankOf, signOf, type Board, type Move, type Side } from './rules';

const VALUE: Readonly<Record<number, number>> = { [GENERAL]: 0, [ADVISOR]: 200, [ELEPHANT]: 200, [HORSE]: 400, [CHARIOT]: 900, [CANNON]: 450, [SOLDIER]: 100 };
const MATE = 100_000;

export const LEVELS: Readonly<Record<string, { depth: number; random: number }>> = {
    easy: { depth: 1, random: 0.3 },
    medium: { depth: 2, random: 0 },
    hard: { depth: 3, random: 0 },
};

/** A piece's worth where it stands, from red's view (+) or black's (−). */
function worth(piece: number, sq: number): number {
    const type = Math.abs(piece);
    const red = piece > 0;
    const rank = rankOf(sq);
    const file = fileOf(sq);
    /** Ranks gone forward from its own back rank. */
    const forward = red ? 9 - rank : rank;
    let v = VALUE[type] ?? 0;
    if (type === SOLDIER) v += forward >= 5 ? 100 + (forward >= 7 ? 40 : 0) - Math.abs(file - 4) * 8 : 0;
    if (type === HORSE) v += (4 - Math.abs(file - 4)) * 6 + Math.min(forward, 6) * 5;
    if (type === CANNON && file === 4) v += 15;
    if (type === CHARIOT) v += Math.min(forward, 6) * 4;
    return red ? v : -v;
}

/** The board's worth for `side`. */
export function evaluate(board: Board, side: Side): number {
    let v = 0;
    for (let sq = 0; sq < board.length; sq++) if (board[sq]) v += worth(board[sq], sq);
    return v * signOf(side);
}

/** Captures first, biggest victim by smallest attacker. */
function ordered(board: Board, moves: Move[]): Move[] {
    const key = (m: Move) => (board[m.to] ? 10 * (VALUE[Math.abs(board[m.to])] ?? 0) - (VALUE[Math.abs(board[m.from])] ?? 0) : -100_000);
    return moves.map((m) => ({ m, k: key(m) })).sort((a, b) => b.k - a.k).map((x) => x.m);
}

function make(board: Board, m: Move): number {
    const taken = board[m.to];
    board[m.to] = board[m.from];
    board[m.from] = 0;
    return taken;
}

function unmake(board: Board, m: Move, taken: number): void {
    board[m.from] = board[m.to];
    board[m.to] = taken;
}

/** Only captures, until the position is quiet (or a few plies on). */
function quiet(board: Board, side: Side, alpha: number, beta: number, left: number): number {
    const stand = evaluate(board, side);
    if (stand >= beta || left === 0) return stand;
    if (stand > alpha) alpha = stand;
    const captures = ordered(board, legalMoves(board, side).filter((m) => board[m.to] !== 0));
    for (const m of captures) {
        const taken = make(board, m);
        const v = -quiet(board, otherSide(side), -beta, -alpha, left - 1);
        unmake(board, m, taken);
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
    }
    return alpha;
}

function search(board: Board, side: Side, depth: number, alpha: number, beta: number, ply: number): number {
    const moves = legalMoves(board, side);
    if (!moves.length) return -MATE + ply;
    if (depth === 0) return quiet(board, side, alpha, beta, 4);
    let best = -Infinity;
    for (const m of ordered(board, moves)) {
        const taken = make(board, m);
        const v = -search(board, otherSide(side), depth - 1, -beta, -alpha, ply + 1);
        unmake(board, m, taken);
        if (v > best) best = v;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
    }
    return best;
}

/** The move for `side` at a level, or null without a legal move. */
export function botMove(board: Board, side: Side, level: string, random: () => number): Move | null {
    const { depth, random: chance } = LEVELS[level] ?? LEVELS.medium;
    const moves = legalMoves(board, side);
    if (!moves.length) return null;
    if (random() < chance) return moves[Math.floor(random() * moves.length) % moves.length];
    const b = [...board];
    let best = -Infinity;
    let chosen: Move[] = [];
    for (const m of ordered(b, moves)) {
        const taken = make(b, m);
        const v = -search(b, otherSide(side), depth - 1, -Infinity, -best + 1, 1);
        unmake(b, m, taken);
        if (v > best) {
            best = v;
            chosen = [m];
        } else if (v === best) chosen.push(m);
    }
    return chosen[Math.floor(random() * chosen.length) % chosen.length];
}

export { COLS };
