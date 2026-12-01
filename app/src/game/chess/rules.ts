/**
 * Chess rules as pure functions: the position, every legal move (castling, en passant,
 * promotion included), check, and how a game ends. No state, no drawing.
 *
 * Squares are 0 … 63: a1 = 0, b1 = 1 … h1 = 7, a2 = 8 … h8 = 63 (`file + 8 * rank`).
 */

export type Color = 'w' | 'b';
export type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
/** „wK“, „bP“… */
export type Piece = `${Color}${PieceType}`;

export interface Castling {
    wK: boolean;
    wQ: boolean;
    bK: boolean;
    bQ: boolean;
}

export interface Position {
    board: (Piece | null)[];
    turn: Color;
    castling: Castling;
    /** The square a pawn could be taken on en passant (behind a pawn that just moved two), or null. */
    enPassant: number | null;
    /** Half-moves since the last capture or pawn move (50-move rule). */
    halfmove: number;
    fullmove: number;
}

export interface Move {
    from: number;
    to: number;
    piece: Piece;
    captured: Piece | null;
    /** A pawn reaching the last rank becomes this. */
    promotion: PieceType | null;
    /** King side / queen side castling: the rook moves too. */
    castle: 'K' | 'Q' | null;
    enPassant: boolean;
}

export type EndReason = 'checkmate' | 'stalemate' | 'fiftyMoves' | 'material' | 'repetition' | 'timeout' | 'resign' | 'agreed';

export interface Outcome {
    /** null = draw. */
    winner: Color | null;
    reason: EndReason;
}

export const FILES = 'abcdefgh';

export function other(color: Color): Color {
    return color === 'w' ? 'b' : 'w';
}

export function colorOf(piece: Piece): Color {
    return piece[0] as Color;
}

export function typeOf(piece: Piece): PieceType {
    return piece[1] as PieceType;
}

export function fileOf(square: number): number {
    return square % 8;
}

export function rankOf(square: number): number {
    return Math.floor(square / 8);
}

/** 'e4' ↔ 28 */
export function squareName(square: number): string {
    return `${FILES[fileOf(square)]}${rankOf(square) + 1}`;
}

export function squareOf(name: string): number {
    return FILES.indexOf(name[0]) + 8 * (Number(name[1]) - 1);
}

const BACK_RANK: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

export function initialPosition(): Position {
    const board: (Piece | null)[] = Array(64).fill(null);
    for (let f = 0; f < 8; f++) {
        board[f] = `w${BACK_RANK[f]}`;
        board[8 + f] = 'wP';
        board[48 + f] = 'bP';
        board[56 + f] = `b${BACK_RANK[f]}`;
    }
    return { board, turn: 'w', castling: { wK: true, wQ: true, bK: true, bQ: true }, enPassant: null, halfmove: 0, fullmove: 1 };
}

// ---------------------------------------------------------------- attacks

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

function at(file: number, rank: number): number | null {
    return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? file + 8 * rank : null;
}

/** Is `square` attacked by any piece of `by`? */
export function attacked(board: readonly (Piece | null)[], square: number, by: Color): boolean {
    const f = fileOf(square);
    const r = rankOf(square);
    const is = (sq: number | null, ...types: PieceType[]) => sq !== null && board[sq] !== null && colorOf(board[sq]!) === by && types.includes(typeOf(board[sq]!));
    // pawns attack diagonally forward (from their side)
    const dir = by === 'w' ? -1 : 1;
    if (is(at(f - 1, r + dir), 'P') || is(at(f + 1, r + dir), 'P')) return true;
    if (KNIGHT.some(([df, dr]) => is(at(f + df, r + dr), 'N'))) return true;
    if (KING.some(([df, dr]) => is(at(f + df, r + dr), 'K'))) return true;
    const slide = (dirs: number[][], types: PieceType[]) =>
        dirs.some(([df, dr]) => {
            for (let i = 1; i < 8; i++) {
                const sq = at(f + df * i, r + dr * i);
                if (sq === null) return false;
                if (board[sq]) return is(sq, ...types);
            }
            return false;
        });
    return slide(ROOK_DIRS, ['R', 'Q']) || slide(BISHOP_DIRS, ['B', 'Q']);
}

