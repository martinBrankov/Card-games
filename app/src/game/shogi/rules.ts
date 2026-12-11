/**
 * „Шоги“ (Japanese chess) as pure functions. 9 × 9 squares, index = rank × 9 + file, rank 0 at the top
 * (gote, Георги), rank 8 at the bottom (sente, the player, who moves first). A piece is a number: + sente,
 * − gote; 1 king, 2 rook, 3 bishop, 4 gold, 5 silver, 6 knight, 7 lance, 8 pawn, and +8 for a promoted rook
 * (10), bishop (11), silver (13), knight (14), lance (15), pawn (16). Captured pieces go to the hand
 * (unpromoted) and may be dropped back as one's own.
 */

export const SIZE = 9;
export const KING = 1;
export const ROOK = 2;
export const BISHOP = 3;
export const GOLD = 4;
export const SILVER = 5;
export const KNIGHT = 6;
export const LANCE = 7;
export const PAWN = 8;
export const PROMOTED = 8;
/** The kinds a hand can hold, in the order they are shown. */
export const HAND_KINDS = [ROOK, BISHOP, GOLD, SILVER, KNIGHT, LANCE, PAWN] as const;

export type Side = 'sente' | 'gote';
export type Board = number[];
/** Pieces in hand by kind (index = kind 2–8). */
export type Hand = number[];

export interface ShogiPosition {
    board: Board;
    hands: Record<Side, Hand>;
}

/** A move: from a square (or a drop from the hand when `from` is null) to a square, promoting or not. */
export interface Move {
    from: number | null;
    to: number;
    /** For a drop: the kind dropped. */
    drop?: number;
    promote: boolean;
}

export const otherSide = (side: Side): Side => (side === 'sente' ? 'gote' : 'sente');
export const signOf = (side: Side) => (side === 'sente' ? 1 : -1);
export const sideOf = (piece: number): Side | null => (piece > 0 ? 'sente' : piece < 0 ? 'gote' : null);
export const rankOf = (sq: number) => Math.floor(sq / SIZE);
export const fileOf = (sq: number) => sq % SIZE;
const at = (rank: number, file: number) => rank * SIZE + file;
const onBoard = (rank: number, file: number) => rank >= 0 && rank < SIZE && file >= 0 && file < SIZE;
export const kindOf = (piece: number) => Math.abs(piece);
/** The kind it goes back to in a hand. */
export const baseOf = (kind: number) => (kind > PROMOTED ? kind - PROMOTED : kind);
const promotable = (kind: number) => kind === ROOK || kind === BISHOP || kind === SILVER || kind === KNIGHT || kind === LANCE || kind === PAWN;
/** The last three ranks of the side's opponent. */
export const inZone = (side: Side, rank: number) => (side === 'sente' ? rank <= 2 : rank >= 6);

const emptyHand = (): Hand => new Array<number>(9).fill(0);

export function startPosition(): ShogiPosition {
    const b = new Array<number>(SIZE * SIZE).fill(0);
    const back = [LANCE, KNIGHT, SILVER, GOLD, KING, GOLD, SILVER, KNIGHT, LANCE];
    back.forEach((p, f) => {
        b[at(8, f)] = p;
        b[at(0, f)] = -p;
    });
    b[at(7, 1)] = BISHOP;
    b[at(7, 7)] = ROOK;
    b[at(1, 1)] = -ROOK;
    b[at(1, 7)] = -BISHOP;
    for (let f = 0; f < SIZE; f++) {
        b[at(6, f)] = PAWN;
        b[at(2, f)] = -PAWN;
    }
    return { board: b, hands: { sente: emptyHand(), gote: emptyHand() } };
}

const GOLD_STEPS: [number, number][] = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, 0],
];
const KING_STEPS: [number, number][] = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
];
const ORTHO: [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
];
const DIAG: [number, number][] = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
];

/** Single steps of a kind, as (rank, file) for sente (forward = −1 rank). */
function steps(kind: number): [number, number][] {
    switch (kind) {
        case KING:
            return KING_STEPS;
        case GOLD:
        case SILVER + PROMOTED:
        case KNIGHT + PROMOTED:
        case LANCE + PROMOTED:
        case PAWN + PROMOTED:
            return GOLD_STEPS;
        case SILVER:
            return [
                [-1, -1],
                [-1, 0],
                [-1, 1],
                [1, -1],
                [1, 1],
            ];
        case KNIGHT:
            return [
                [-2, -1],
                [-2, 1],
            ];
        case PAWN:
            return [[-1, 0]];
        case ROOK + PROMOTED:
            return DIAG;
        case BISHOP + PROMOTED:
            return ORTHO;
        default:
            return [];
    }
}

