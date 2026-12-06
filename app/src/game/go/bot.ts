import { KOMI, NEIGHBOURS, POINTS, SIZE, group, isEye, other, play, score, sensibleMoves, type Board, type Stone } from './rules';

/** Random games per candidate move, per level (0 = no reading: simple rules of thumb). */
export const PLAYOUTS: Record<string, number> = { easy: 0, medium: 4, hard: 9 };

/** Plays random sensible moves to the end; true when `me` wins on area with komi. */
function playout(start: Board, toMove: 1 | 2, me: 1 | 2, random: () => number): boolean {
    let board = start;
    let color = toMove;
    let passes = 0;
    for (let n = 0; n < POINTS * 2 && passes < 2; n++) {
        let moved = false;
        // a few random tries, then a full scan
        for (let t = 0; t < 12 && !moved; t++) {
            const p = Math.floor(random() * POINTS);
            if (board[p] || isEye(board, p, color)) continue;
            const r = play(board, p, color);
            if (r) {
                board = r.board;
                moved = true;
            }
        }
        if (!moved) {
            const options = sensibleMoves(board, color, null);
            if (options.length) {
                board = play(board, options[Math.floor(random() * options.length)], color)!.board;
                moved = true;
            }
        }
        passes = moved ? 0 : passes + 1;
        color = other(color);
    }
    const s = score(board);
    const margin = s.black - s.white - KOMI;
    return me === 1 ? margin > 0 : margin < 0;
}

/** Rules of thumb: take stones, save a group in atari, else near the other's stones, else the middle. */
function heuristic(board: Board, me: 1 | 2, moves: number[], random: () => number): number {
    let best = moves[0];
    let bestScore = -Infinity;
    for (const p of moves) {
        const r = play(board, p, me)!;
        let s = r.captured.length * 10;
        for (const n of NEIGHBOURS[p]) {
            if (board[n] === me) {
                const before = libertiesOf(board, n);
                if (before === 1) s += 8; // saving a group in atari
            }
            if (board[n] === other(me)) s += 1.5;
        }
        const after = libertiesOf(r.board, p);
        if (after === 1) s -= 6; // own stone left in atari
        const rr = Math.floor(p / SIZE);
        const cc = p % SIZE;
        if (rr === 0 || rr === SIZE - 1 || cc === 0 || cc === SIZE - 1) s -= 1;
        s += random() * 2;
        if (s > bestScore) {
            bestScore = s;
            best = p;
        }
    }
    return best;
}

function libertiesOf(board: readonly Stone[], p: number): number {
    const { stones } = group(board, p);
    const free = new Set<number>();
    for (const s of stones) for (const n of NEIGHBOURS[s]) if (board[n] === 0) free.add(n);
    return free.size;
}

/**
 * Георги's move, or null to pass. With reading (medium / hard) every sensible move is tried in random
 * games and the one that wins most is played; he passes when nothing helps or the player has passed
 * and he is ahead.
 */
export function botMove(board: Board, me: 1 | 2, level: string, ko: Board | null, opponentPassed: boolean, random: () => number = Math.random): number | null {
    const moves = sensibleMoves(board, me, ko);
    if (!moves.length) return null;
    const s = score(board);
    const margin = (s.black - s.white - KOMI) * (me === 1 ? 1 : -1);
    if (opponentPassed && margin > 0) return null;
    const runs = PLAYOUTS[level] ?? PLAYOUTS.medium;
    if (!runs) return heuristic(board, me, moves, random);
    let best: number | null = null;
    let bestRate = -1;
    for (const p of moves) {
        const after = play(board, p, me, ko)!.board;
        let wins = 0;
        for (let i = 0; i < runs; i++) if (playout(after, other(me), me, random)) wins++;
        const rate = wins / runs + random() * 0.01;
        if (rate > bestRate) {
            bestRate = rate;
            best = p;
        }
    }
    // nothing helps any more: pass instead of filling the board
    if (bestRate < 0.02 && opponentPassed) return null;
    return best;
}
