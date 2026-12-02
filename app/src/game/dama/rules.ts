/**
 * Дама (Russian / Bulgarian draughts) on an 8 × 8 board, as pure functions.
 *
 * Squares a1 = 0 … h8 = 63 (like the chess board); pieces stand on the dark squares
 * ((file + rank) even). White starts at the bottom (ranks 1–3), black at the top (6–8).
 * - A man moves one square diagonally forward and captures forward and backward.
 * - A king (дама) slides any distance diagonally and captures from a distance (flying king).
 * - Capturing is compulsory; any capture may be chosen, but a capture goes on while it can.
 *   Pieces taken stay on the board until the move ends and cannot be jumped twice.
 * - A man that reaches the last rank becomes a king, also in the middle of a capture, and goes on as a king.
 * - Who cannot move (no pieces or all blocked) loses. Draw: three times the same position, or 30 moves
 *   in a row (15 each) with kings only moving and nothing taken.
 */

export type Color = 'w' | 'b';
export type Piece = 'wM' | 'wK' | 'bM' | 'bK';
export type Board = (Piece | null)[];

export interface Position {
    board: Board;
    turn: Color;
    /** Plies in a row with no capture and no man moved (draw at QUIET_LIMIT). */
    quiet: number;
}

export interface Move {
    from: number;
    to: number;
    piece: Piece;
    /** Every square the piece lands on, in order (the last one is `to`). */
    path: number[];
    /** Squares of the pieces taken, in order. */
    captured: number[];
    /** The pieces taken. */
    taken: Piece[];
    /** The man became a king during this move. */
    promotes: boolean;
}

export type EndReason = 'noMoves' | 'noPieces' | 'repetition' | 'quiet' | 'timeout' | 'resign' | 'agreed';

export interface Outcome {
    winner: Color | null;
    reason: EndReason;
}

export const QUIET_LIMIT = 30;
const DIRS: readonly [number, number][] = [[1, 1], [-1, 1], [1, -1], [-1, -1]];

export const colorOf = (p: Piece): Color => p[0] as Color;
export const isKing = (p: Piece): boolean => p[1] === 'K';
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const fileOf = (sq: number) => sq % 8;
export const rankOf = (sq: number) => Math.floor(sq / 8);
export const isDark = (sq: number) => (fileOf(sq) + rankOf(sq)) % 2 === 0;
const at = (file: number, rank: number) => (file >= 0 && file < 8 && rank >= 0 && rank < 8 ? file + 8 * rank : -1);
const lastRank = (c: Color) => (c === 'w' ? 7 : 0);
const kingOf = (c: Color): Piece => (c === 'w' ? 'wK' : 'bK');

/** 12 men each on the dark squares; white moves first. */
export function initialPosition(): Position {
    const board: Board = Array(64).fill(null);
    for (let sq = 0; sq < 64; sq++) {
        if (!isDark(sq)) continue;
        if (rankOf(sq) <= 2) board[sq] = 'wM';
        else if (rankOf(sq) >= 5) board[sq] = 'bM';
    }
    return { board, turn: 'w', quiet: 0 };
}

/** All legal moves of the side to move: captures if there are any, otherwise plain moves. */
export function legalMoves(pos: Position): Move[] {
    const captures: Move[] = [];
    const quiet: Move[] = [];
    for (let sq = 0; sq < 64; sq++) {
        const p = pos.board[sq];
        if (!p || colorOf(p) !== pos.turn) continue;
        captureMoves(pos.board, sq, p, captures);
        if (!captures.length) plainMoves(pos.board, sq, p, quiet);
    }
    return captures.length ? captures : quiet;
}

/** The legal move from → to (the first one, if two captures end on the same square). */
export function findMove(pos: Position, from: number, to: number): Move | null {
    return legalMoves(pos).find((m) => m.from === from && m.to === to) ?? null;
}

function plainMoves(board: Board, from: number, piece: Piece, out: Move[]): void {
    const f = fileOf(from);
    const r = rankOf(from);
    const forward = colorOf(piece) === 'w' ? 1 : -1;
    for (const [df, dr] of DIRS) {
        if (!isKing(piece)) {
            if (dr !== forward) continue;
            const to = at(f + df, r + dr);
            if (to >= 0 && !board[to]) out.push(simple(from, to, piece));
            continue;
        }
        for (let k = 1; ; k++) {
            const to = at(f + df * k, r + dr * k);
            if (to < 0 || board[to]) break;
            out.push(simple(from, to, piece));
        }
    }
}

