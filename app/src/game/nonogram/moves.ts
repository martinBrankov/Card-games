/** „Японски кръстословици“ as pure steps: marking squares (one or a stroke), a hint, undo; solved when the filled squares are the picture. */
import type { NonogramMark } from '../../components';
import { makeNonogram, runsOf, type Nonogram } from './rules';
import type { NonogramContext, NonogramEmitted } from './types';

export interface Step {
    context: NonogramContext;
    events: NonogramEmitted[];
}

export interface NonogramInput {
    level?: string;
    random?: () => number;
    now?: number;
    /** A fixed puzzle (tests). */
    puzzle?: Nonogram;
}

export function createContext(input: NonogramInput = {}): NonogramContext {
    const level = input.level ?? 'easy';
    const p = input.puzzle ?? makeNonogram(level, input.random ?? Math.random);
    return { level, size: p.size, name: p.name, solution: [...p.solution], rows: p.rows, cols: p.cols, marks: new Array<NonogramMark>(p.size * p.size).fill(0), history: [], hints: 0, startedAt: input.now ?? Date.now(), finishedAt: null };
}

export function newGame(ctx: NonogramContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    const puzzle = makeNonogram(level, random, ctx.name);
    const context = createContext({ level, puzzle, now });
    return { context, events: [{ type: 'started', level, size: context.size }] };
}

export const solved = (ctx: NonogramContext) => ctx.solution.every((on, i) => on === (ctx.marks[i] === 1));

/** Which rows and columns already match their numbers. */
export function doneLines(ctx: NonogramContext): { rows: boolean[]; cols: boolean[] } {
    const n = ctx.size;
    const filled = ctx.marks.map((m) => m === 1);
    const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
    return {
        rows: Array.from({ length: n }, (_, r) => same(runsOf(filled.slice(r * n, r * n + n)), ctx.rows[r])),
        cols: Array.from({ length: n }, (_, c) => same(runsOf(Array.from({ length: n }, (_, r) => filled[r * n + c])), ctx.cols[c])),
    };
}

function finish(context: NonogramContext, events: NonogramEmitted[], now: number): Step {
    if (!solved(context)) return { context, events };
    return { context: { ...context, finishedAt: now }, events: [...events, { type: 'won', time: now - context.startedAt, name: context.name, hints: context.hints }] };
}

/** Squares set to a mark (filled, crossed out, cleared). */
export function mark(ctx: NonogramContext, cells: number[], value: NonogramMark, now = Date.now()): Step {
    if (ctx.finishedAt) return { context: ctx, events: [] };
    const valid = cells.filter((c) => c >= 0 && c < ctx.marks.length && ctx.marks[c] !== value);
    if (!valid.length) return { context: ctx, events: [] };
    const marks = [...ctx.marks];
    for (const c of valid) marks[c] = value;
    return finish({ ...ctx, marks, history: [...ctx.history, ctx.marks] }, [{ type: 'marked', cells: valid, mark: value }], now);
}

/** One square set right: the first that is wrong or still open. */
export function hint(ctx: NonogramContext, now = Date.now()): Step {
    if (ctx.finishedAt) return { context: ctx, events: [] };
    const cell = ctx.solution.findIndex((on, i) => (on ? ctx.marks[i] !== 1 : ctx.marks[i] === 1));
    const open = cell >= 0 ? cell : ctx.solution.findIndex((on, i) => !on && ctx.marks[i] === 0);
    if (open < 0) return { context: ctx, events: [] };
    const marks = [...ctx.marks];
    marks[open] = ctx.solution[open] ? 1 : 2;
    return finish({ ...ctx, marks, hints: ctx.hints + 1, history: [...ctx.history, ctx.marks] }, [{ type: 'hinted', cell: open }], now);
}

export function undo(ctx: NonogramContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last || ctx.finishedAt) return { context: ctx, events: [] };
    return { context: { ...ctx, marks: [...last], history: ctx.history.slice(0, -1) }, events: [] };
}
