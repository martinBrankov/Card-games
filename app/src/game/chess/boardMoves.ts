import type { BoardMove, BoardPieces } from '../../components';
import { colorOf, type Move } from './rules';

/** What the board should animate for a move: the piece, a castling rook, a pawn taken en passant. */
export function boardMove(move: Move, pieceAfter: string): BoardMove {
    const out: BoardMove = { from: move.from, to: move.to, piece: pieceAfter };
    if (move.castle) {
        const home = colorOf(move.piece) === 'w' ? 0 : 56;
        out.rook = move.castle === 'K' ? { from: home + 7, to: home + 5 } : { from: home, to: home + 3 };
    }
    if (move.enPassant) out.removed = move.to + (colorOf(move.piece) === 'w' ? -8 : 8);
    return out;
}

/** The pieces after `move`, as the board shows it. */
export function afterMove(pieces: BoardPieces, { from, to, piece, rook, removed }: BoardMove): BoardPieces {
    const after = [...pieces];
    after[from] = null;
    if (removed !== undefined) after[removed] = null;
    after[to] = piece;
    if (rook) [after[rook.to], after[rook.from]] = [after[rook.from], null];
    return after;
}

/** How the board gets from one online position to the next: by `last`, not at all, or (null) not by one move. */
export function stepBetween(before: BoardPieces, after: BoardPieces, last: Move): BoardMove | 'same' | null {
    const equal = (a: BoardPieces, b: BoardPieces) => a.every((piece, square) => piece === b[square]);
    if (equal(before, after)) return 'same';
    const step = boardMove(last, after[last.to] ?? last.piece);
    return equal(afterMove(before, step), after) ? step : null;
}
