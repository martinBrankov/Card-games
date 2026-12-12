/**
 * „Летящо птиче“ as pure steps: a flap (the first one starts the flight), and `advance` – the frame: the bird falls
 * and flies, the columns come (new ones seeded), points for columns passed and coins taken, the crash.
 */
import { BIRD, COLUMN, FIELD, FLAP, GRAVITY, GROUND, LEVELS, gapAt, hits, nextRandom, type Column } from './rules';
import type { FlappyContext, FlappyEmitted } from './types';

export interface Step {
    context: FlappyContext;
    events: FlappyEmitted[];
}

export interface FlappyInput {
    level?: string;
    seed?: number;
}

const STEP_S = 1 / 240;
const same = (context: FlappyContext): Step => ({ context, events: [] });

function newColumn(ctx: FlappyContext, x: number): Column {
    const lv = LEVELS[ctx.level] ?? LEVELS.easy;
    const a = nextRandom(ctx.seed);
    const b = nextRandom(a.seed);
    const c = nextRandom(b.seed);
    ctx.seed = c.seed;
    const margin = lv.gap / 2 + 40 + lv.sway;
    return { id: ctx.nextId++, x, gapY: margin + a.value * (GROUND - 2 * margin), phase: b.value * 6, passed: false, coin: Math.floor(c.value * lv.coinEvery) === 0 };
}

export function createContext(input: FlappyInput = {}): FlappyContext {
    const ctx: FlappyContext = { level: input.level ?? 'easy', y: GROUND / 2, vy: 0, columns: [], nextId: 1, time: 0, waiting: true, score: 0, coins: 0, seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)), over: false };
    for (let k = 0; k < 3; k++) ctx.columns.push(newColumn(ctx, FIELD.width + 80 + k * COLUMN.spacing));
    return ctx;
}

export function newGame(_ctx: FlappyContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

export function flap(ctx: FlappyContext): Step {
    if (ctx.over) return same(ctx);
    return { context: { ...ctx, vy: FLAP, waiting: false }, events: [{ type: 'flap' }] };
}

export function advance(ctx: FlappyContext, dt: number): Step {
    if (ctx.over || dt <= 0) return same(ctx);
    const lv = LEVELS[ctx.level] ?? LEVELS.easy;
    const c: FlappyContext = { ...ctx, columns: ctx.columns.map((col) => ({ ...col })), time: ctx.time + dt };
    const events: FlappyEmitted[] = [];
    if (c.waiting) {
        // hovering before the first tap
        c.y = GROUND / 2 + Math.sin(c.time * 3) * 6;
        return { context: c, events };
    }
    for (let left = dt; left > 0; left -= STEP_S) {
        const h = Math.min(STEP_S, left);
        c.vy = Math.min(c.vy + GRAVITY * h, 620);
        c.y += c.vy * h;
        for (const col of c.columns) col.x -= lv.speed * h;
        if (c.y + BIRD.r >= GROUND || c.y - BIRD.r <= 0) {
            c.y = Math.max(BIRD.r, Math.min(GROUND - BIRD.r, c.y));
            events.push({ type: 'crashed', score: c.score, coins: c.coins });
            return { context: { ...c, over: true }, events };
        }
        for (const col of c.columns) {
            const middle = gapAt(col, lv.sway, c.time);
            if (hits(c.y, col, lv.gap, middle)) {
                events.push({ type: 'crashed', score: c.score, coins: c.coins });
                return { context: { ...c, over: true }, events };
            }
            if (col.coin && Math.abs(col.x + COLUMN.width / 2 - BIRD.x) < BIRD.r + 8 && Math.abs(middle - c.y) < BIRD.r + 10) {
                col.coin = false;
                c.coins += 1;
                c.score += 1;
                events.push({ type: 'coin' });
            }
            if (!col.passed && col.x + COLUMN.width < BIRD.x - BIRD.r) {
                col.passed = true;
                c.score += 1;
                events.push({ type: 'passed', score: c.score });
            }
        }
    }
    // columns gone on the left make room for new ones on the right
    c.columns = c.columns.filter((col) => col.x + COLUMN.width > -10);
    while (c.columns.length < 3) {
        const last = c.columns[c.columns.length - 1];
        c.columns.push(newColumn(c, (last?.x ?? FIELD.width) + COLUMN.spacing));
    }
    return { context: c, events };
}
