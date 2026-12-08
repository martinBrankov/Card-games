/** „Кран“ rules as pure steps: floors, lives, a combo of perfect drops, points, the record. */

export interface CraneContext {
    /** The mode (menu level). */
    mode: number;
    floors: number;
    lives: number;
    score: number;
    /** Perfect drops in a row. */
    combo: number;
    record: number;
}

export type CraneEvent = { type: 'DROP' } | { type: 'LANDED'; perfect: boolean } | { type: 'MISSED' } | { type: 'PLAY'; mode: number } | { type: 'RETRY' };

export type CraneEmitted =
    | { type: 'start'; mode: number }
    | { type: 'dropped' }
    | { type: 'landed'; floors: number; perfect: boolean; combo: number; points: number; score: number }
    | { type: 'missed'; lives: number }
    | { type: 'over'; floors: number; score: number; record: boolean };

export type CranePhase = 'swinging' | 'falling' | 'over';

export interface Step {
    context: CraneContext;
    events: CraneEmitted[];
}

export const LIVES = 3;

export interface CraneInput {
    mode?: number;
    record?: number;
}

export function start(mode: number, record: number): Step {
    return { context: { mode, floors: 0, lives: LIVES, score: 0, combo: 0, record }, events: [{ type: 'start', mode }] };
}

export function createContext(input: CraneInput = {}): CraneContext {
    return start(input.mode ?? 0, input.record ?? 0).context;
}

/** A floor: 10 points, a perfect one 10 more per drop in the combo. */
export function landed(ctx: CraneContext, perfect: boolean): Step {
    const combo = perfect ? ctx.combo + 1 : 0;
    const points = 10 + (perfect ? 10 * combo : 0);
    const floors = ctx.floors + 1;
    const score = ctx.score + points;
    return { context: { ...ctx, floors, combo, score }, events: [{ type: 'landed', floors, perfect, combo, points, score }] };
}

/** A block fell: a life less; with none left the game is over (a new record is kept). */
export function missed(ctx: CraneContext): Step {
    const lives = Math.max(0, ctx.lives - 1);
    const next = { ...ctx, lives, combo: 0 };
    if (lives > 0) return { context: next, events: [{ type: 'missed', lives }] };
    const record = ctx.score > ctx.record;
    return { context: { ...next, record: Math.max(ctx.record, ctx.score) }, events: [{ type: 'missed', lives }, { type: 'over', floors: ctx.floors, score: ctx.score, record }] };
}
