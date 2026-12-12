/**
 * „Змия“ as pure steps: a turn is queued (never straight back), a step moves the snake (eats, grows, speeds up,
 * brings a gem now and then) or ends the game when it hits a wall, a stone or itself.
 */
import { GEM_EVERY, GEM_POINTS, GEM_STEPS, LEVELS, MEAL_POINTS, OPPOSITE, freeSquare, placeStones, speedOf, startSnake, stepFrom, type Dir } from './rules';
import type { SnakeContext, SnakeEmitted } from './types';

export interface Step {
    context: SnakeContext;
    events: SnakeEmitted[];
}

export interface SnakeInput {
    level?: string;
    seed?: number;
}

const same = (context: SnakeContext): Step => ({ context, events: [] });

const taken = (ctx: Pick<SnakeContext, 'snake' | 'stones' | 'food' | 'gem'>): Set<number> => new Set([...ctx.snake, ...ctx.stones, ctx.food, ...(ctx.gem ? [ctx.gem.cell] : [])]);

export function createContext(input: SnakeInput = {}): SnakeContext {
    const level = input.level ?? 'easy';
    let seed = Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646));
    const st = placeStones((LEVELS[level] ?? LEVELS.easy).stones, seed);
    seed = st.seed;
    const snake = startSnake();
    const food = freeSquare(new Set([...snake, ...st.stones]), seed);
    return { level, snake, dir: 'right', turns: [], food: food.cell, gem: null, stones: st.stones, score: 0, eaten: 0, seed: food.seed, waiting: true, over: false };
}

export function newGame(_ctx: SnakeContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

/**
 * Queues a turn (at most two waiting): never straight back; the same way only starts the crawl. Before the first
 * step a way back turns the snake round instead.
 */
export function turn(ctx: SnakeContext, dir: Dir): Step {
    if (ctx.over) return same(ctx);
    if (ctx.waiting && dir === OPPOSITE[ctx.dir]) return same({ ...ctx, snake: [...ctx.snake].reverse(), dir, waiting: false });
    const last = ctx.turns[ctx.turns.length - 1] ?? ctx.dir;
    if (dir === OPPOSITE[last]) return same(ctx);
    if (dir === last) return same({ ...ctx, waiting: false });
    if (ctx.turns.length >= 2) return same(ctx);
    return same({ ...ctx, turns: [...ctx.turns, dir], waiting: false });
}

/** One step: move, eat, grow, the gem's time, or the crash. */
export function tick(ctx: SnakeContext): Step {
    if (ctx.over || ctx.waiting) return same(ctx);
    const dir = ctx.turns[0] ?? ctx.dir;
    const turns = ctx.turns.slice(1);
    const { wrap } = LEVELS[ctx.level] ?? LEVELS.easy;
    const head = stepFrom(ctx.snake[0], dir, wrap);
    const eats = head === ctx.food;
    const gem = ctx.gem && head === ctx.gem.cell;
    // the tail moves away this step unless the snake grows
    const body = eats ? ctx.snake : ctx.snake.slice(0, -1);
    if (head < 0 || ctx.stones.includes(head) || body.includes(head)) {
        return { context: { ...ctx, dir, turns, over: true }, events: [{ type: 'crashed', score: ctx.score, eaten: ctx.eaten }] };
    }
    const events: SnakeEmitted[] = [];
    let next: SnakeContext = { ...ctx, dir, turns, snake: [head, ...body] };
    if (gem) {
        const points = GEM_POINTS * speedOf(ctx.eaten);
        next = { ...next, gem: null, score: next.score + points };
        events.push({ type: 'ate', gem: true, points });
    } else if (next.gem) next = { ...next, gem: next.gem.steps > 1 ? { ...next.gem, steps: next.gem.steps - 1 } : null };
    if (eats) {
        const eaten = ctx.eaten + 1;
        const points = MEAL_POINTS * speedOf(ctx.eaten);
        const food = freeSquare(taken({ ...next, food: -1 }), next.seed);
        next = { ...next, eaten, score: next.score + points, food: food.cell, seed: food.seed };
        events.push({ type: 'ate', gem: false, points });
        if (speedOf(eaten) > speedOf(ctx.eaten)) events.push({ type: 'faster', speed: speedOf(eaten) });
        if (eaten % GEM_EVERY === 0 && !next.gem) {
            const g = freeSquare(taken(next), next.seed);
            if (g.cell >= 0) {
                next = { ...next, gem: { cell: g.cell, steps: GEM_STEPS }, seed: g.seed };
                events.push({ type: 'gem' });
            }
        }
    }
    return { context: next, events };
}
