/**
 * „Балончета“ as pure steps: a shot at an angle (the flight, where it sticks, what pops and falls, the score, a new
 * row after too many misses, the win or the end), swapping the bubble in the cannon with the next one.
 */
import { COLS, LEVELS, centre, coloursLeft, floating, group, lost, makeBoard, pickColour, pushRow, trace, type Board } from './rules';
import type { BubblesContext, BubblesEmitted, Gone } from './types';

export interface Step {
    context: BubblesContext;
    events: BubblesEmitted[];
}

export interface BubblesInput {
    level?: string;
    seed?: number;
    /** A board to start from (tests). */
    board?: Board;
    current?: number;
    next?: number;
}

/** Points for each popped and each fallen bubble. */
export const POP_POINTS = 10;
export const DROP_POINTS = 20;

const same = (context: BubblesContext): Step => ({ context, events: [] });

/** The next bubble: a colour still on the board. */
function load(board: Board, seed: number): { colour: number; seed: number } {
    const left = coloursLeft(board);
    return left.length ? pickColour(left, seed) : { colour: 0, seed };
}

export function createContext(input: BubblesInput = {}): BubblesContext {
    const level = input.level ?? 'easy';
    let seed = Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646));
    let board = input.board;
    if (!board) {
        const made = makeBoard(level, seed);
        board = made.board;
        seed = made.seed;
    }
    const a = load(board, seed);
    const b = load(board, a.seed);
    return { level, board, parity: 0, current: input.current ?? a.colour, next: input.next ?? b.colour, misses: 0, seed: b.seed, score: 0, shots: 0, won: false, over: false };
}

export function newGame(_ctx: BubblesContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

export function swap(ctx: BubblesContext): Step {
    if (ctx.won || ctx.over) return same(ctx);
    return { context: { ...ctx, current: ctx.next, next: ctx.current }, events: [{ type: 'swapped' }] };
}

const gone = (board: Board, cells: number[], parity: number): Gone[] =>
    cells.map((k) => {
        const [x, y] = centre(Math.floor(k / COLS), k % COLS, parity);
        return { x, y, colour: board[k] };
    });

/** Shoots the bubble in the cannon. */
export function shoot(ctx: BubblesContext, angle: number): Step {
    if (ctx.won || ctx.over) return same(ctx);
    const shot = trace(ctx.board, ctx.parity, angle);
    if (shot.cell < 0) return same(ctx);
    let board = [...ctx.board];
    board[shot.cell] = ctx.current;
    const joined = group(board, Math.floor(shot.cell / COLS), shot.cell % COLS, ctx.parity);
    let popped: Gone[] = [];
    let dropped: Gone[] = [];
    if (joined.length >= 3) {
        popped = gone(board, joined, ctx.parity);
        for (const k of joined) board[k] = -1;
        const loose = floating(board, ctx.parity);
        dropped = gone(board, loose, ctx.parity);
        for (const k of loose) board[k] = -1;
    }
    const points = popped.length * POP_POINTS + dropped.length * DROP_POINTS;
    let misses = popped.length ? 0 : ctx.misses + 1;
    let parity = ctx.parity;
    let seed = ctx.seed;
    let pushed = false;
    const won = board.every((v) => v < 0);
    if (!won && misses >= (LEVELS[ctx.level] ?? LEVELS.easy).every) {
        const p = pushRow(board, parity, coloursLeft(board), seed);
        board = p.board;
        parity = p.parity;
        seed = p.seed;
        misses = 0;
        pushed = true;
    }
    const over = !won && lost(board);
    // the next bubble moves up; a new one comes – of a colour still there (the one up too, if its colour is gone)
    const left = new Set(coloursLeft(board));
    let current = ctx.next;
    if (!won && !left.has(current)) {
        const r = load(board, seed);
        current = r.colour;
        seed = r.seed;
    }
    const n = load(board, seed);
    const context: BubblesContext = { ...ctx, board, parity, current, next: n.colour, seed: n.seed, misses, score: ctx.score + points, shots: ctx.shots + 1, won, over };
    const events: BubblesEmitted[] = [{ type: 'shot', path: shot.path, colour: ctx.current, popped, dropped, pushed, points }];
    if (won) events.push({ type: 'won', score: context.score, shots: context.shots });
    if (over) events.push({ type: 'over', score: context.score });
    return { context, events };
}
