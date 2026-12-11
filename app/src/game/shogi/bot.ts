/** Георги at „Шоги“: alpha-beta to a depth by level (plies, his own move included) and a capture search at the leaves. Pure. */
import { BISHOP, GOLD, HAND_KINDS, KING, KNIGHT, LANCE, PAWN, PROMOTED, ROOK, SILVER, apply, captureMoves, kindOf, legalMoves, otherSide, rankOf, signOf, type Move, type ShogiPosition, type Side } from './rules';

const VALUE: Readonly<Record<number, number>> = {
    [KING]: 0,
    [ROOK]: 1000,
    [BISHOP]: 850,
    [GOLD]: 550,
    [SILVER]: 500,
    [KNIGHT]: 350,
    [LANCE]: 300,
    [PAWN]: 100,
    [ROOK + PROMOTED]: 1250,
    [BISHOP + PROMOTED]: 1100,
    [SILVER + PROMOTED]: 560,
    [KNIGHT + PROMOTED]: 560,
    [LANCE + PROMOTED]: 560,
    [PAWN + PROMOTED]: 600,
};
const MATE = 100_000;

export const LEVELS: Readonly<Record<string, { depth: number; quiet: number; random: number }>> = {
    easy: { depth: 1, quiet: 0, random: 0.25 },
    medium: { depth: 2, quiet: 4, random: 0 },
    hard: { depth: 3, quiet: 4, random: 0 },
};

/** The position's worth for `side`: pieces on the board (a little more the further on), pieces in hand. */
export function evaluate(pos: ShogiPosition, side: Side): number {
    let v = 0;
    pos.board.forEach((piece, sq) => {
        if (!piece) return;
        const kind = kindOf(piece);
        const forward = piece > 0 ? 8 - rankOf(sq) : rankOf(sq);
        const w = (VALUE[kind] ?? 0) + (kind !== KING && kind !== GOLD ? forward * 4 : 0);
        v += piece > 0 ? w : -w;
    });
    for (const kind of HAND_KINDS) v += ((pos.hands.sente[kind] - pos.hands.gote[kind]) * (VALUE[kind] ?? 0) * 11) / 10;
    return v * signOf(side);
}

/** Captures and promotions first (biggest victim by smallest attacker), drops last. */
function ordered(pos: ShogiPosition, moves: Move[]): Move[] {
    const key = (m: Move) => {
        if (m.from === null) return -2000;
        const victim = pos.board[m.to] ? VALUE[kindOf(pos.board[m.to])] ?? 0 : 0;
        return victim * 10 - (VALUE[kindOf(pos.board[m.from])] ?? 0) / 10 + (m.promote ? 500 : 0) - (victim ? 0 : 1000);
    };
    return moves.map((m) => ({ m, k: key(m) })).sort((a, b) => b.k - a.k).map((x) => x.m);
}

function quiet(pos: ShogiPosition, side: Side, alpha: number, beta: number, left: number): number {
    const stand = evaluate(pos, side);
    if (stand >= beta || left <= 0) return stand;
    if (stand > alpha) alpha = stand;
    const captures = ordered(pos, captureMoves(pos, side));
    for (const m of captures) {
        const v = -quiet(apply(pos, side, m), otherSide(side), -beta, -alpha, left - 1);
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
    }
    return alpha;
}

function search(pos: ShogiPosition, side: Side, depth: number, quietDepth: number, alpha: number, beta: number, ply: number): number {
    const moves = legalMoves(pos, side);
    if (!moves.length) return -MATE + ply;
    if (depth === 0) return quietDepth ? quiet(pos, side, alpha, beta, quietDepth) : evaluate(pos, side);
    let best = -Infinity;
    for (const m of ordered(pos, moves)) {
        const v = -search(apply(pos, side, m), otherSide(side), depth - 1, quietDepth, -beta, -alpha, ply + 1);
        if (v > best) best = v;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
    }
    return best;
}

export function botMove(pos: ShogiPosition, side: Side, level: string, random: () => number): Move | null {
    const { depth, quiet: quietDepth, random: chance } = LEVELS[level] ?? LEVELS.medium;
    const moves = legalMoves(pos, side);
    if (!moves.length) return null;
    if (random() < chance) return moves[Math.floor(random() * moves.length) % moves.length];
    let best = -Infinity;
    let chosen: Move[] = [];
    for (const m of ordered(pos, moves)) {
        const v = -search(apply(pos, side, m), otherSide(side), depth - 1, quietDepth, -Infinity, -best + 1, 1);
        if (v > best) {
            best = v;
            chosen = [m];
        } else if (v === best) chosen.push(m);
    }
    return chosen[Math.floor(random() * chosen.length) % chosen.length];
}
