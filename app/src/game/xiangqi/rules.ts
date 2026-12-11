/**
 * „Китайски шах“ (xiangqi) as pure functions. The board is 9 files × 10 ranks of points, index = rank × 9 +
 * file, rank 0 at the top (black, Георги), rank 9 at the bottom (red, the player, who moves first). A piece
 * is a number: + red, − black; 1 general, 2 advisor, 3 elephant, 4 horse, 5 chariot, 6 cannon, 7 soldier.
 * The side to move without a legal move loses (mate and stalemate alike); generals may never face each other.
 */

export const COLS = 9;
export const ROWS = 10;
export const GENERAL = 1;
export const ADVISOR = 2;
export const ELEPHANT = 3;
export const HORSE = 4;
export const CHARIOT = 5;
export const CANNON = 6;
export const SOLDIER = 7;

export type Side = 'red' | 'black';
export type Board = number[];

export interface Move {
    from: number;
    to: number;
}

export const otherSide = (side: Side): Side => (side === 'red' ? 'black' : 'red');
export const signOf = (side: Side) => (side === 'red' ? 1 : -1);
export const sideOf = (piece: number): Side | null => (piece > 0 ? 'red' : piece < 0 ? 'black' : null);
export const rankOf = (sq: number) => Math.floor(sq / COLS);
export const fileOf = (sq: number) => sq % COLS;
const at = (rank: number, file: number) => rank * COLS + file;
const onBoard = (rank: number, file: number) => rank >= 0 && rank < ROWS && file >= 0 && file < COLS;

const BACK = [CHARIOT, HORSE, ELEPHANT, ADVISOR, GENERAL, ADVISOR, ELEPHANT, HORSE, CHARIOT];

export function startBoard(): Board {
    const b = new Array<number>(COLS * ROWS).fill(0);
    BACK.forEach((p, f) => {
        b[at(9, f)] = p;
        b[at(0, f)] = -p;
    });
    for (const f of [1, 7]) {
        b[at(7, f)] = CANNON;
        b[at(2, f)] = -CANNON;
    }
    for (const f of [0, 2, 4, 6, 8]) {
        b[at(6, f)] = SOLDIER;
        b[at(3, f)] = -SOLDIER;
    }
    return b;
}

const inPalace = (side: Side, rank: number, file: number) => file >= 3 && file <= 5 && (side === 'red' ? rank >= 7 : rank <= 2);
/** Still on its own side of the river. */
const ownHalf = (side: Side, rank: number) => (side === 'red' ? rank >= 5 : rank <= 4);
const ORTHO: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];
const DIAG: readonly [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];
/** Horse moves as (rank, file) with the leg that blocks them. */
const HORSE_STEPS: readonly { d: [number, number]; leg: [number, number] }[] = [
    { d: [-2, -1], leg: [-1, 0] },
    { d: [-2, 1], leg: [-1, 0] },
    { d: [2, -1], leg: [1, 0] },
    { d: [2, 1], leg: [1, 0] },
    { d: [-1, -2], leg: [0, -1] },
    { d: [1, -2], leg: [0, -1] },
    { d: [-1, 2], leg: [0, 1] },
    { d: [1, 2], leg: [0, 1] },
];

