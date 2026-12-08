import { LEVELS, makeRound, starsFor, type Piece, type Slot } from './rules';
import type { ShapesContext, ShapesEmitted } from './types';

export interface Step {
    context: ShapesContext;
    events: ShapesEmitted[];
}

export interface ShapesInput {
    level?: string;
    seed?: number;
    /** A fixed board (tests). */
    slots?: Slot[];
    pieces?: Piece[];
}

const levelOf = (level: string | undefined) => (level && LEVELS[level] ? level : 'easy');

export function createContext(input: ShapesInput = {}, wins = 0): ShapesContext {
    const level = levelOf(input.level);
    const { count, hint } = LEVELS[level];
    const round = input.slots && input.pieces ? { slots: input.slots, pieces: input.pieces, seed: input.seed ?? 1 } : makeRound(count, input.seed ?? (Date.now() % 2147483646) + 1);
    return { level, hint, slots: round.slots, pieces: round.pieces, placed: {}, mistakes: 0, wins, seed: round.seed, done: false };
}

const started = (ctx: ShapesContext): ShapesEmitted => ({ type: 'started', level: ctx.level, slots: ctx.slots, pieces: ctx.pieces, hint: ctx.hint });

/** A new board of a level (the wins of this visit go on). */
export function newRound(ctx: ShapesContext | null, level: string, seed?: number): Step {
    const context = createContext({ level, seed: seed ?? ctx?.seed }, ctx?.wins ?? 0);
    return { context, events: [started(context)] };
}

/** A piece let go over a hole (or over none): in it when the shapes match and the hole is free, else back. */
export function drop(ctx: ShapesContext, pieceId: number, slotId: number | null): Step {
    const piece = ctx.pieces.find((p) => p.id === pieceId);
    if (ctx.done || !piece || ctx.placed[pieceId] !== undefined) return { context: ctx, events: [] };
    const slot = slotId === null ? undefined : ctx.slots.find((s) => s.id === slotId);
    if (!slot) return { context: ctx, events: [{ type: 'rejected', piece: pieceId, wrong: false }] };
    const taken = Object.values(ctx.placed).includes(slot.id);
    if (taken || slot.kind !== piece.kind) return { context: { ...ctx, mistakes: ctx.mistakes + 1 }, events: [{ type: 'rejected', piece: pieceId, wrong: true }] };
    const placed = { ...ctx.placed, [pieceId]: slot.id };
    const events: ShapesEmitted[] = [{ type: 'placed', piece: pieceId, slot: slot.id }];
    if (Object.keys(placed).length < ctx.pieces.length) return { context: { ...ctx, placed }, events };
    const wins = ctx.wins + 1;
    events.push({ type: 'done', stars: starsFor(ctx.mistakes), wins });
    return { context: { ...ctx, placed, wins, done: true }, events };
}
