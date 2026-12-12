/**
 * „Дартс“ as pure steps: a dart thrown at a point lands a little off it (by the level), scores, counts down – a
 * bust takes the visit back –, three darts end a visit; the next visit clears the board.
 */
import { DARTS_PER_VISIT, LEVELS, apply, nextRandom, scoreAt } from './rules';
import type { DartsContext, DartsEmitted } from './types';

export interface Step {
    context: DartsContext;
    events: DartsEmitted[];
}

export interface DartsInput {
    level?: string;
    seed?: number;
    /** A score to start from (tests). */
    remaining?: number;
}

/** The board's radius in px the level's scatter is given for. */
const BOARD_PX = 150;

const same = (context: DartsContext): Step => ({ context, events: [] });

export function createContext(input: DartsInput = {}): DartsContext {
    const level = input.level ?? 'easy';
    const start = input.remaining ?? (LEVELS[level] ?? LEVELS.easy).start;
    return { level, remaining: start, visitStart: start, visit: [], visitDone: false, bust: false, thrown: 0, seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)), won: false };
}

export function newGame(_ctx: DartsContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

/** A new visit: the board cleared. */
export function nextVisit(ctx: DartsContext): Step {
    if (!ctx.visitDone || ctx.won) return same(ctx);
    return same({ ...ctx, visit: [], visitDone: false, bust: false, visitStart: ctx.remaining });
}

/** A dart thrown at (x, y) (board units): it strays by up to the level's scatter, in a random way. */
export function throwDart(ctx: DartsContext, x: number, y: number): Step {
    if (ctx.won) return same(ctx);
    const base = ctx.visitDone ? nextVisit(ctx).context : ctx;
    const lv = LEVELS[base.level] ?? LEVELS.easy;
    const a = nextRandom(base.seed);
    const b = nextRandom(a.seed);
    // a gentle spread: most darts near the aim, a few further
    const r = (Math.sqrt(a.value) * lv.scatter) / BOARD_PX;
    const angle = b.value * Math.PI * 2;
    const lx = x + Math.cos(angle) * r;
    const ly = y + Math.sin(angle) * r;
    const hit = scoreAt(lx, ly);
    const dart = { x: lx, y: ly, hit };
    const done = apply(base.remaining, hit, lv.doubleOut);
    const visit = [...base.visit, dart];
    const events: DartsEmitted[] = [{ type: 'hit', dart }];
    let context: DartsContext = { ...base, seed: b.seed, visit, thrown: base.thrown + 1, remaining: done.remaining };
    if (done.bust) {
        events.push({ type: 'bust' });
        context = { ...context, remaining: base.visitStart, bust: true, visitDone: true };
        return { context, events };
    }
    if (done.finished) {
        events.push({ type: 'visit', points: base.visitStart }, { type: 'won', thrown: context.thrown });
        return { context: { ...context, won: true, visitDone: true }, events };
    }
    if (visit.length >= DARTS_PER_VISIT) {
        events.push({ type: 'visit', points: base.visitStart - done.remaining });
        context = { ...context, visitDone: true };
    }
    return { context, events };
}
