import { layoutSpots } from './layouts';
import { canMatch, deal, freePairs, pairsOfFaces, reshuffle, solvableDeal } from './rules';
import type { MahjongContext, MahjongEmitted, MahjongRules } from './types';

/** Every change to a game as a pure function: context in → next context + announcements out. */
export interface Step {
    context: MahjongContext;
    events: MahjongEmitted[];
}

export interface MahjongInput {
    rules?: Partial<MahjongRules>;
    random?: () => number;
    now?: number;
}

export const DEFAULT_MAHJONG_RULES: MahjongRules = { layout: 'pyramid' };

export function createContext(input: MahjongInput = {}): MahjongContext {
    const rules = { ...DEFAULT_MAHJONG_RULES, ...input.rules };
    const tiles = deal(layoutSpots(rules.layout), input.random ?? Math.random);
    return { rules, tiles, taken: [], total: tiles.length, hints: 0, shuffles: 0, startedAt: input.now ?? Date.now(), finishedAt: null };
}

export function newGame(ctx: MahjongContext, random: () => number = Math.random, now = Date.now()): Step {
    const context = createContext({ rules: ctx.rules, random, now });
    return { context, events: [{ type: 'started', tiles: context.tiles }] };
}

export const cleared = (ctx: MahjongContext) => ctx.tiles.length === 0;
export const stuck = (ctx: MahjongContext) => ctx.tiles.length > 0 && freePairs(ctx.tiles).length === 0;
/** Can a shuffle make the tiles left clearable? (Not when, for example, the last two lie on each other.) */
export function canShuffle(ctx: MahjongContext, random: () => number = Math.random): boolean {
    return solvableDeal(ctx.tiles, pairsOfFaces(ctx.tiles.map((t) => t.face), random), random, 20) !== null;
}

const stuckEvent = (ctx: MahjongContext): MahjongEmitted => ({ type: 'stuck', canShuffle: canShuffle(ctx) });

export const mayMatch = (ctx: MahjongContext, a: string, b: string) => canMatch(ctx.tiles, a, b);

/** Takes two matching free tiles; the last pair wins the game. */
export function match(ctx: MahjongContext, a: string, b: string, now = Date.now()): Step {
    if (!canMatch(ctx.tiles, a, b)) return { context: ctx, events: [] };
    const ta = ctx.tiles.find((t) => t.id === a)!;
    const tb = ctx.tiles.find((t) => t.id === b)!;
    const tiles = ctx.tiles.filter((t) => t !== ta && t !== tb);
    const context: MahjongContext = { ...ctx, tiles, taken: [...ctx.taken, [ta, tb]], finishedAt: tiles.length ? null : now };
    const events: MahjongEmitted[] = [{ type: 'matched', a: ta, b: tb, left: tiles.length }];
    if (!tiles.length) events.push({ type: 'won', time: now - ctx.startedAt, hints: ctx.hints, shuffles: ctx.shuffles });
    else if (stuck(context)) events.push(stuckEvent(context));
    return { context, events };
}

/** Puts the last pair back. */
export function undo(ctx: MahjongContext): Step {
    const last = ctx.taken[ctx.taken.length - 1];
    if (!last) return { context: ctx, events: [] };
    const [a, b] = last;
    const tiles = [...ctx.tiles, a, b];
    return { context: { ...ctx, tiles, taken: ctx.taken.slice(0, -1), finishedAt: null }, events: [{ type: 'restored', a, b, left: tiles.length }] };
}

/** Shows a pair that can be taken (the first one found). */
export function hint(ctx: MahjongContext): Step {
    const [pair] = freePairs(ctx.tiles);
    if (!pair) return { context: ctx, events: [stuckEvent(ctx)] };
    return { context: { ...ctx, hints: ctx.hints + 1 }, events: [{ type: 'hint', a: pair[0].id, b: pair[1].id }] };
}

/** Mixes the faces of the tiles left (so that they can be cleared, when the places allow it). */
export function shuffle(ctx: MahjongContext, random: () => number = Math.random): Step {
    if (!ctx.tiles.length) return { context: ctx, events: [] };
    const tiles = reshuffle(ctx.tiles, random);
    const context = { ...ctx, tiles, shuffles: ctx.shuffles + 1 };
    const events: MahjongEmitted[] = [{ type: 'shuffled', tiles }];
    if (stuck(context)) events.push(stuckEvent(context));
    return { context, events };
}
