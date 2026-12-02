import { ADJACENT, MILLS, legalMoves, makeMove, other, stage, steps, total, type Color, type Move, type Position } from './rules';

const WIN = 100_000;

/** From `color`'s side: pieces, mills, lines with two pieces and a hole, room to move. */
export function evaluate(pos: Position, color: Color): number {
    const side = (c: Color) => {
        let score = total(pos, c) * 100;
        for (const line of MILLS) {
            const mine = line.filter((p) => pos.board[p] === c).length;
            const empty = line.filter((p) => pos.board[p] === null).length;
            if (mine === 3) score += 14;
            else if (mine === 2 && empty === 1) score += 9;
        }
        if (stage(pos, c) === 'move') {
            let free = 0;
            pos.board.forEach((x, p) => {
                if (x === c) free += ADJACENT[p].filter((q) => pos.board[q] === null).length;
            });
            score += free * 3;
        }
        return score;
    };
    return side(color) - side(other(color));
}

/** Takings first (alpha-beta cuts more). */
const ordered = (moves: Move[]) => [...moves].sort((a, b) => Number(b.remove !== null) - Number(a.remove !== null));

function search(pos: Position, depth: number, alpha: number, beta: number, ply: number): number {
    if (total(pos, pos.turn) < 3 || !steps(pos).length) return -WIN + ply;
    if (depth === 0) return evaluate(pos, pos.turn);
    let best = -Infinity;
    for (const move of ordered(legalMoves(pos))) {
        const score = -search(makeMove(pos, move), depth - 1, -beta, -alpha, ply + 1);
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
    }
    return best;
}

/** The bot's move: alpha-beta `depth` plies deep, random among the best. */
export function chooseMove(pos: Position, depth: number, random: () => number = Math.random): Move | null {
    const moves = ordered(legalMoves(pos));
    if (moves.length <= 1) return moves[0] ?? null;
    let best: Move[] = [];
    let bestScore = -Infinity;
    for (const move of moves) {
        const score = -search(makeMove(pos, move), depth - 1, -Infinity, -bestScore + 1, 1);
        if (score > bestScore) {
            bestScore = score;
            best = [move];
        } else if (score === bestScore) best.push(move);
    }
    return best[Math.floor(random() * best.length)];
}

/** The bot takes a draw when it is not ahead in pieces. */
export function acceptsDraw(pos: Position, bot: Color): boolean {
    return total(pos, bot) <= total(pos, other(bot));
}