/** Sliding directions of a kind, for sente. */
function slides(kind: number): [number, number][] {
    switch (kind) {
        case ROOK:
        case ROOK + PROMOTED:
            return ORTHO;
        case BISHOP:
        case BISHOP + PROMOTED:
            return DIAG;
        case LANCE:
            return [[-1, 0]];
        default:
            return [];
    }
}

/** Whether a piece of `side` and `kind` on `rank` could never move again (it must promote / may not be dropped there). */
function dead(side: Side, kind: number, rank: number): boolean {
    const last = side === 'sente' ? rank : SIZE - 1 - rank;
    return ((kind === PAWN || kind === LANCE) && last === 0) || (kind === KNIGHT && last <= 1);
}

/** Squares a piece on `from` attacks (its steps and slides, stopping at the first piece). */
function attacksOf(board: readonly number[], from: number): number[] {
    const piece = board[from];
    const kind = kindOf(piece);
    const dir = piece > 0 ? 1 : -1;
    const r = rankOf(from);
    const f = fileOf(from);
    const out: number[] = [];
    for (const [dr, df] of steps(kind)) if (onBoard(r + dr * dir, f + df * dir)) out.push(at(r + dr * dir, f + df * dir));
    for (const [dr, df] of slides(kind)) {
        let rr = r + dr * dir;
        let ff = f + df * dir;
        while (onBoard(rr, ff)) {
            out.push(at(rr, ff));
            if (board[at(rr, ff)] !== 0) break;
            rr += dr * dir;
            ff += df * dir;
        }
    }
    return out;
}

export function kingOf(board: readonly number[], side: Side): number {
    return board.indexOf(KING * signOf(side));
}

const has = (list: [number, number][], dr: number, df: number) => list.some(([a, b]) => a === dr && b === df);

/**
 * Whether `sq` is attacked by `by`, looking out from `sq`: a neighbour or a knight that steps onto it, or the
 * first piece along a line that slides onto it.
 */
export function attacked(board: readonly number[], sq: number, by: Side): boolean {
    const s = signOf(by);
    const r = rankOf(sq);
    const f = fileOf(sq);
    // steps: the attacker sits at sq − offset; its own step (offset / s) must be one of its kind's
    for (const [dr, df] of [...KING_STEPS, [-2, -1], [-2, 1], [2, -1], [2, 1]] as [number, number][]) {
        const pr = r - dr;
        const pf = f - df;
        if (!onBoard(pr, pf)) continue;
        const piece = board[at(pr, pf)];
        if (piece * s <= 0) continue;
        if (has(steps(kindOf(piece)), dr * s, df * s)) return true;
    }
    // slides: the first piece along each line
    for (const [dr, df] of KING_STEPS) {
        let pr = r - dr;
        let pf = f - df;
        while (onBoard(pr, pf)) {
            const piece = board[at(pr, pf)];
            if (piece !== 0) {
                if (piece * s > 0 && has(slides(kindOf(piece)), dr * s, df * s)) return true;
                break;
            }
            pr -= dr;
            pf -= df;
        }
    }
    return false;
}

export function inCheck(board: readonly number[], side: Side): boolean {
    const k = kingOf(board, side);
    return k < 0 || attacked(board, k, otherSide(side));
}

export function apply(pos: ShogiPosition, side: Side, m: Move): ShogiPosition {
    const board = [...pos.board];
    const hands = { sente: [...pos.hands.sente], gote: [...pos.hands.gote] };
    const s = signOf(side);
    if (m.from === null) {
        board[m.to] = (m.drop ?? PAWN) * s;
        hands[side][m.drop ?? PAWN]--;
        return { board, hands };
    }
    const taken = board[m.to];
    if (taken) hands[side][baseOf(kindOf(taken))]++;
    const kind = kindOf(board[m.from]);
    board[m.to] = (m.promote ? kind + PROMOTED : kind) * s;
    board[m.from] = 0;
    return { board, hands };
}