/** Moves by the piece's own rules, before the check test. */
export function pseudoMoves(board: readonly number[], side: Side): Move[] {
    const s = signOf(side);
    const moves: Move[] = [];
    const mine = (p: number) => p * s > 0;
    const add = (from: number, r: number, f: number) => {
        if (!onBoard(r, f)) return;
        const to = at(r, f);
        if (!mine(board[to])) moves.push({ from, to });
    };
    board.forEach((piece, from) => {
        if (!mine(piece)) return;
        const r = rankOf(from);
        const f = fileOf(from);
        switch (Math.abs(piece)) {
            case GENERAL:
                for (const [dr, df] of ORTHO) if (inPalace(side, r + dr, f + df)) add(from, r + dr, f + df);
                break;
            case ADVISOR:
                for (const [dr, df] of DIAG) if (inPalace(side, r + dr, f + df)) add(from, r + dr, f + df);
                break;
            case ELEPHANT:
                for (const [dr, df] of DIAG) {
                    const rr = r + 2 * dr;
                    const ff = f + 2 * df;
                    if (onBoard(rr, ff) && ownHalf(side, rr) && board[at(r + dr, f + df)] === 0) add(from, rr, ff);
                }
                break;
            case HORSE:
                for (const { d, leg } of HORSE_STEPS) {
                    const rr = r + d[0];
                    const ff = f + d[1];
                    if (onBoard(rr, ff) && board[at(r + leg[0], f + leg[1])] === 0) add(from, rr, ff);
                }
                break;
            case CHARIOT:
            case CANNON: {
                const cannon = Math.abs(piece) === CANNON;
                for (const [dr, df] of ORTHO) {
                    let rr = r + dr;
                    let ff = f + df;
                    let screen = false;
                    while (onBoard(rr, ff)) {
                        const t = board[at(rr, ff)];
                        if (!screen) {
                            if (t === 0) moves.push({ from, to: at(rr, ff) });
                            else {
                                if (!cannon && !mine(t)) moves.push({ from, to: at(rr, ff) });
                                if (!cannon) break;
                                screen = true;
                            }
                        } else if (t !== 0) {
                            if (!mine(t)) moves.push({ from, to: at(rr, ff) });
                            break;
                        }
                        rr += dr;
                        ff += df;
                    }
                }
                break;
            }
            case SOLDIER: {
                const ahead = side === 'red' ? -1 : 1;
                add(from, r + ahead, f);
                if (!ownHalf(side, r)) {
                    add(from, r, f - 1);
                    add(from, r, f + 1);
                }
                break;
            }
        }
    });
    return moves;
}

export function generalOf(board: readonly number[], side: Side): number {
    return board.indexOf(GENERAL * signOf(side));
}

/** Whether `sq` is attacked by `by` (chariots, cannons, horses, soldiers; generals facing count too). */
export function attacked(board: readonly number[], sq: number, by: Side): boolean {
    const s = signOf(by);
    const r = rankOf(sq);
    const f = fileOf(sq);
    for (const [dr, df] of ORTHO) {
        let rr = r + dr;
        let ff = f + df;
        let screens = 0;
        while (onBoard(rr, ff)) {
            const t = board[at(rr, ff)];
            if (t !== 0) {
                if (screens === 0 && (t === CHARIOT * s || (t === GENERAL * s && df === 0))) return true;
                if (screens === 1 && t === CANNON * s) return true;
                screens++;
                if (screens > 1) break;
            }
            rr += dr;
            ff += df;
        }
    }
    for (const { d, leg } of HORSE_STEPS) {
        // a horse at sq − d reaches sq if its own leg (next to it, towards sq) is free
        const hr = r - d[0];
        const hf = f - d[1];
        if (!onBoard(hr, hf) || board[at(hr, hf)] !== HORSE * s) continue;
        if (board[at(hr + leg[0], hf + leg[1])] === 0) return true;
    }
    const behind = by === 'red' ? 1 : -1; // a soldier attacks forwards: red from below, black from above
    if (onBoard(r + behind, f) && board[at(r + behind, f)] === SOLDIER * s) return true;
    for (const df of [-1, 1]) {
        if (!onBoard(r, f + df) || board[at(r, f + df)] !== SOLDIER * s) continue;
        if (!ownHalf(by, r)) return true;
    }
    return false;
}

export function inCheck(board: readonly number[], side: Side): boolean {
    const g = generalOf(board, side);
    return g < 0 || attacked(board, g, otherSide(side));
}

export function apply(board: readonly number[], move: Move): Board {
    const b = [...board];
    b[move.to] = b[move.from];
    b[move.from] = 0;
    return b;
}

export function legalMoves(board: readonly number[], side: Side): Move[] {
    const out: Move[] = [];
    const b = [...board];
    for (const m of pseudoMoves(board, side)) {
        const taken = b[m.to];
        b[m.to] = b[m.from];
        b[m.from] = 0;
        if (!inCheck(b, side)) out.push(m);
        b[m.from] = b[m.to];
        b[m.to] = taken;
    }
    return out;
}

/** Moves from a perft walk (for the test): the number of move sequences of `depth`. */
export function perft(board: Board, side: Side, depth: number): number {
    if (depth === 0) return 1;
    let n = 0;
    for (const m of legalMoves(board, side)) n += depth === 1 ? 1 : perft(apply(board, m), otherSide(side), depth - 1);
    return n;
}
