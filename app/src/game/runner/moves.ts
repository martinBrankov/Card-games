/**
 * „Безкрайно бягане“ as pure steps: `jump` (the first tap starts the run; one more jump in the air), `duck` (on the
 * ground it ducks for a while; in the air it dives and ducks on landing) and `advance` – the frame in 1/240 s steps:
 * the run speeds up, obstacles and coins come in from the right (seeded), the fox falls and lands, hits and
 * pickups are counted.
 */
import { STAGE_LENGTH, CATCH_SECONDS, DIVE, DUCK_S, FIELD, FOX, GRAVITY, GROUND, JUMP, AIR_JUMP, LEVELS, METRE, OBSTACLES, POINTS, SAFE_S, foxBox, nextRandom, obstacleBox, overlaps, type ObstacleKind } from './rules';
import type { Item, RunnerContext, RunnerEmitted } from './types';

export interface Step {
    context: RunnerContext;
    events: RunnerEmitted[];
}

export interface RunnerInput {
    level?: string;
    seed?: number;
}

const STEP_S = 1 / 240;
const ITEM_R = 9;
/** Within a normal jump; the second jump is optional. */
export const HEART_Y = GROUND - 140;
const same = (context: RunnerContext): Step => ({ context, events: [] });

/** A random number in [0, 1) from the context's seed (the context is a fresh copy). */
function random(c: RunnerContext): number {
    const r = nextRandom(c.seed);
    c.seed = r.seed;
    return r.value;
}

export const metres = (c: RunnerContext): number => Math.floor(c.distance / METRE);
export const score = (c: RunnerContext): number => metres(c) + c.coins * POINTS.coin;

export function createContext(input: RunnerInput = {}): RunnerContext {
    const level = input.level ?? 'easy';
    const lv = LEVELS[level] ?? LEVELS.easy;
    return {
        level,
        y: GROUND,
        vy: 0,
        grounded: true,
        airJump: false,
        duck: 0,
        slideSince: 0,
        duckOnLanding: false,
        speed: lv.start,
        distance: 0,
        stage: 1,
        catchLeft: 0,
        obstacles: [],
        items: [],
        nextIn: FIELD.width * 0.5,
        count: 0,
        hearts: lv.hearts,
        safe: 0,
        coins: 0,
        time: 0,
        waiting: true,
        seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)),
        nextId: 1,
        over: false,
    };
}

