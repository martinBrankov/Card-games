import { SIZES, isSolved, mixed, slide } from './rules';
import type { FifteenContext, FifteenEmitted } from './types';

export interface Step {
    context: FifteenContext;
    events: FifteenEmitted[];
}

export interface FifteenInput {
    level?: string;
    random?: () => number;
    /** A fixed board (tests). */
    tiles?: number[];
}

export function createContext(input: FifteenInput = {}): FifteenContext {
    const level = SIZES[input.level ?? ''] ? input.level! : 'medium';
    const size = input.tiles ? Math.round(Math.sqrt(input.tiles.length)) : SIZES[level];
    return { level, size, tiles: input.tiles ? [...input.tiles] : mixed(size, input.random ?? Math.random), moves: 0, startedAt: null, finishedAt: null };
}

export function newGame(level: string, random: () => number = Math.random): Step {
    const context = createContext({ level, random });
    return { context, events: [{ type: 'started', level: context.level, size: context.size, tiles: context.tiles }] };
}

export const solved = (ctx: FifteenContext) => isSolved(ctx.tiles);

/** Slides towards the empty place from a tapped place in its row or column; the last right slide wins. */
export function move(ctx: FifteenContext, place: number, now = Date.now()): Step {
    if (ctx.finishedAt !== null) return { context: ctx, events: [] };
    const { tiles, moved } = slide(ctx.tiles, ctx.size, place);
    if (!moved) return { context: ctx, events: [{ type: 'blocked', place }] };
    const startedAt = ctx.startedAt ?? now;
    const context: FifteenContext = { ...ctx, tiles, moves: ctx.moves + moved, startedAt };
    const events: FifteenEmitted[] = [{ type: 'slid', moved, tiles }];
    if (isSolved(tiles)) {
        events.push({ type: 'won', moves: context.moves, time: now - startedAt });
        return { context: { ...context, finishedAt: now }, events };
    }
    return { context, events };
}