export function kingSquare(board: readonly (Piece | null)[], color: Color): number {
    return board.indexOf(`${color}K`);
}

export function inCheck(pos: Position, color: Color = pos.turn): boolean {
    const king = kingSquare(pos.board, color);
    return king >= 0 && attacked(pos.board, king, other(color));
}

// ---------------------------------------------------------------- moves

function move(pos: Position, from: number, to: number, extra: Partial<Move> = {}): Move {
    return { from, to, piece: pos.board[from]!, captured: pos.board[to], promotion: null, castle: null, enPassant: false, ...extra };
}

/** Moves that follow how pieces move, without checking whether the own king is left in check. */
export function pseudoMoves(pos: Position): Move[] {
    const out: Move[] = [];
    const me = pos.turn;
    const { board } = pos;
    for (let sq = 0; sq < 64; sq++) {
        const piece = board[sq];
        if (!piece || colorOf(piece) !== me) continue;
        const f = fileOf(sq);
        const r = rankOf(sq);
        const add = (to: number | null) => {
            if (to === null) return false;
            const target = board[to];
            if (target && colorOf(target) === me) return false;
            out.push(move(pos, sq, to));
            return !target;
        };
        switch (typeOf(piece)) {
            case 'P': {
                const dir = me === 'w' ? 1 : -1;
                const start = me === 'w' ? 1 : 6;
                const last = me === 'w' ? 7 : 0;
                const pawnTo = (to: number, extra: Partial<Move> = {}) => {
                    if (rankOf(to) === last) for (const p of ['Q', 'R', 'B', 'N'] as PieceType[]) out.push(move(pos, sq, to, { ...extra, promotion: p }));
                    else out.push(move(pos, sq, to, extra));
                };
                const one = at(f, r + dir);
                if (one !== null && !board[one]) {
                    pawnTo(one);
                    const two = at(f, r + 2 * dir);
                    if (r === start && two !== null && !board[two]) pawnTo(two);
                }
                for (const df of [-1, 1]) {
                    const to = at(f + df, r + dir);
                    if (to === null) continue;
                    if (board[to] && colorOf(board[to]!) !== me) pawnTo(to);
                    else if (to === pos.enPassant) pawnTo(to, { enPassant: true, captured: `${other(me)}P` });
                }
                break;
            }
            case 'N':
                KNIGHT.forEach(([df, dr]) => add(at(f + df, r + dr)));
                break;
            case 'K':
                KING.forEach(([df, dr]) => add(at(f + df, r + dr)));
                out.push(...castlingMoves(pos, sq));
                break;
            default: {
                const type = typeOf(piece);
                const dirs = type === 'R' ? ROOK_DIRS : type === 'B' ? BISHOP_DIRS : [...ROOK_DIRS, ...BISHOP_DIRS];
                for (const [df, dr] of dirs) for (let i = 1; i < 8 && add(at(f + df * i, r + dr * i)); i++);
            }
        }
    }
    return out;
}

/** Castling: king and rook unmoved, the squares between empty, the king not in, through or into check. */
function castlingMoves(pos: Position, king: number): Move[] {
    const me = pos.turn;
    const home = me === 'w' ? 4 : 60;
    if (king !== home || inCheck(pos, me)) return [];
    const out: Move[] = [];
    const enemy = other(me);
    const empty = (...squares: number[]) => squares.every((s) => !pos.board[s]);
    const safe = (...squares: number[]) => squares.every((s) => !attacked(pos.board, s, enemy));
    if (pos.castling[`${me}K`] && pos.board[home + 3] === `${me}R` && empty(home + 1, home + 2) && safe(home + 1, home + 2)) out.push(move(pos, home, home + 2, { castle: 'K' }));
    if (pos.castling[`${me}Q`] && pos.board[home - 4] === `${me}R` && empty(home - 1, home - 2, home - 3) && safe(home - 1, home - 2)) out.push(move(pos, home, home - 2, { castle: 'Q' }));
    return out;
}