export function newGame(_ctx: RunnerContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

const remaining = (c: RunnerContext) => c.stage * STAGE_LENGTH - c.distance;
// Leave time to land even after a double jump before the automatic pounce.
const finishing = (c: RunnerContext) => remaining(c) <= 16 * METRE;

export const stageComplete = (c: RunnerContext) => remaining(c) === 0 && !c.catchLeft && !c.over;

export function nextStage(ctx: RunnerContext): Step {
    if (!stageComplete(ctx)) return same(ctx);
    const c = { ...ctx, stage: ctx.stage + 1 };
    c.speed = speedLimit(c);
    c.nextIn = c.speed * 0.65;
    return { context: c, events: [] };
}

// Each stage is faster, approaching a playable limit. Keep obstacle gaps in seconds.
function speedLimit(c: RunnerContext): number {
    const top = (LEVELS[c.level] ?? LEVELS.easy).top;
    return top + 90 * (1 - 3 / (c.stage + 2));
}

export function jump(ctx: RunnerContext): Step {
    if (ctx.over || finishing(ctx)) return same(ctx);
    const c: RunnerContext = { ...ctx, waiting: false };
    if (c.grounded) return { context: { ...c, vy: JUMP, grounded: false, airJump: false, duck: 0, duckOnLanding: false }, events: [{ type: 'jumped', air: false }] };
    if (c.airJump) return { context: c, events: [] };
    // A quick second press adds lift even while the first jump is still rising.
    const vy = -Math.hypot(Math.min(0, c.vy), AIR_JUMP);
    return { context: { ...c, vy, airJump: true, duckOnLanding: false }, events: [{ type: 'jumped', air: true }] };
}

export function duck(ctx: RunnerContext): Step {
    if (ctx.over || finishing(ctx)) return same(ctx);
    const c: RunnerContext = { ...ctx, waiting: false };
    if (c.grounded) return { context: { ...c, slideSince: c.duck ? c.slideSince : c.time, duck: DUCK_S }, events: [{ type: 'ducked' }] };
    return { context: { ...c, vy: Math.max(c.vy, DIVE), duckOnLanding: true }, events: [{ type: 'ducked' }] };
}

/** The next obstacle at the right edge, maybe with coins over it, under it or after it, now and then a heart. */
function spawn(c: RunnerContext): void {
    const lv = LEVELS[c.level] ?? LEVELS.easy;
    c.count += 1;
    const ground: ObstacleKind[] = ['stump', 'logs', 'rock'];
    const kind: ObstacleKind = lv.branchEvery && c.count > 2 && random(c) < 1 / lv.branchEvery ? 'branch' : ground[Math.floor(random(c) * ground.length)];
    const x = FIELD.width + 20;
    const o = OBSTACLES[kind];
    c.obstacles.push({ id: c.nextId++, kind, x, passed: false });
    const items: Item[] = [];
    const r = random(c);
    if (kind === 'branch' && r < 0.7) {
        // a low row: picked up while ducking
        for (let k = 0; k < 3; k++) items.push({ id: 0, kind: 'coin', x: x + 10 + k * 26, y: GROUND - 14 });
    } else if (kind !== 'branch' && r < 0.6) {
        // an arc over it, along a jump
        const n = 3 + Math.floor(random(c) * 3);
        for (let k = 0; k < n; k++) {
            const u = n > 1 ? (k / (n - 1)) * 2 - 1 : 0;
            items.push({ id: 0, kind: 'coin', x: x + o.w / 2 + u * 52, y: GROUND - o.h - 34 - 50 * (1 - u * u) });
        }
    }
    let gap = c.speed * (lv.gap + random(c) * 0.9) + o.w;
    if (random(c) < 0.45) {
        // coins on the path between this and the next
        const n = 2 + Math.floor(random(c) * 3);
        for (let k = 0; k < n; k++) items.push({ id: 0, kind: 'coin', x: x + o.w + gap * 0.35 + k * 24, y: GROUND - 14 });
    } else if (random(c) < 0.12) {
        // Leave a clear approach and room to finish even a late air jump.
        // Include acceleration until the heart reaches the fox, not just the current speed.
        const speed = Math.min(speedLimit(c), c.speed + lv.accel * 5);
        const offset = o.w + FOX.w + speed * 0.9;
        items.push({ id: 0, kind: 'heart', x: x + offset, y: HEART_Y });
        gap = offset + FOX.w + ITEM_R + speed * 1.4;
    }
    for (const item of items) c.items.push({ ...item, id: c.nextId++ });
    c.nextIn = gap;
}

/** One small step of everything; false once the run is over. */
function stepAll(c: RunnerContext, h: number, events: RunnerEmitted[]): void {
    const lv = LEVELS[c.level] ?? LEVELS.easy;
    if (c.catchLeft > 0) {
        c.catchLeft = Math.max(0, c.catchLeft - h);
        if (c.catchLeft < 1e-9) c.catchLeft = 0;
        return;
    }
    c.speed = Math.min(speedLimit(c), c.speed + lv.accel * h);
    const move = Math.min(remaining(c), c.speed * h);
    c.distance += move;
    for (const o of c.obstacles) o.x -= move;
    for (const item of c.items) item.x -= move;
    c.nextIn -= move;
    // Keep the finish clear, including the longest heart approach and landing.
    if (c.nextIn <= 0 && remaining(c) > 36 * METRE) spawn(c);
    if (remaining(c) === 0) c.catchLeft = CATCH_SECONDS;
    if (!c.grounded) {
        c.vy += GRAVITY * h;
        c.y += c.vy * h;
        if (c.y >= GROUND) {
            c.y = GROUND;
            c.vy = 0;
            c.grounded = true;
            c.airJump = false;
            if (c.duckOnLanding) {
                c.duck = DUCK_S;
                c.slideSince = c.time;
            }
            c.duckOnLanding = false;
        }
    }
    if (c.grounded) c.duck = Math.max(0, c.duck - h);
    c.safe = Math.max(0, c.safe - h);
    const body = foxBox(c.y, c.grounded && c.duck > 0);
    for (const o of c.obstacles) {
        if (c.safe > 0 || !overlaps(body, obstacleBox(o.kind, o.x))) continue;
        c.hearts -= 1;
        events.push({ type: 'hit', hearts: c.hearts, kind: o.kind });
        if (c.hearts <= 0) {
            c.over = true;
            events.push({ type: 'over', score: score(c), metres: metres(c) });
            return;
        }
        c.safe = SAFE_S;
    }
    const reach = foxBox(c.y, false);
    c.items = c.items.filter((item) => {
        if (!overlaps(reach, { x: item.x - ITEM_R, y: item.y - ITEM_R, w: ITEM_R * 2, h: ITEM_R * 2 })) return item.x > -60;
        if (item.kind === 'coin') c.coins += 1;
        else c.hearts += 1;
        events.push({ type: 'picked', kind: item.kind, x: item.x, y: item.y });
        return false;
    });
    for (const o of c.obstacles) if (!o.passed && o.x + OBSTACLES[o.kind].w < FOX.x) o.passed = true;
    c.obstacles = c.obstacles.filter((o) => o.x + OBSTACLES[o.kind].w > -60);
}

export function advance(ctx: RunnerContext, dt: number): Step {
    if (ctx.over || stageComplete(ctx) || dt <= 0) return same(ctx);
    const c: RunnerContext = { ...ctx, obstacles: ctx.obstacles.map((o) => ({ ...o })), items: ctx.items.map((i) => ({ ...i })), time: ctx.time + dt };
    const events: RunnerEmitted[] = [];
    if (c.waiting) return { context: c, events };
    for (let left = dt; left > 1e-9 && !c.over && !stageComplete(c); left -= STEP_S) stepAll(c, Math.min(STEP_S, left), events);
    return { context: c, events };
}
