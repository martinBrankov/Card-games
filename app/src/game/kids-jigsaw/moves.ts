/**
 * „Пъзел от 4–9 парчета“ as pure steps: a new picture (the next one in turn, cut anew), a piece dropped on its own
 * place stays (on another place it is a miss and goes back; dropped beside the frame it just lies there); every
 * piece placed ends the picture with stars.
 */
import { LEVELS, PICTURES, makeEdges, nextRandom, starsFor } from './rules';
import type { KidsJigsawContext, KidsJigsawEmitted } from './types';

export interface Step {
    context: KidsJigsawContext;
    events: KidsJigsawEmitted[];
}

export interface KidsJigsawInput {
    level?: string;
    picture?: number;
    seed?: number;
}

const levelOf = (level: string | undefined) => (level && LEVELS[level] ? level : 'easy');
const same = (context: KidsJigsawContext): Step => ({ context, events: [] });

export function createContext(input: KidsJigsawInput = {}, wins = 0): KidsJigsawContext {
    const level = levelOf(input.level);
    const { size } = LEVELS[level];
    let seed = Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646));
    const random = () => {
        const r = nextRandom(seed);
        seed = r.seed;
        return r.value;
    };
    const edges = makeEdges(size, size, random);
    const picture = (((input.picture ?? 0) % PICTURES) + PICTURES) % PICTURES;
    return { level, size, picture, edges, placed: Array.from({ length: size * size }, () => false), seed, misses: 0, wins, done: false };
}

/** The next picture of a level (the stars of this visit stay when the level stays). */
export function nextPicture(ctx: KidsJigsawContext | null, level: string, seed?: number): Step {
    const keep = ctx && ctx.level === levelOf(level);
    const context = createContext({ level, picture: (ctx?.picture ?? -1) + 1, seed: seed ?? ctx?.seed }, keep ? ctx.wins : 0);
    return { context, events: [{ type: 'started', level: context.level, picture: context.picture }] };
}

/** A piece let go near `slot` (−1 = near none). */
export function drop(ctx: KidsJigsawContext, piece: number, slot: number): Step {
    if (ctx.done || ctx.placed[piece] !== false) return same(ctx);
    if (slot < 0) return same(ctx);
    if (slot !== piece) return { context: { ...ctx, misses: ctx.misses + 1 }, events: [{ type: 'missed', piece }] };
    const placed = ctx.placed.map((p, i) => p || i === piece);
    const events: KidsJigsawEmitted[] = [{ type: 'placed', piece }];
    if (!placed.every(Boolean)) return { context: { ...ctx, placed }, events };
    events.push({ type: 'done', stars: starsFor(ctx.misses) });
    return { context: { ...ctx, placed, wins: ctx.wins + 1, done: true }, events };
}