/** The position after a move (the move is not checked). */
export function makeMove(pos: Position, m: Move): Position {
    const board = [...pos.board];
    const me = pos.turn;
    board[m.from] = null;
    board[m.to] = m.promotion ? `${me}${m.promotion}` : m.piece;
    if (m.enPassant) board[m.to + (me === 'w' ? -8 : 8)] = null;
    if (m.castle) {
        const home = me === 'w' ? 0 : 56;
        const [rookFrom, rookTo] = m.castle === 'K' ? [home + 7, home + 5] : [home, home + 3];
        board[rookTo] = board[rookFrom];
        board[rookFrom] = null;
    }
    const castling = { ...pos.castling };
    if (typeOf(m.piece) === 'K') castling[`${me}K`] = castling[`${me}Q`] = false;
    for (const [sq, right] of [[0, 'wQ'], [7, 'wK'], [56, 'bQ'], [63, 'bK']] as const) if (m.from === sq || m.to === sq) castling[right] = false;
    const pawnTwo = typeOf(m.piece) === 'P' && Math.abs(m.to - m.from) === 16;
    return {
        board,
        turn: other(me),
        castling,
        enPassant: pawnTwo ? (m.from + m.to) / 2 : null,
        halfmove: typeOf(m.piece) === 'P' || m.captured ? 0 : pos.halfmove + 1,
        fullmove: pos.fullmove + (me === 'b' ? 1 : 0),
    };
}

/** Every legal move of the side to move. */
export function legalMoves(pos: Position): Move[] {
    return pseudoMoves(pos).filter((m) => !inCheck(makeMove(pos, m), pos.turn));
}

/** The legal move from → to (a promotion becomes `promotion`, a queen by default), or null. */
export function findMove(pos: Position, from: number, to: number, promotion: PieceType = 'Q'): Move | null {
    const moves = legalMoves(pos).filter((m) => m.from === from && m.to === to);
    return moves.find((m) => !m.promotion || m.promotion === promotion) ?? null;
}

// ---------------------------------------------------------------- end of the game

/** A key of the position for repetitions (pieces, side to move, castling rights, en passant). */
export function positionKey(pos: Position): string {
    const c = pos.castling;
    return `${pos.board.map((p) => p ?? '.').join('')}${pos.turn}${+c.wK}${+c.wQ}${+c.bK}${+c.bQ}${pos.enPassant ?? '-'}`;
}

/** Neither side can mate: kings alone, or with one bishop or one knight. */
export function insufficientMaterial(board: readonly (Piece | null)[]): boolean {
    const pieces = board.filter((p): p is Piece => p !== null && typeOf(p) !== 'K');
    if (pieces.length === 0) return true;
    return pieces.length === 1 && (typeOf(pieces[0]) === 'B' || typeOf(pieces[0]) === 'N');
}

/** How the game ended after this position, or null if it goes on. `history` = keys of earlier positions. */
export function outcome(pos: Position, history: readonly string[] = []): Outcome | null {
    if (legalMoves(pos).length === 0) return inCheck(pos) ? { winner: other(pos.turn), reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
    if (pos.halfmove >= 100) return { winner: null, reason: 'fiftyMoves' };
    if (insufficientMaterial(pos.board)) return { winner: null, reason: 'material' };
    const key = positionKey(pos);
    if (history.filter((k) => k === key).length >= 2) return { winner: null, reason: 'repetition' };
    return null;
}

// ---------------------------------------------------------------- material

export const VALUES: Record<PieceType, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

/** Material of white minus black, in centipawns. */
export function material(board: readonly (Piece | null)[]): number {
    return board.reduce((sum, p) => (p ? sum + (colorOf(p) === 'w' ? 1 : -1) * VALUES[typeOf(p)] : sum), 0);
}
