import { GOALS, SIZES, canMove, slide, spawn, type Direction, type Tile } from './rules';
import type { SlideMergeContext, SlideMergeEmitted } from './types';

export interface Step {
    context: SlideMergeContext;
    events: SlideMergeEmitted[];
}

/** A game kept between visits (the game saves it after every swipe). */
export interface SavedSlideMerge {
    level: string;
    tiles: Tile[];
    nextId: number;
    seed: number;
    score: number;
    moves: number;
    reached: boolean;
}

export interface SlideMergeInput {
    level?: string;
    /** The record of the level. */
    best?: number;
    /** Seed of the treasures (tests; else from the clock). */
    seed?: number;
    /** A game to go on with (the same level). */
    saved?: SavedSlideMerge | null;
    /** A fixed board (tests): no treasures are added at the start. */
    tiles?: Tile[];
}

const levelOf = (level: string | undefined) => (level && SIZES[level] ? level : 'medium');

/** A new game: two treasures on an empty board (or the saved game, or the given board). */
export function createContext(input: SlideMergeInput = {}): SlideMergeContext {
    const level = levelOf(input.level ?? input.saved?.level);
    const size = SIZES[level];
    const base = { level, size, goal: GOALS[level], best: input.best ?? 0, over: false };
    const saved = input.saved;
    if (saved && saved.level === level && saved.tiles.length && canMove(saved.tiles, size)) {
        return { ...base, tiles: saved.tiles.map(({ id, level: l, place }) => ({ id, level: l, place })), nextId: saved.nextId, seed: saved.seed, score: saved.score, moves: saved.moves, reached: saved.reached };
    }
    let seed = input.seed ?? (Date.now() % 2147483646) + 1;
    let tiles: Tile[] = input.tiles ? input.tiles.map((t) => ({ ...t })) : [];
    let nextId = tiles.reduce((m, t) => Math.max(m, t.id + 1), 1);
    for (let k = 0; !input.tiles && k < 2; k++) {
        const s = spawn(tiles, size, seed, nextId);
        seed = s.seed;
        if (!s.tile) break;
        tiles = [...tiles, s.tile];
        nextId++;
    }
    return { ...base, tiles, nextId, seed, score: 0, moves: 0, reached: false };
}

export function newGame(level: string, best: number, seed?: number): Step {
    const context = createContext({ level, best, seed });
    return { context, events: [{ type: 'started', level: context.level, size: context.size, goal: context.goal, tiles: context.tiles }] };
}

/** What the game keeps between visits. */
export function saveOf(ctx: SlideMergeContext): SavedSlideMerge {
    const { level, tiles, nextId, seed, score, moves, reached } = ctx;
    return { level, tiles: tiles.map(({ id, level: l, place }) => ({ id, level: l, place })), nextId, seed, score, moves, reached };
}

/** A swipe: slide and merge, add a treasure, note the goal and the end. */
export function swipe(ctx: SlideMergeContext, direction: Direction): Step {
    if (ctx.over) return { context: ctx, events: [] };
    const result = slide(ctx.tiles, ctx.size, direction, ctx.nextId);
    if (!result.moved) return { context: ctx, events: [{ type: 'blocked', direction }] };
    const born = spawn(result.tiles, ctx.size, ctx.seed, result.nextId);
    const tiles = born.tile ? [...result.tiles, born.tile] : result.tiles;
    const score = ctx.score + result.points;
    const reached = ctx.reached || result.made.some((level) => level >= ctx.goal);
    const context: SlideMergeContext = { ...ctx, tiles: tiles.map(({ id, level, place }) => ({ id, level, place })), nextId: result.nextId + (born.tile ? 1 : 0), seed: born.seed, score, moves: ctx.moves + 1, reached };
    const events: SlideMergeEmitted[] = [{ type: 'slid', direction, tiles, made: result.made, vanished: result.vanished, points: result.points, score }];
    if (reached && !ctx.reached) events.push({ type: 'reached', level: ctx.goal, score });
    if (!canMove(tiles, ctx.size)) {
        events.push({ type: 'over', score, best: Math.max(score, ctx.best), record: score > ctx.best });
        return { context: { ...context, over: true }, events };
    }
    return { context, events };
}
