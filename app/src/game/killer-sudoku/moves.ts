/**
 * „Убийствено судоку“ as pure steps: the moves of „Судоку“ (put, pencil marks, erase, hint, undo) on a
 * context that also carries the cages; a new game makes a killer puzzle.
 */
import * as sudoku from '../sudoku/moves';
import { makeKiller, type KillerPuzzle } from './rules';
import type { KillerContext, KillerEmitted } from './types';

export interface Step {
    context: KillerContext;
    events: KillerEmitted[];
}

export interface KillerInput {
    level?: string;
    maxMistakes?: number;
    random?: () => number;
    now?: number;
    /** A fixed puzzle (tests). */
    puzzle?: KillerPuzzle;
}

export function createContext(input: KillerInput = {}): KillerContext {
    const level = input.level ?? 'easy';
    const made = input.puzzle ?? makeKiller(level, input.random ?? Math.random);
    const base = sudoku.createContext({ level, maxMistakes: input.maxMistakes, now: input.now, puzzle: { puzzle: made.puzzle, solution: made.solution } });
    return { ...base, cages: made.cages.map((c) => ({ cells: [...c.cells], sum: c.sum })) };
}

export function newGame(ctx: KillerContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    return { context: createContext({ level, maxMistakes: ctx.maxMistakes, random, now }), events: [{ type: 'started', level }] };
}

/** A sudoku step on a killer context (the cages stay). */
const keep = (ctx: KillerContext, step: sudoku.Step): Step => ({ context: { ...step.context, cages: ctx.cages }, events: step.events });

export const put = (ctx: KillerContext, cell: number, digit: number, now = Date.now()) => keep(ctx, sudoku.put(ctx, cell, digit, now));
export const note = (ctx: KillerContext, cell: number, digit: number) => keep(ctx, sudoku.note(ctx, cell, digit));
export const erase = (ctx: KillerContext, cell: number) => keep(ctx, sudoku.erase(ctx, cell));
export const hint = (ctx: KillerContext, cell: number | null, now = Date.now()) => keep(ctx, sudoku.hint(ctx, cell, now));
export const undo = (ctx: KillerContext) => keep(ctx, sudoku.undo(ctx));
export const { solved, outOfMistakes } = sudoku;
