import { VALUES, colorOf, fileOf, inCheck, legalMoves, makeMove, rankOf, typeOf, type Color, type Move, type Piece, type Position } from './rules';

/**
 * The chess bot: alpha-beta search a few moves deep, then captures only (so it does not stop
 * in the middle of an exchange). Evaluation: material + where the pieces stand.
 */

const MATE = 100_000;

/** Bonus by square for each piece, from white's side (rank 0 = white's back rank). */
const CENTER = (sq: number) => 3.5 - Math.max(Math.abs(fileOf(sq) - 3.5), Math.abs(rankOf(sq) - 3.5));

function placeBonus(piece: Piece, sq: number, endgame: boolean): number {
    const rank = colorOf(piece) === 'w' ? rankOf(sq) : 7 - rankOf(sq);
    const center = CENTER(sq);
    switch (typeOf(piece)) {
        case 'P':
            return rank * (endgame ? 14 : 6) + (center > 2 ? 10 : 0);
        case 'N':
            return center * 10 - (rank === 0 ? 10 : 0);
        case 'B':
            return center * 6 - (rank === 0 ? 8 : 0);
        case 'R':
            return rank === 6 ? 15 : 0;
        case 'Q':
            return center * 3;
        case 'K':
            return endgame ? center * 10 : rank === 0 ? 10 - center * 6 : -20;
    }
}

/** Score for white (centipawns). */
export function evaluate(pos: Position): number {
    const pieces = pos.board.filter((p): p is Piece => p !== null && typeOf(p) !== 'K' && typeOf(p) !== 'P');
    const endgame = pieces.reduce((s, p) => s + VALUES[typeOf(p)], 0) <= 2600;
    let score = 0;
    pos.board.forEach((p, sq) => {
        if (!p) return;
        const sign = colorOf(p) === 'w' ? 1 : -1;
        score += sign * (VALUES[typeOf(p)] + placeBonus(p, sq, endgame));
    });
    return score;
}

/** Captures first, the most valuable victim by the cheapest attacker (and promotions). */
function ordered(moves: Move[]): Move[] {
    const key = (m: Move) => (m.captured ? 10 * VALUES[typeOf(m.captured)] - VALUES[typeOf(m.piece)] : 0) + (m.promotion ? VALUES[m.promotion] : 0);
    return [...moves].sort((a, b) => key(b) - key(a));
}

function quiesce(pos: Position, alpha: number, beta: number, depth: number): number {
    const sign = pos.turn === 'w' ? 1 : -1;
    const stand = sign * evaluate(pos);
    if (stand >= beta || depth === 0) return stand;
    alpha = Math.max(alpha, stand);
    for (const m of ordered(legalMoves(pos).filter((x) => x.captured || x.promotion))) {
        const score = -quiesce(makeMove(pos, m), -beta, -alpha, depth - 1);
        if (score >= beta) return score;
        alpha = Math.max(alpha, score);
    }
    return alpha;
}

function search(pos: Position, depth: number, alpha: number, beta: number, ply: number): number {
    const moves = legalMoves(pos);
    if (moves.length === 0) return inCheck(pos) ? -MATE + ply : 0;
    if (depth === 0) return quiesce(pos, alpha, beta, 4);
    let best = -Infinity;
    for (const m of ordered(moves)) {
        const score = -search(makeMove(pos, m), depth - 1, -beta, -alpha, ply + 1);
        best = Math.max(best, score);
        alpha = Math.max(alpha, score);
        if (alpha >= beta) break;
    }
    return best;
}

/**
 * The bot's move: the best by the search, picked at random among (nearly) equal ones so
 * games differ. `random` is for tests.
 */
export function chooseMove(pos: Position, depth = 3, random: () => number = Math.random): Move | null {
    const moves = ordered(legalMoves(pos));
    if (!moves.length) return null;
    let alpha = -Infinity;
    const scored: { move: Move; score: number }[] = [];
    for (const m of moves) {
        const score = -search(makeMove(pos, m), depth - 1, -Infinity, -alpha + 15, 1);
        scored.push({ move: m, score });
        alpha = Math.max(alpha, score);
    }
    const near = scored.filter((s) => s.score >= alpha - 10);
    return near[Math.floor(random() * near.length)].move;
}

/**
 * Every legal move with its score for the side to move (centipawns, a full search `depth` deep), best first. Slower
 * than `chooseMove` (no cut between root moves): for players that choose like people, by skill (server/platform/bots).
 */
export function rankMoves(pos: Position, depth = 2): { move: Move; score: number }[] {
    return ordered(legalMoves(pos))
        .map((move) => ({ move, score: -search(makeMove(pos, move), depth - 1, -Infinity, Infinity, 1) }))
        .sort((a, b) => b.score - a.score);
}

/** Does the bot (playing `color`) take a draw? Only when it is not better. */
export function acceptsDraw(pos: Position, color: Color): boolean {
    const score = evaluate(pos) * (color === 'w' ? 1 : -1);
    return score <= 50;
}