/** Moves by the pieces' rules and the drop rules, before the check test (the pawn-drop mate test is in `legalMoves`). */
export function pseudoMoves(pos: ShogiPosition, side: Side): Move[] {
    const { board } = pos;
    const s = signOf(side);
    const moves: Move[] = [];
    for (let from = 0; from < board.length; from++) {
        const piece = board[from];
        if (piece * s <= 0) continue;
        const kind = kindOf(piece);
        for (const to of attacksOf(board, from)) {
            if (board[to] * s > 0) continue;
            const canPromote = promotable(kind) && (inZone(side, rankOf(from)) || inZone(side, rankOf(to)));
            if (canPromote) moves.push({ from, to, promote: true });
            if (!dead(side, kind, rankOf(to))) moves.push({ from, to, promote: false });
        }
    }
    const hand = pos.hands[side];
    const pawnFiles = new Set<number>();
    for (let i = 0; i < board.length; i++) if (board[i] === PAWN * s) pawnFiles.add(fileOf(i));
    for (const kind of HAND_KINDS) {
        if (!hand[kind]) continue;
        for (let to = 0; to < board.length; to++) {
            if (board[to] !== 0 || dead(side, kind, rankOf(to))) continue;
            if (kind === PAWN && pawnFiles.has(fileOf(to))) continue;
            moves.push({ from: null, to, drop: kind, promote: false });
        }
    }
    return moves;
}

/**
 * The legal moves: no move may leave the own king attacked (a drop can only matter when in check), and a
 * dropped pawn may not give mate.
 */
export function legalMoves(pos: ShogiPosition, side: Side, pawnMateTest = true): Move[] {
    const out: Move[] = [];
    const board = [...pos.board];
    const s = signOf(side);
    const enemy = otherSide(side);
    const king = kingOf(board, side);
    const checked = king < 0 || attacked(board, king, enemy);
    const enemyKing = kingOf(board, enemy);
    for (const m of pseudoMoves(pos, side)) {
        if (m.from === null) {
            if (checked) {
                board[m.to] = (m.drop ?? PAWN) * s;
                const safe = !attacked(board, king, enemy);
                board[m.to] = 0;
                if (!safe) continue;
            }
            // a pawn dropped right in front of the enemy king gives check: it may not be mate
            if (pawnMateTest && m.drop === PAWN && m.to - SIZE * s === enemyKing) {
                const next = apply(pos, side, m);
                if (!legalMoves(next, enemy, false).length) continue;
            }
            out.push(m);
            continue;
        }
        const moving = board[m.from];
        const taken = board[m.to];
        board[m.to] = moving;
        board[m.from] = 0;
        const own = kindOf(moving) === KING ? m.to : king;
        const safe = own >= 0 && !attacked(board, own, enemy);
        board[m.from] = moving;
        board[m.to] = taken;
        if (safe) out.push(m);
    }
    return out;
}

/** Only the captures among the legal moves (for the bot's quiet search). */
export function captureMoves(pos: ShogiPosition, side: Side): Move[] {
    const s = signOf(side);
    const board = [...pos.board];
    const enemy = otherSide(side);
    const king = kingOf(board, side);
    const out: Move[] = [];
    for (let from = 0; from < board.length; from++) {
        const piece = board[from];
        if (piece * s <= 0) continue;
        const kind = kindOf(piece);
        for (const to of attacksOf(board, from)) {
            if (board[to] * s >= 0) continue;
            const taken = board[to];
            board[to] = piece;
            board[from] = 0;
            const safe = !attacked(board, kind === KING ? to : king, enemy);
            board[from] = piece;
            board[to] = taken;
            if (!safe) continue;
            const canPromote = promotable(kind) && (inZone(side, rankOf(from)) || inZone(side, rankOf(to)));
            out.push({ from, to, promote: canPromote || dead(side, kind, rankOf(to)) });
        }
    }
    return out;
}

export function perft(pos: ShogiPosition, side: Side, depth: number): number {
    if (depth === 0) return 1;
    let n = 0;
    for (const m of legalMoves(pos, side)) n += depth === 1 ? 1 : perft(apply(pos, side, m), otherSide(side), depth - 1);
    return n;
}

export const sameMove = (a: Move, b: Move) => a.from === b.from && a.to === b.to && a.promote === b.promote && (a.drop ?? 0) === (b.drop ?? 0);
