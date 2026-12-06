import { PEERS, completedUnits, makePuzzle } from './rules';
import type { SudokuContext, SudokuEmitted } from './types';

/** Every change to a game as a pure function: context in → next context + announcements out. */
export interface Step {
    context: SudokuContext;
    events: SudokuEmitted[];
}

export interface SudokuInput {
    level?: string;
    maxMistakes?: number;
    random?: () => number;
    now?: number;
    /** A fixed puzzle (tests): clues + solution. */
    puzzle?: { puzzle: number[]; solution: number[] };
}

export const DEFAULT_MAX_MISTAKES = 3;

export function createContext(input: SudokuInput = {}): SudokuContext {
    const level = input.level ?? 'easy';
    const { puzzle, solution } = input.puzzle ?? makePuzzle(level, input.random ?? Math.random);
    return {
        level,
        puzzle: [...puzzle],
        solution: [...solution],
        values: [...puzzle],
        notes: new Array<number>(81).fill(0),
        mistakes: 0,
        maxMistakes: input.maxMistakes ?? DEFAULT_MAX_MISTAKES,
        hints: 0,
        history: [],
        startedAt: input.now ?? Date.now(),
        finishedAt: null,
    };
}

export function newGame(ctx: SudokuContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    const context = createContext({ level, maxMistakes: ctx.maxMistakes, random, now });
    return { context, events: [{ type: 'started', level }] };
}

const unchanged = (ctx: SudokuContext): Step => ({ context: ctx, events: [] });
export const isGiven = (ctx: SudokuContext, cell: number) => ctx.puzzle[cell] !== 0;
export const solved = (ctx: SudokuContext) => ctx.values.every((v, i) => v === ctx.solution[i]);
export const outOfMistakes = (ctx: SudokuContext) => ctx.maxMistakes > 0 && ctx.mistakes >= ctx.maxMistakes;

function remember(ctx: SudokuContext, cell: number): SudokuContext['history'] {
    return [...ctx.history, { cell, value: ctx.values[cell], notes: [...ctx.notes] }];
}

/**
 * Puts a digit in a cell that is not a clue. A right digit clears that digit from the pencil marks of
 * its row, column and box; a wrong one stays (shown red) and counts as a mistake.
 */
export function put(ctx: SudokuContext, cell: number, digit: number, now = Date.now()): Step {
    if (cell < 0 || cell > 80 || digit < 1 || digit > 9 || isGiven(ctx, cell) || ctx.values[cell] === digit) return unchanged(ctx);
    const correct = ctx.solution[cell] === digit;
    const values = [...ctx.values];
    values[cell] = digit;
    const notes = [...ctx.notes];
    notes[cell] = 0;
    if (correct) for (const p of PEERS[cell]) notes[p] &= ~(1 << digit);
    const mistakes = ctx.mistakes + (correct ? 0 : 1);
    const context: SudokuContext = { ...ctx, values, notes, mistakes, history: remember(ctx, cell) };
    const events: SudokuEmitted[] = [{ type: 'placed', cell, digit, correct }];
    if (correct) {
        const units = completedUnits(values, ctx.solution, cell);
        if (units.length) events.push({ type: 'completed', cells: [...new Set(units.flat())] });
    } else events.push({ type: 'mistake', cell, mistakes });
    return finish(context, events, now);
}

/** Win or loss after a move. */
function finish(context: SudokuContext, events: SudokuEmitted[], now: number): Step {
    if (solved(context)) {
        const done = { ...context, finishedAt: now };
        return { context: done, events: [...events, { type: 'won', time: now - context.startedAt, mistakes: context.mistakes, hints: context.hints }] };
    }
    if (outOfMistakes(context)) return { context: { ...context, finishedAt: now }, events: [...events, { type: 'lost', mistakes: context.mistakes }] };
    return { context, events };
}

/** Toggles a pencil mark in an empty cell. */
export function note(ctx: SudokuContext, cell: number, digit: number): Step {
    if (cell < 0 || cell > 80 || digit < 1 || digit > 9 || ctx.values[cell] !== 0) return unchanged(ctx);
    const notes = [...ctx.notes];
    notes[cell] ^= 1 << digit;
    return { context: { ...ctx, notes, history: remember(ctx, cell) }, events: [] };
}

/** Empties a cell that is not a clue (its digit and its pencil marks). */
export function erase(ctx: SudokuContext, cell: number): Step {
    if (cell < 0 || cell > 80 || isGiven(ctx, cell) || (ctx.values[cell] === 0 && ctx.notes[cell] === 0)) return unchanged(ctx);
    const values = [...ctx.values];
    values[cell] = 0;
    const notes = [...ctx.notes];
    notes[cell] = 0;
    return { context: { ...ctx, values, notes, history: remember(ctx, cell) }, events: [] };
}

/** Fills a cell with its right digit: the chosen one when it is empty or wrong, else the first such cell. */
export function hint(ctx: SudokuContext, chosen: number | null, now = Date.now()): Step {
    const needs = (c: number) => ctx.values[c] !== ctx.solution[c];
    const cell = chosen !== null && chosen >= 0 && chosen < 81 && needs(chosen) ? chosen : ctx.values.findIndex((_, c) => needs(c));
    if (cell < 0) return unchanged(ctx);
    const digit = ctx.solution[cell];
    const values = [...ctx.values];
    values[cell] = digit;
    const notes = [...ctx.notes];
    notes[cell] = 0;
    for (const p of PEERS[cell]) notes[p] &= ~(1 << digit);
    const context: SudokuContext = { ...ctx, values, notes, hints: ctx.hints + 1, history: remember(ctx, cell) };
    const events: SudokuEmitted[] = [{ type: 'placed', cell, digit, correct: true }];
    const units = completedUnits(values, ctx.solution, cell);
    if (units.length) events.push({ type: 'completed', cells: [...new Set(units.flat())] });
    return finish(context, events, now);
}

/** Takes back the last change (mistakes and hints stay counted). */
export function undo(ctx: SudokuContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (!last) return unchanged(ctx);
    const values = [...ctx.values];
    values[last.cell] = last.value;
    return { context: { ...ctx, values, notes: [...last.notes], history: ctx.history.slice(0, -1) }, events: [] };
}
