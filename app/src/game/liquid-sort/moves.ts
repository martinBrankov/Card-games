/**
 * „Сортирай течностите“ as pure steps: a tap picks a tube, a second tap pours into another (or picks it, when the
 * pour is not allowed); undo, restart, one extra empty tube, a hint (the solver's next pour) and a new puzzle.
 */
import { canPour, CAPACITY, complete, hasMove, makePuzzle, pour, solve, sorted, type Tubes } from './rules';
import type { LiquidSortContext, LiquidSortEmitted } from './types';

export interface Step {
    context: LiquidSortContext;
    events: LiquidSortEmitted[];
}

export interface LiquidSortInput {
    level?: string;
    random?: () => number;
    /** Fixed tubes (tests). */
    tubes?: Tubes;
}

const same = (context: LiquidSortContext): Step => ({ context, events: [] });

export function createContext(input: LiquidSortInput = {}): LiquidSortContext {
    const level = input.level ?? 'easy';
    const tubes = input.tubes ?? makePuzzle(level, input.random ?? Math.random);
    return { level, capacity: CAPACITY, start: tubes, tubes, selected: -1, history: [], moves: 0, hints: 0, extra: false, stuck: false, won: false, plan: [], planFor: '' };
}

export function newGame(_ctx: LiquidSortContext, level: string, random: () => number = Math.random): Step {
    return { context: createContext({ level, random }), events: [{ type: 'started', level }] };
}

/** Pours `from` → `to` (allowed already): history, the count, a filled tube, a dead end, the win. */
function pourStep(ctx: LiquidSortContext, from: number, to: number, hinted: boolean): Step {
    const done = pour(ctx.tubes, from, to, ctx.capacity);
    const won = sorted(done.tubes, ctx.capacity);
    const context: LiquidSortContext = {
        ...ctx,
        tubes: done.tubes,
        history: [...ctx.history, ctx.tubes],
        selected: -1,
        moves: ctx.moves + 1,
        hints: ctx.hints + (hinted ? 1 : 0),
        stuck: !won && !hasMove(done.tubes, ctx.capacity),
        won,
    };
    const events: LiquidSortEmitted[] = [{ type: 'poured', from, to, count: done.count, colour: done.colour }];
    if (complete(done.tubes[to], ctx.capacity)) events.push({ type: 'filled', tube: to });
    if (context.stuck) events.push({ type: 'stuck' });
    if (won) events.push({ type: 'won', moves: context.moves, hints: context.hints });
    return { context, events };
}

const pickable = (ctx: LiquidSortContext, tube: number) => (ctx.tubes[tube]?.length ?? 0) > 0 && !complete(ctx.tubes[tube], ctx.capacity);

/** A tap on a tube: pick it, put it down, pour into it, or pick it instead when the pour is not allowed. */
export function tap(ctx: LiquidSortContext, tube: number): Step {
    if (ctx.won || tube < 0 || tube >= ctx.tubes.length) return same(ctx);
    if (ctx.selected === tube) return same({ ...ctx, selected: -1 });
    if (ctx.selected < 0) return pickable(ctx, tube) ? { context: { ...ctx, selected: tube }, events: [{ type: 'selected', tube }] } : same(ctx);
    if (canPour(ctx.tubes, ctx.selected, tube, ctx.capacity)) return pourStep(ctx, ctx.selected, tube, false);
    const events: LiquidSortEmitted[] = [{ type: 'refused', tube }];
    if (!pickable(ctx, tube)) return { context: { ...ctx, selected: -1 }, events };
    return { context: { ...ctx, selected: tube }, events: [...events, { type: 'selected', tube }] };
}

export function undo(ctx: LiquidSortContext): Step {
    if (ctx.won || !ctx.history.length) return same(ctx);
    const tubes = ctx.history[ctx.history.length - 1];
    return same({ ...ctx, tubes, history: ctx.history.slice(0, -1), selected: -1, stuck: false });
}

export function reset(ctx: LiquidSortContext): Step {
    if (ctx.won) return same(ctx);
    return same({ ...ctx, tubes: ctx.start, history: [], selected: -1, moves: 0, stuck: false });
}

/** One more empty tube, once a puzzle (also in the start and in the undo history, so they keep their tube count). */
export function addTube(ctx: LiquidSortContext): Step {
    if (ctx.won || ctx.extra) return same(ctx);
    const plus = (tubes: Tubes): Tubes => [...tubes, []];
    return same({ ...ctx, start: plus(ctx.start), tubes: plus(ctx.tubes), history: ctx.history.map(plus), extra: true, selected: -1, stuck: false });
}

const stateOf = (tubes: Tubes) => JSON.stringify(tubes);

/** The next pour of the solver's way from here (kept while the player follows it), or „stuck“ when it finds none. */
export function hint(ctx: LiquidSortContext): Step {
    if (ctx.won) return same(ctx);
    const way = ctx.plan.length && ctx.planFor === stateOf(ctx.tubes) ? ctx.plan : solve(ctx.tubes, ctx.capacity);
    if (!way || !way.length) return { context: { ...ctx, selected: -1, stuck: true, plan: [], planFor: '' }, events: [{ type: 'stuck' }] };
    const step = pourStep(ctx, way[0].from, way[0].to, true);
    return { ...step, context: { ...step.context, plan: way.slice(1), planFor: stateOf(step.context.tubes) } };
}