function simple(from: number, to: number, piece: Piece): Move {
    const promotes = !isKing(piece) && rankOf(to) === lastRank(colorOf(piece));
    return { from, to, piece, path: [to], captured: [], taken: [], promotes };
}

/** Every complete capture sequence of the piece on `from` (depth-first over the jumps). */
function captureMoves(board: Board, from: number, piece: Piece, out: Move[]): void {
    const color = colorOf(piece);
    const free = (sq: number) => sq >= 0 && (!board[sq] || sq === from); // the moving piece has left `from`

    const jumps = (sq: number, king: boolean, captured: number[]): { over: number; land: number[] }[] => {
        const f = fileOf(sq);
        const r = rankOf(sq);
        const result: { over: number; land: number[] }[] = [];
        for (const [df, dr] of DIRS) {
            let k = 1;
            let over = -1;
            // a king may run up to the piece it takes; a man takes the next square only
            for (; ; k++) {
                const s = at(f + df * k, r + dr * k);
                if (s < 0) break;
                if (free(s)) {
                    if (!king) break;
                    continue;
                }
                const p = board[s]!;
                if (colorOf(p) !== color && !captured.includes(s)) over = s;
                break;
            }
            if (over < 0) continue;
            const land: number[] = [];
            for (let j = k + 1; ; j++) {
                const s = at(f + df * j, r + dr * j);
                if (s < 0 || !free(s)) break;
                land.push(s);
                if (!king) break;
            }
            if (land.length) result.push({ over, land });
        }
        return result;
    };

    const walk = (sq: number, king: boolean, path: number[], captured: number[]) => {
        const options = jumps(sq, king, captured);
        let continued = false;
        for (const { over, land } of options) {
            const next = [...captured, over];
            // a king must land where it can take again, if there is such a square
            const going = land.filter((s) => jumps(s, king || rankOf(s) === lastRank(color), next).length > 0);
            for (const s of going.length ? going : land) {
                continued = true;
                const crowned = king || rankOf(s) === lastRank(color);
                walk(s, crowned, [...path, s], next);
            }
        }
        if (!continued && captured.length) {
            out.push({
                from,
                to: sq,
                piece,
                path,
                captured,
                taken: captured.map((s) => board[s]!),
                promotes: !isKing(piece) && king,
            });
        }
    };
    walk(from, isKing(piece), [], []);
}

/** The position after a legal move. */
export function makeMove(pos: Position, move: Move): Position {
    const board = [...pos.board];
    board[move.from] = null;
    for (const s of move.captured) board[s] = null;
    board[move.to] = move.promotes ? kingOf(colorOf(move.piece)) : move.piece;
    const quiet = move.captured.length || !isKing(move.piece) ? 0 : pos.quiet + 1;
    return { board, turn: other(pos.turn), quiet };
}

export function positionKey(pos: Position): string {
    return `${pos.turn}:${pos.board.map((p) => p ?? '.').join('')}`;
}

export function count(board: Board, color: Color): { men: number; kings: number } {
    let men = 0;
    let kings = 0;
    for (const p of board) {
        if (!p || colorOf(p) !== color) continue;
        if (isKing(p)) kings++;
        else men++;
    }
    return { men, kings };
}

/** How the game stands after a move (null: it goes on). `history` holds the keys before this position. */
export function outcome(pos: Position, history: readonly string[]): Outcome | null {
    const mine = count(pos.board, pos.turn);
    if (mine.men + mine.kings === 0) return { winner: other(pos.turn), reason: 'noPieces' };
    if (!legalMoves(pos).length) return { winner: other(pos.turn), reason: 'noMoves' };
    const key = positionKey(pos);
    if (history.filter((k) => k === key).length >= 2) return { winner: null, reason: 'repetition' };
    if (pos.quiet >= QUIET_LIMIT) return { winner: null, reason: 'quiet' };
    return null;
}

/** Board from a picture like the one in the tests: 8 rows top (rank 8) to bottom, „w b W B .“ per dark square or per square. */
export function boardFrom(rows: string[]): Board {
    const board: Board = Array(64).fill(null);
    const codes: Record<string, Piece> = { w: 'wM', W: 'wK', b: 'bM', B: 'bK' };
    rows.forEach((row, i) => {
        const cells = row.replace(/\s+/g, '');
        for (let f = 0; f < 8; f++) {
            const c = cells[f];
            if (c && codes[c]) board[f + 8 * (7 - i)] = codes[c];
        }
    });
    return board;
}
