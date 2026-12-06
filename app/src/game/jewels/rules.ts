import type { Gem, GemStage } from '../../components';

/**
 * „Скъпоценности“ (match three) as pure functions. A board is rows × cols places in reading order,
 * each holding a gem `{ id, kind }`; ids follow the gems so the board component can animate them.
 * After a swap the board is resolved in rounds: lines of 3+ burst, the gems above fall, new ones
 * come from the top – every round is one `GemStage` for the board to play.
 */

export type Board = (Gem | null)[];

export const ROWS = 8;
export const COLS = 8;
export const KINDS = 6;

export interface Shape {
    rows: number;
    cols: number;
    kinds: number;
}

export const SHAPE: Shape = { rows: ROWS, cols: COLS, kinds: KINDS };

/** Points of one line: 10 a gem, +20 for four, +50 for five or more; times the round of the cascade. */
export function linePoints(length: number, chain: number): number {
    return (length * 10 + (length === 4 ? 20 : length >= 5 ? 50 : 0)) * chain;
}

export function adjacent(a: number, b: number, cols: number): boolean {
    const ra = Math.floor(a / cols);
    const rb = Math.floor(b / cols);
    return (ra === rb && Math.abs(a - b) === 1) || (a % cols === b % cols && Math.abs(ra - rb) === 1);
}

/** Every line of 3+ gems of one kind (as lists of places), across and down. */
export function lines(board: Board, shape: Shape = SHAPE): number[][] {
    const { rows, cols } = shape;
    const out: number[][] = [];
    const scan = (places: number[]) => {
        let run: number[] = [];
        for (const p of [...places, -1]) {
            const kind = p >= 0 ? board[p]?.kind : undefined;
            if (run.length && kind !== undefined && board[run[0]]?.kind === kind) run.push(p);
            else {
                if (run.length >= 3) out.push(run);
                run = kind === undefined ? [] : [p];
            }
        }
    };
    for (let r = 0; r < rows; r++) scan(Array.from({ length: cols }, (_, c) => r * cols + c));
    for (let c = 0; c < cols; c++) scan(Array.from({ length: rows }, (_, r) => r * cols + c));
    return out;
}

function swapped(board: Board, a: number, b: number): Board {
    const out = [...board];
    [out[a], out[b]] = [out[b], out[a]];
    return out;
}

/** Does swapping these two neighbours make a line? */
export function makesLine(board: Board, a: number, b: number, shape: Shape = SHAPE): boolean {
    if (!adjacent(a, b, shape.cols) || !board[a] || !board[b] || board[a]!.kind === board[b]!.kind) return false;
    return lines(swapped(board, a, b), shape).some((line) => line.includes(a) || line.includes(b));
}

/** A swap that makes a line, or null when there is none. */
export function findMove(board: Board, shape: Shape = SHAPE): [number, number] | null {
    const { rows, cols } = shape;
    for (let p = 0; p < rows * cols; p++) {
        if (p % cols < cols - 1 && makesLine(board, p, p + 1, shape)) return [p, p + 1];
        if (p + cols < rows * cols && makesLine(board, p, p + cols, shape)) return [p, p + cols];
    }
    return null;
}

/** A new full board without lines and with at least one move. Ids start at `firstId`. */
export function freshBoard(random: () => number, firstId = 1, shape: Shape = SHAPE): { board: Board; nextId: number } {
    const { rows, cols, kinds } = shape;
    for (;;) {
        const board: Board = [];
        let id = firstId;
        for (let p = 0; p < rows * cols; p++) {
            const banned = new Set<number>();
            const c = p % cols;
            if (c >= 2 && board[p - 1]!.kind === board[p - 2]!.kind) banned.add(board[p - 1]!.kind);
            if (p >= cols * 2 && board[p - cols]!.kind === board[p - cols * 2]!.kind) banned.add(board[p - cols]!.kind);
            const allowed = Array.from({ length: kinds }, (_, k) => k).filter((k) => !banned.has(k));
            board.push({ id: id++, kind: allowed[Math.floor(random() * allowed.length)] });
        }
        if (findMove(board, shape)) return { board, nextId: id };
    }
}

/** The same gems in new places, without lines and with a move (a new board when that does not work). */
export function reshuffle(board: Board, random: () => number, nextId: number, shape: Shape = SHAPE): { board: Board; nextId: number } {
    const gems = board.filter((g): g is Gem => g !== null);
    for (let attempt = 0; attempt < 200; attempt++) {
        const mixed = [...gems];
        for (let i = mixed.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
        }
        if (!lines(mixed, shape).length && findMove(mixed, shape)) return { board: mixed, nextId };
    }
    return freshBoard(random, nextId, shape);
}

export interface Resolution {
    board: Board;
    stages: GemStage[];
    gained: number;
    /** Rounds of lines (1 = no cascade). */
    chains: number;
    nextId: number;
}

/** Bursts every line, lets the gems fall and fills from the top, again and again while lines appear. */
export function resolve(start: Board, random: () => number, nextId: number, shape: Shape = SHAPE): Resolution {
    const { rows, cols, kinds } = shape;
    const board = [...start];
    const stages: GemStage[] = [];
    let gained = 0;
    let chain = 0;
    let id = nextId;
    for (;;) {
        const found = lines(board, shape);
        if (!found.length) break;
        chain++;
        const places = [...new Set(found.flat())];
        const points = found.reduce((sum, line) => sum + linePoints(line.length, chain), 0);
        gained += points;
        const longest = found.reduce((a, b) => (b.length > a.length ? b : a));
        const stage: GemStage = { clear: places.map((p) => board[p]!.id), points: { at: longest[Math.floor(longest.length / 2)], text: `+${points}` }, fall: [], spawn: [] };
        for (const p of places) board[p] = null;
        for (let c = 0; c < cols; c++) {
            let write = rows - 1;
            for (let r = rows - 1; r >= 0; r--) {
                const p = r * cols + c;
                const gem = board[p];
                if (!gem) continue;
                if (r !== write) {
                    const to = write * cols + c;
                    board[to] = gem;
                    board[p] = null;
                    stage.fall!.push({ id: gem.id, to });
                }
                write--;
            }
            for (let r = write; r >= 0; r--) {
                const gem = { id: id++, kind: Math.floor(random() * kinds) };
                board[r * cols + c] = gem;
                stage.spawn!.push({ id: gem.id, kind: gem.kind, to: r * cols + c });
            }
        }
        stages.push(stage);
    }
    return { board, stages, gained, chains: chain, nextId: id };
}

/** The swap's board, before resolving. */
export const afterSwap = swapped;

/** Score to reach on a level, and the moves for it. */
export function levelGoal(level: number): { target: number; moves: number } {
    return { target: 900 + (level - 1) * 250, moves: 20 };
}
