/**
 * „Не се сърди, човече“ (Mensch ärgere dich nicht) for four players, as pure functions.
 *
 * A piece's place is its progress from its own start field:
 *   -1 = in the yard, 0 … 39 = on the common track (its start field is 0), 40 … 43 = in its home row.
 * The track has 40 fields; player p starts on field 10 · p (fields count clockwise).
 * - A 6 brings a piece from the yard onto its start field (not when one of your own pieces stands there).
 * - A piece moves forward exactly the number rolled; into the home row only with the exact count,
 *   never past or onto one of your own pieces there; never onto your own piece on the track.
 * - Landing on another player's piece sends it back to its yard.
 * - A 6 gives another roll. With no piece that can move except from the yard, you get up to 3 rolls for a 6.
 * - The first player with all four pieces home wins.
 */

export const PLAYERS = 4;
export const PIECES = 4;
export const TRACK = 40;
export const HOME = 40; // progress of the first home field
export const LAST = HOME + PIECES - 1;
export const YARD = -1;

export interface LudoMove {
    player: number;
    piece: number;
    from: number;
    to: number;
    /** Another player's piece sent back to its yard. */
    captures: { player: number; piece: number } | null;
}

/** Track field (0 … 39) of a progress on the track, for a player. */
export const trackField = (player: number, progress: number) => (player * (TRACK / PLAYERS) + progress) % TRACK;
export const startField = (player: number) => trackField(player, 0);
export const onTrack = (progress: number) => progress >= 0 && progress < HOME;

export function initialPieces(): number[][] {
    return Array.from({ length: PLAYERS }, () => Array(PIECES).fill(YARD));
}

/** Which piece (player, piece) stands on a track field, if any. */
export function pieceOnField(pieces: number[][], field: number): { player: number; piece: number } | null {
    for (let p = 0; p < PLAYERS; p++) {
        for (let i = 0; i < PIECES; i++) {
            if (onTrack(pieces[p][i]) && trackField(p, pieces[p][i]) === field) return { player: p, piece: i };
        }
    }
    return null;
}

/** Every legal move of `player` with the die `value`. */
export function legalMoves(pieces: number[][], player: number, value: number): LudoMove[] {
    const mine = pieces[player];
    const moves: LudoMove[] = [];
    mine.forEach((from, piece) => {
        let to: number;
        if (from === YARD) {
            if (value !== 6) return;
            to = 0;
        } else {
            to = from + value;
            if (to > LAST) return;
        }
        if (to >= HOME) {
            // home row: no own piece on the way in the row or on the target
            for (let s = Math.max(HOME, from + 1); s <= to; s++) if (mine.includes(s)) return;
            moves.push({ player, piece, from, to, captures: null });
            return;
        }
        const there = pieceOnField(pieces, trackField(player, to));
        if (there && there.player === player) return;
        moves.push({ player, piece, from, to, captures: there });
    });
    return moves;
}

/** The pieces after a legal move. */
export function applyMove(pieces: number[][], move: LudoMove): number[][] {
    const next = pieces.map((row) => [...row]);
    next[move.player][move.piece] = move.to;
    if (move.captures) next[move.captures.player][move.captures.piece] = YARD;
    return next;
}

/** No piece of the player can move with 1 … 5 (all in the yard, or home and blocked): they get 3 rolls for a 6. */
export function onlySixHelps(pieces: number[][], player: number): boolean {
    return [1, 2, 3, 4, 5].every((v) => legalMoves(pieces, player, v).length === 0);
}

export const finished = (pieces: number[][], player: number) => pieces[player].every((p) => p >= HOME);

/** Progress steps a move passes through (for the animation): the start field when entering, else every step. */
export function stepsOf(move: LudoMove): number[] {
    if (move.from === YARD) return [0];
    return Array.from({ length: move.to - move.from }, (_, k) => move.from + k + 1);
}
