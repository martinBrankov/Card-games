/** „Какуро“ as pure steps (like „Судоку“): a digit, a pencil mark, erase, hint, undo; a run filled right flashes. */
import { makeKakuro, type KakuroPuzzle } from './rules';
import type { KakuroContext, KakuroEmitted } from './types';

export interface Step {
    context: KakuroContext;
    events: KakuroEmitted[];
}

export interface KakuroInput {
    level?: string;
    maxMistakes?: number;
    random?: () => number;
    now?: number;
    /** A fixed puzzle (tests). */
    puzzle?: KakuroPuzzle;
}

export const DEFAULT_MAX_MISTAKES = 3;

export function createContext(input: KakuroInput = {}): KakuroContext {
    const level = input.level ?? 'easy';
    const p = input.puzzle ?? makeKakuro(level, input.random ?? Math.random);
    return {
        level,
        size: p.size,
        blocks: [...p.blocks],
        runs: p.runs.map((r) => ({ ...r, cells: [...r.cells] })),
        givens: [...p.givens],
        solution: [...p.solution],
        values: [...p.givens],
        notes: new Array<number>(p.size * p.size).fill(0),
        mistakes: 0,
        maxMistakes: input.maxMistakes ?? DEFAULT_MAX_MISTAKES,
        hints: 0,
        history: [],
        startedAt: input.now ?? Date.now(),
        finishedAt: null,
    };
}

export function newGame(ctx: KakuroContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    const context = createContext({ level, maxMistakes: ctx.maxMistakes, random, now });
    return { context, events: [{ type: 'started', level, size: context.size }] };
}

const unchanged = (ctx: KakuroContext): Step => ({ context: ctx, events: [] });
const white = (ctx: KakuroContext, cell: number) => cell >= 0 && cell < ctx.blocks.length && !ctx.blocks[cell];
export const isGiven = (ctx: KakuroContext, cell: number) => ctx.givens[cell] !== 0;
export const solved = (ctx: KakuroContext) => ctx.values.every((v, i) => ctx.blocks[i] || v === ctx.solution[i]);
export const outOfMistakes = (ctx: KakuroContext) => ctx.maxMistakes > 0 && ctx.mistakes >= ctx.maxMistakes;

/** The cells sharing a run with `cell`. */
export function peersOf(ctx: KakuroContext, cell: number): number[] {
    return [...new Set(ctx.runs.filter((r) => r.cells.includes(cell)).flatMap((r) => r.cells))].filter((c) => c !== cell);
}

function remember(ctx: KakuroContext, cell: number): KakuroContext['history'] {
    return [...ctx.history, { cell, value: ctx.values[cell], notes: [...ctx.notes] }];
}

function finish(context: KakuroContext, events: KakuroEmitted[], now: number): Step {
    if (solved(context)) return { context: { ...context, finishedAt: now }, events: [...events, { type: 'won', time: now - context.startedAt, mistakes: context.mistakes, hints: context.hints }] };
    if (outOfMistakes(context)) return { context: { ...context, finishedAt: now }, events: [...events, { type: 'lost', mistakes: context.mistakes }] };
    return { context, events };
}

/** The runs through `cell` now full and right. */
function completed(ctx: KakuroContext, values: readonly number[], cell: number): number[] {
    return [...new Set(ctx.runs.filter((r) => r.cells.includes(cell) && r.cells.every((c) => values[c] === ctx.solution[c])).flatMap((r) => r.cells))];
}

/** A right digit clears itself from the pencil marks of its runs; a wrong one stays red and counts. */
export function put(ctx: KakuroContext, cell: number, digit: number, now = Date.now()): Step {
    if (!white(ctx, cell) || digit < 1 || digit > 9 || isGiven(ctx, cell) || ctx.values[cell] === digit) return unchanged(ctx);
    const correct = ctx.solution[cell] === digit;
    const values = [...ctx.values];
    values[cell] = digit;
    const notes = [...ctx.notes];
    notes[cell] = 0;
    if (correct) for (const p of peersOf(ctx, cell)) notes[p] &= ~(1 << digit);
    const mistakes = ctx.mistakes + (correct ? 0 : 1);
    const context: KakuroContext = { ...ctx, values, notes, mistakes, history: remember(ctx, cell) };
    const events: KakuroEmitted[] = [{ type: 'placed', cell, digit, correct }];
    if (correct) {
        const cells = completed(ctx, values, cell);
        if (cells.length) events.push({ type: 'completed', cells });
    } else events.push({ type: 'mistake', cell, mistakes });
    return finish(context, events, now);
}

export function note(ctx: KakuroContext, cell: number, digit: number): Step {
    if (!white(ctx, cell) || digit < 1 || digit > 9 || ctx.values[cell] !== 0) return unchanged(ctx);
    const notes = [...ctx.notes];
    notes[cell] ^= 1 << digit;
    return { context: { ...ctx, notes, history: remember(ctx, cell) }, events: [] };
}

export function erase(ctx: KakuroContext, cell: number): Step {
    if (!white(ctx, cell) || isGiven(ctx, cell) || (ctx.values[cell] === 0 && ctx.notes[cell] === 0)) return unchanged(ctx);
    const values = [...ctx.values];
    values[cell] = 0;
    const notes = [...ctx.notes];
    notes[cell] = 0;
    return { context: { ...ctx, values, notes, history: remember(ctx, cell) }, events: [] };
}

/** The chosen cell's right digit (or the first cell that needs one). */
export function hint(ctx: KakuroContext, chosen: number | null, now = Date.now()): Step {
    const needs = (c: number) => white(ctx, c) && ctx.values[c] !== ctx.solution[c];
    const cell = chosen !== null && needs(chosen) ? chosen : ctx.values.findIndex((_, c) => needs(c));
    if (cell < 0) return unchanged(ctx);
    const digit = ctx.solution[cell];
    const values = [...ctx.values];
    values[cell] = digit;
    const notes = [...ctx.notes];
    notes[cell] = 0;
    for (const p of peersOf(ctx, cell)) notes[p] &= ~(1 << digit);
    const context: KakuroContext = { ...ctx, values, notes, hints: ctx.hints + 1, history: remember(ctx, cell) };
    const events: KakuroEmitted[] = [{ type: 'placed', cell, digit, correct: true }];
    const cells = completed(ctx, values, cell);
    if (cells.length) events.push({ type: 'completed', cells });
    return finish(context, events, now);
}

export function undo(ctx: KakuroContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last) return unchanged(ctx);
    const values = [...ctx.values];
    values[last.cell] = last.value;
    return { context: { ...ctx, values, notes: [...last.notes], history: ctx.history.slice(0, -1) }, events: [] };
}
