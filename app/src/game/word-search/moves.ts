/** „Търсене на думи“ as pure steps: a line marked (a word found or not), a hint (a word's first letter), a new grid. */
import { lineCells, makeGrid, wordOn } from './rules';
import type { WordSearchContext, WordSearchEmitted } from './types';

export interface Step {
    context: WordSearchContext;
    events: WordSearchEmitted[];
}

export interface WordSearchInput {
    level?: string;
    /** Theme → its words. */
    themes?: Record<string, readonly string[]>;
    random?: () => number;
    now?: number;
}

const FALLBACK: Record<string, readonly string[]> = { Думи: ['КОТКА', 'КУЧЕ', 'ДОМ', 'МОРЕ', 'ГОРА', 'РЕКА', 'НЕБЕ', 'СЛЪНЦЕ'] };

export function createContext(input: WordSearchInput = {}): WordSearchContext {
    const level = input.level ?? 'easy';
    const random = input.random ?? Math.random;
    const themes = input.themes && Object.keys(input.themes).length ? input.themes : FALLBACK;
    const names = Object.keys(themes);
    const theme = names[Math.floor(random() * names.length)];
    const grid = makeGrid(themes[theme], level, random);
    return { level, themes, theme, size: grid.size, letters: grid.letters, words: grid.words, found: [], hints: 0, startedAt: input.now ?? Date.now(), finishedAt: null };
}

export function newGame(ctx: WordSearchContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    const context = createContext({ level, themes: ctx.themes, random, now });
    return { context, events: [{ type: 'started', level, size: context.size, theme: context.theme }] };
}

export const allFound = (ctx: WordSearchContext) => ctx.found.length === ctx.words.length;

/** A line from one square to another: the word on it counts once. */
export function pick(ctx: WordSearchContext, from: number, to: number, now = Date.now()): Step {
    if (ctx.finishedAt) return { context: ctx, events: [] };
    const cells = lineCells(ctx.size, from, to);
    if (!cells) return { context: ctx, events: [] };
    const index = wordOn(ctx.words, cells);
    if (index < 0 || ctx.found.includes(index)) return { context: ctx, events: [{ type: 'missed', word: cells.map((c) => ctx.letters[c]).join('') }] };
    const found = [...ctx.found, index];
    const context = { ...ctx, found };
    const events: WordSearchEmitted[] = [{ type: 'found', index, word: ctx.words[index].word, cells: ctx.words[index].cells }];
    if (allFound(context)) {
        events.push({ type: 'won', time: now - ctx.startedAt, hints: ctx.hints });
        return { context: { ...context, finishedAt: now }, events };
    }
    return { context, events };
}

/** The first letter of the first word not found yet. */
export function hint(ctx: WordSearchContext): Step {
    if (ctx.finishedAt) return { context: ctx, events: [] };
    const index = ctx.words.findIndex((_, i) => !ctx.found.includes(i));
    if (index < 0) return { context: ctx, events: [] };
    const w = ctx.words[index];
    return { context: { ...ctx, hints: ctx.hints + 1 }, events: [{ type: 'hinted', cell: w.cells[0], word: w.word }] };
}
