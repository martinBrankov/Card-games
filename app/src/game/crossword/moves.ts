/** „Кръстословица“ as pure steps: a letter written or erased, a letter given (hint), a check, a new crossword. */
import { makeCrossword, type Crossword } from './rules';
import type { CrosswordContext, CrosswordEmitted } from './types';

export interface Step {
    context: CrosswordContext;
    events: CrosswordEmitted[];
}

export interface CrosswordInput {
    level?: string;
    random?: () => number;
    now?: number;
    /** A fixed crossword (tests). */
    puzzle?: Crossword;
}

export function createContext(input: CrosswordInput = {}): CrosswordContext {
    const level = input.level ?? 'easy';
    const p = input.puzzle ?? makeCrossword(level, input.random ?? Math.random);
    return { level, size: p.size, solution: [...p.solution], entries: p.entries, letters: p.solution.map(() => ''), wrong: [], given: [], hints: 0, startedAt: input.now ?? Date.now(), finishedAt: null };
}

export function newGame(_ctx: CrosswordContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    const context = createContext({ level, random, now });
    return { context, events: [{ type: 'started', level, size: context.size }] };
}

export const solved = (ctx: CrosswordContext) => ctx.solution.every((l, i) => l === null || ctx.letters[i] === l);
const open = (ctx: CrosswordContext, cell: number) => cell >= 0 && cell < ctx.solution.length && ctx.solution[cell] !== null && !ctx.finishedAt;

function finish(context: CrosswordContext, events: CrosswordEmitted[], now: number): Step {
    if (!solved(context)) return { context, events };
    return { context: { ...context, finishedAt: now }, events: [...events, { type: 'won', time: now - context.startedAt, hints: context.hints }] };
}

/** Words through `cell` that are now written right. */
function doneWords(ctx: CrosswordContext, cell: number): number[] {
    return ctx.entries.filter((e) => e.cells.includes(cell) && e.cells.every((c) => ctx.letters[c] === ctx.solution[c])).flatMap((e) => e.cells);
}

export function type(ctx: CrosswordContext, cell: number, letter: string, now = Date.now()): Step {
    const l = letter.toUpperCase();
    if (!open(ctx, cell) || !/^[А-Я]$/.test(l) || ctx.given.includes(cell)) return { context: ctx, events: [] };
    const letters = [...ctx.letters];
    letters[cell] = l;
    const context = { ...ctx, letters, wrong: ctx.wrong.filter((c) => c !== cell) };
    const events: CrosswordEmitted[] = [{ type: 'typed', cell }];
    const done = doneWords(context, cell);
    if (done.length) events.push({ type: 'wordDone', cells: done });
    return finish(context, events, now);
}

export function erase(ctx: CrosswordContext, cell: number): Step {
    if (!open(ctx, cell) || !ctx.letters[cell] || ctx.given.includes(cell)) return { context: ctx, events: [] };
    const letters = [...ctx.letters];
    letters[cell] = '';
    return { context: { ...ctx, letters, wrong: ctx.wrong.filter((c) => c !== cell) }, events: [] };
}

/** The first of these squares not written right gets its letter. */
export function reveal(ctx: CrosswordContext, cells: number[], now = Date.now()): Step {
    const cell = cells.find((c) => open(ctx, c) && ctx.letters[c] !== ctx.solution[c]);
    if (cell === undefined) return { context: ctx, events: [] };
    const letters = [...ctx.letters];
    letters[cell] = ctx.solution[cell] as string;
    const context = { ...ctx, letters, given: [...ctx.given, cell], hints: ctx.hints + 1, wrong: ctx.wrong.filter((c) => c !== cell) };
    const events: CrosswordEmitted[] = [{ type: 'revealed', cell }];
    const done = doneWords(context, cell);
    if (done.length) events.push({ type: 'wordDone', cells: done });
    return finish(context, events, now);
}

/** Every written letter that is wrong, marked. */
export function check(ctx: CrosswordContext): Step {
    if (ctx.finishedAt) return { context: ctx, events: [] };
    const wrong = ctx.letters.flatMap((l, i) => (l && l !== ctx.solution[i] ? [i] : []));
    return { context: { ...ctx, wrong }, events: [{ type: 'checked', wrong: wrong.length }] };
}
