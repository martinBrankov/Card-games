import { colorOf, count, fileOf, isKing, legalMoves, makeMove, other, rankOf, type Color, type Move, type Position } from './rules';

const MAN = 100;
const KING = 320;
const WIN = 100_000;

/** Material and position from `color`'s side: kings, men that went forward, the centre, the back row kept. */
export function evaluate(pos: Position, color: Color): number {
    let score = 0;
    for (let sq = 0; sq < 64; sq++) {
        const p = pos.board[sq];
        if (!p) continue;
        const c = colorOf(p);
        const f = fileOf(sq);
        const r = rankOf(sq);
        let v: number;
        if (isKing(p)) {
            v = KING + (3.5 - Math.abs(3.5 - f)) * 2;
        } else {
            const advance = c === 'w' ? r : 7 - r;
            const home = advance === 0 ? 6 : 0;
            const centre = f >= 2 && f <= 5 ? 4 : 0;
            v = MAN + advance * 6 + home + centre;
        }
        score += c === color ? v : -v;
    }
    return score;
}

/** Captures first (more pieces taken first), then promotions: alpha-beta cuts more. */
function ordered(moves: Move[]): Move[] {
    return [...moves].sort((a, b) => b.captured.length - a.captured.length || Number(b.promotes) - Number(a.promotes));
}

function search(pos: Position, depth: number, alpha: number, beta: number, ply: number): number {
    const moves = legalMoves(pos);
    if (!moves.length) return -WIN + ply;
    // keep looking while there are captures, so the bot does not stop in the middle of an exchange
    if (depth <= 0 && !moves[0].captured.length) return evaluate(pos, pos.turn);
    if (depth <= -6) return evaluate(pos, pos.turn);
    let best = -Infinity;
    for (const move of ordered(moves)) {
        const score = -search(makeMove(pos, move), depth - 1, -beta, -alpha, ply + 1);
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
    }
    return best;
}

/** The bot's move: alpha-beta to `depth` plies (plus captures), a little randomness among equal moves. */
export function chooseMove(pos: Position, depth: number, random: () => number = Math.random): Move | null {
    const moves = legalMoves(pos);
    if (moves.length <= 1) return moves[0] ?? null;
    let best: Move[] = [];
    let bestScore = -Infinity;
    for (const move of ordered(moves)) {
        const score = -search(makeMove(pos, move), depth - 1, -Infinity, -bestScore + 1, 1);
        if (score > bestScore) {
            bestScore = score;
            best = [move];
        } else if (score === bestScore) {
            best.push(move);
        }
    }
    return best[Math.floor(random() * best.length)] ?? moves[0];
}

/** The bot takes a draw when it is not ahead. */
export function acceptsDraw(pos: Position, bot: Color): boolean {
    const mine = count(pos.board, bot);
    const theirs = count(pos.board, other(bot));
    return mine.men * MAN + mine.kings * KING <= theirs.men * MAN + theirs.kings * KING;
}
