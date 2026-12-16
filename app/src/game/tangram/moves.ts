/**
 * „Танграм“ as pure steps: a piece dragged by (dx, dy) units lands on the lattice, a tap turns it, a hint lays one
 * piece as in the made solution (pieces in its way go home), „Отначало“ sends every piece home.
 */
import { HOME, KINDS, LEVELS, keepOnBoard, makeFigure, polygonOf, quartersOf, sameSpot, solved, turned, type Placement } from './rules';
import type { TangramContext, TangramEmitted } from './types';

export interface Step {
    context: TangramContext;
    events: TangramEmitted[];
}

export interface TangramInput {
    level?: string;
    random?: () => number;
    now?: number;
}

const same = (context: TangramContext): Step => ({ context, events: [] });
const keysOf = (i: number, p: Placement) => quartersOf(polygonOf(KINDS[i], p));

export function createContext(input: TangramInput = {}): TangramContext {
    const level = input.level ?? 'easy';
    const figure = makeFigure(level, input.random ?? Math.random);
    return { level, solution: figure.solution, quarters: figure.quarters, pieces: HOME.map((p) => ({ ...p })), lines: (LEVELS[level] ?? LEVELS.easy).lines, moves: 0, hints: 0, startedAt: input.now ?? Date.now(), finishedAt: null, won: false };
}

export function newGame(_ctx: TangramContext, level: string, random: () => number = Math.random, now = Date.now()): Step {
    return { context: createContext({ level, random, now }), events: [{ type: 'started', level }] };
}

/** The new pieces; the win when they cover the figure. */
function settle(ctx: TangramContext, pieces: Placement[], events: TangramEmitted[], now: number, hinted = false): Step {
    const won = solved(pieces, ctx.quarters) && pieces.every((p, i) => {
        const target = ctx.solution[i];
        return p.x === target.x && p.y === target.y && p.r === target.r && p.f === target.f;
    });
    const context = { ...ctx, pieces, moves: ctx.moves + 1, hints: ctx.hints + (hinted ? 1 : 0), won, finishedAt: won ? now : null };
    if (won) events.push({ type: 'won', time: now - ctx.startedAt, moves: context.moves, hints: context.hints });
    return { context, events };
}

/** A piece dragged by (dx, dy) units: onto the nearest lattice point, kept on the board. */
export function move(ctx: TangramContext, piece: number, dx: number, dy: number, now = Date.now()): Step {
    if (ctx.won || !ctx.pieces[piece]) return same(ctx);
    const p = ctx.pieces[piece];
    const placed = keepOnBoard(KINDS[piece], { ...p, x: Math.round(p.x + dx), y: Math.round(p.y + dy) });
    const pieces = ctx.pieces.map((q, i) => (i === piece ? placed : q));
    const figure = new Set(ctx.quarters);
    const inside = keysOf(piece, placed).every((k) => figure.has(k));
    return settle(ctx, pieces, [{ type: 'moved', piece, inside }], now);
}

/** A tap: a quarter turn (the parallelogram also mirrors), staying where it was. */
export function turn(ctx: TangramContext, piece: number, now = Date.now()): Step {
    if (ctx.won || !ctx.pieces[piece]) return same(ctx);
    const pieces = ctx.pieces.map((q, i) => (i === piece ? turned(KINDS[piece], q) : q));
    return settle(ctx, pieces, [{ type: 'turned', piece }], now);
}

/** Lays one piece where the solution has it (pieces lying in that spot go home). */
export function hint(ctx: TangramContext, now = Date.now()): Step {
    if (ctx.won) return same(ctx);
    const spots = ctx.solution.map((p, i) => keysOf(i, p));
    const mine = ctx.pieces.map((p, i) => keysOf(i, p));
    const fits = (piece: number, spot: number) => piece === spot && ctx.pieces[piece].r === ctx.solution[spot].r && ctx.pieces[piece].f === ctx.solution[spot].f && sameSpot(mine[piece], spots[spot]);
    const spot = spots.findIndex((_, s) => !ctx.pieces.some((_p, i) => fits(i, s)));
    if (spot < 0) return same(ctx);
    const piece = spot;
    const target = new Set(spots[spot]);
    const pieces = ctx.pieces.map((p, i) => {
        if (i === piece) return { ...ctx.solution[spot] };
        return mine[i].some((k) => target.has(k)) ? { ...HOME[i] } : p;
    });
    return settle(ctx, pieces, [{ type: 'moved', piece, inside: true }], now, true);
}

export function reset(ctx: TangramContext): Step {
    if (ctx.won) return same(ctx);
    return same({ ...ctx, pieces: HOME.map((p) => ({ ...p })) });
}
