import { LAYOUTS, deal, starsFor } from './rules';
import type { PairsContext, PairsEmitted } from './types';

export interface Step {
    context: PairsContext;
    events: PairsEmitted[];
}

export interface PairsInput {
    level?: string;
    seed?: number;
    /** A fixed deal (tests). */
    faces?: number[];
}

const levelOf = (level: string | undefined) => (level && LAYOUTS[level] ? level : 'easy');

export function createContext(input: PairsInput = {}, wins = 0): PairsContext {
    const level = levelOf(input.level);
    const { cols, rows } = LAYOUTS[level];
    const dealt = input.faces ? { faces: [...input.faces], seed: input.seed ?? 1 } : deal(cols, rows, input.seed ?? (Date.now() % 2147483646) + 1);
    return { level, cols, rows, faces: dealt.faces, matched: dealt.faces.map(() => false), open: [], tries: 0, seed: dealt.seed, wins, finished: false };
}

export function newGame(ctx: PairsContext | null, level: string, seed?: number): Step {
    const context = createContext({ level, seed: seed ?? ctx?.seed }, ctx?.wins ?? 0);
    return { context, events: [{ type: 'started', level: context.level, cols: context.cols, rows: context.rows }] };
}

/**
 * Turns a card over. A tap while two different cards still lie open turns those back first; the second
 * card of a turn either makes a pair (they stay up) or not (they stay up until CLOSE or the next tap).
 */
export function flip(ctx: PairsContext, index: number): Step {
    if (ctx.finished || index < 0 || index >= ctx.faces.length || ctx.matched[index] || ctx.open.includes(index)) return { context: ctx, events: [] };
    const events: PairsEmitted[] = [];
    let open = ctx.open;
    if (open.length === 2) {
        events.push({ type: 'closed', indices: open });
        open = [];
    }
    open = [...open, index];
    events.push({ type: 'opened', index, face: ctx.faces[index] });
    if (open.length < 2) return { context: { ...ctx, open }, events };
    const [a, b] = open as [number, number];
    const tries = ctx.tries + 1;
    if (ctx.faces[a] !== ctx.faces[b]) {
        events.push({ type: 'missed', indices: [a, b] });
        return { context: { ...ctx, open, tries }, events };
    }
    const matched = ctx.matched.map((m, i) => m || i === a || i === b);
    events.push({ type: 'matched', indices: [a, b], face: ctx.faces[a] });
    const context: PairsContext = { ...ctx, open: [], tries, matched };
    if (!matched.every(Boolean)) return { context, events };
    const wins = ctx.wins + 1;
    events.push({ type: 'won', tries, stars: starsFor(tries, ctx.faces.length / 2), wins });
    return { context: { ...context, wins, finished: true }, events };
}

/** Turns two different open cards back. */
export function close(ctx: PairsContext): Step {
    if (ctx.open.length !== 2) return { context: ctx, events: [] };
    return { context: { ...ctx, open: [] }, events: [{ type: 'closed', indices: ctx.open }] };
}
