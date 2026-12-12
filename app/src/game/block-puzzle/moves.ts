/**
 * „Блоков пъзел 10 × 10“ as pure steps: a piece of the tray laid with its top-left at a square (refused when it
 * does not fit), lines cleared and scored with the combo, three new pieces when the tray is empty, the end when
 * no piece left fits; a hint shows the best place for one of them.
 */
import { MAX_COMBO, SIZE, bestPlace, deal, fitsAnywhere, lay, linePoints, placeCells } from './rules';
import type { BlockPuzzleContext, BlockPuzzleEmitted } from './types';

export interface Step {
    context: BlockPuzzleContext;
    events: BlockPuzzleEmitted[];
}

export interface BlockPuzzleInput {
    level?: string;
    seed?: number;
    /** A board to start from (tests). */
    board?: number[];
    tray?: (string | null)[];
}

const same = (context: BlockPuzzleContext): Step => ({ context, events: [] });

/** The end: none of the pieces left fits. */
const stuck = (ctx: BlockPuzzleContext) => ctx.tray.every((shape) => !shape || !fitsAnywhere(ctx.board, shape));

export function createContext(input: BlockPuzzleInput = {}): BlockPuzzleContext {
    const level = input.level ?? 'easy';
    const board = input.board ?? Array(SIZE * SIZE).fill(0);
    let seed = Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646));
    let tray = input.tray;
    if (!tray) {
        const d = deal(board, level, seed);
        tray = d.shapes;
        seed = d.seed;
    }
    const ctx: BlockPuzzleContext = { level, board, tray, seed, score: 0, lines: 0, combo: 0, moves: 0, hints: 0, over: false };
    return { ...ctx, over: stuck(ctx) };
}

export function newGame(_ctx: BlockPuzzleContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

/** Lays piece `slot` with its top-left at `cell`: lines cleared (times the combo), a new three, the end. */
export function place(ctx: BlockPuzzleContext, slot: number, cell: number): Step {
    const shape = ctx.tray[slot];
    if (ctx.over || !shape) return same(ctx);
    const cells = cell >= 0 ? placeCells(ctx.board, shape, cell) : null;
    if (!cells) return { context: ctx, events: [{ type: 'refused', slot }] };
    const done = lay(ctx.board, shape, cells);
    const events: BlockPuzzleEmitted[] = [{ type: 'placed', slot, cells }];
    const k = done.rows.length + done.cols.length;
    // the combo: pieces in a row that cleared something (this one included)
    const combo = k ? ctx.combo + 1 : 0;
    const points = k ? linePoints(k) * Math.min(MAX_COMBO, combo) : 0;
    if (k) events.push({ type: 'cleared', rows: done.rows, cols: done.cols, points, combo });
    let context: BlockPuzzleContext = {
        ...ctx,
        board: done.board,
        tray: ctx.tray.map((s2, i) => (i === slot ? null : s2)),
        score: ctx.score + cells.length + points,
        lines: ctx.lines + k,
        combo,
        moves: ctx.moves + 1,
    };
    if (context.tray.every((s2) => !s2)) {
        const d = deal(context.board, context.level, context.seed);
        context = { ...context, tray: d.shapes, seed: d.seed };
        events.push({ type: 'dealt' });
    }
    if (stuck(context)) {
        context = { ...context, over: true };
        events.push({ type: 'over', score: context.score, lines: context.lines });
    }
    return { context, events };
}

/** The best place for one of the pieces (shown, not laid). */
export function hint(ctx: BlockPuzzleContext): Step {
    if (ctx.over) return same(ctx);
    const best = bestPlace(ctx.board, ctx.tray);
    if (!best) return same(ctx);
    return { context: { ...ctx, hints: ctx.hints + 1 }, events: [{ type: 'hinted', slot: best.slot, cell: best.cell }] };
}
