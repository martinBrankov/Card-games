/**
 * Георги at „Четири в редица“: negamax with alpha-beta to a depth by level, the centre columns first,
 * windows of four for the score of a position. Pure (a source of random numbers breaks ties).
 */
import { COLUMNS, ROWS, WIN, landing, openColumns, other, winningLine, type Board, type Disc } from './rules';

/** How deep each level looks (its own moves and the player's), and how often it plays a random column. */
export const LEVELS: Readonly<Record<string, { depth: number; random: number }>> = {
    easy: { depth: 2, random: 0.35 },
    medium: { depth: 4, random: 0.12 },
    hard: { depth: 7, random: 0 },
};

const ORDER = [3, 2, 4, 1, 5, 0, 6];
const WIN_SCORE = 1_000_000;

/** Every window of four places (rows, columns, both diagonals). */
const WINDOWS: number[][] = (() => {
    const list: number[][] = [];
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLUMNS; c++)
            for (const [dr, dc] of [
                [0, 1],
                [1, 0],
                [1, 1],
                [1, -1],
            ]) {
                const w: number[] = [];
                for (let k = 0; k < WIN; k++) {
                    const rr = r + dr * k;
                    const cc = c + dc * k;
                    if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLUMNS) break;
                    w.push(rr * COLUMNS + cc);
                }
                if (w.length === WIN) list.push(w);
            }
    return list;
})();

/** The position for `me`: open threes and twos in windows, discs in the centre column. */
export function score(board: readonly Disc[], me: 1 | 2): number {
    const you = other(me);
    let s = 0;
    for (let r = 0; r < ROWS; r++) if (board[r * COLUMNS + 3] === me) s += 3;
    for (const w of WINDOWS) {
        let mine = 0;
        let theirs = 0;
        for (const p of w) {
            if (board[p] === me) mine++;
            else if (board[p] === you) theirs++;
        }
        if (mine && theirs) continue;
        if (mine === 3) s += 5;
        else if (mine === 2) s += 2;
        if (theirs === 3) s -= 4;
        else if (theirs === 2) s -= 1;
    }
    return s;
}

function negamax(board: Disc[], me: 1 | 2, depth: number, alpha: number, beta: number): number {
    const moves = ORDER.filter((c) => board[c] === 0);
    if (!moves.length) return 0;
    if (depth === 0) return score(board, me);
    let best = -Infinity;
    for (const c of moves) {
        const cell = landing(board, c);
        board[cell] = me;
        const value = winningLine(board, cell).length ? WIN_SCORE + depth : -negamax(board, other(me), depth - 1, -beta, -alpha);
        board[cell] = 0;
        if (value > best) best = value;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
    }
    return best;
}

/** The columns with the best value for `me` at `depth`. */
export function bestColumns(board: readonly Disc[], me: 1 | 2, depth: number): number[] {
    const b = [...board];
    let best = -Infinity;
    let columns: number[] = [];
    for (const c of ORDER.filter((col) => b[col] === 0)) {
        const cell = landing(b, c);
        b[cell] = me;
        const value = winningLine(b, cell).length ? WIN_SCORE + depth : -negamax(b, other(me), depth - 1, -Infinity, Infinity);
        b[cell] = 0;
        if (value > best) {
            best = value;
            columns = [c];
        } else if (value === best) columns.push(c);
    }
    return columns;
}

/** A column that wins at once for `who`, or null. */
export function winningColumn(board: readonly Disc[], who: 1 | 2): number | null {
    const b = [...board];
    for (const c of openColumns(b)) {
        const cell = landing(b, c);
        b[cell] = who;
        const wins = winningLine(b, cell).length > 0;
        b[cell] = 0;
        if (wins) return c;
    }
    return null;
}

export function botColumn(board: readonly Disc[], me: 1 | 2, level: string, random: () => number): number {
    const { depth, random: chance } = LEVELS[level] ?? LEVELS.medium;
    const win = winningColumn(board, me);
    if (win !== null) return win;
    const open = openColumns(board);
    if (random() < chance) return open[Math.floor(random() * open.length) % open.length];
    const best = bestColumns(board, me, depth);
    return best[Math.floor(random() * best.length) % best.length];
}

export type { Board };
