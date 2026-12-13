/**
 * „Риболов“ as pure steps: casting the hook to a spot, a strike (in the bite's window it hooks the fish, too early
 * it scares it), and `advance` – the frame: fish swim (and come to a waiting hook, nibble, bite), the hook sinks,
 * the fight's line and tension follow the player's holding and the fish's pulls, the session's clock runs.
 */
import { BOTTOM, FIELD, KINDS, LEVELS, REEL, RUN, SESSION, SLACK, SLACK_S, SURFACE, TENSION_DOWN, TENSION_PULL, TENSION_UP, TIP, nextRandom, pickKind } from './rules';
import type { Fish, FishingContext, FishingEmitted } from './types';

export interface Step {
    context: FishingContext;
    events: FishingEmitted[];
}

export interface FishingInput {
    level?: string;
    seed?: number;
}

/** Hook sinking speed, px/s; how near a fish notices a hook; how long a scared fish keeps away, s. */
const SINK = 160;
const NOTICE = { x: 85, y: 48 };
const SHY_S = 3;

const same = (context: FishingContext): Step => ({ context, events: [] });

/** A random in [0, 1) from the context's seed (the seed moves on). */
function rand(ctx: FishingContext): number {
    const r = nextRandom(ctx.seed);
    ctx.seed = r.seed;
    return r.value;
}

/** A new fish entering from a side (or anywhere when filling the lake at the start). */
function spawn(ctx: FishingContext, anywhere: boolean): Fish {
    const kind = pickKind(rand(ctx));
    const k = KINDS[kind];
    const dir = rand(ctx) < 0.5 ? -1 : 1;
    const baseY = SURFACE + k.depth[0] + rand(ctx) * (k.depth[1] - k.depth[0]);
    const x = k.speed === 0 || anywhere ? 30 + rand(ctx) * (FIELD.width - 60) : dir > 0 ? -k.size : FIELD.width + k.size;
    return { id: ctx.nextId++, kind, x, y: baseY, dir, baseY, phase: rand(ctx) * 6, shy: 0 };
}

export function createContext(input: FishingInput = {}): FishingContext {
    const level = input.level ?? 'easy';
    const ctx: FishingContext = {
        level, time: 0, fish: [], nextId: 1, hook: { x: TIP.x, y: TIP.y, target: 0, state: 'none' }, bite: null, fight: null, score: 0, caught: [],
        seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)), over: false,
    };
    for (let k = 0; k < (LEVELS[level] ?? LEVELS.easy).fish; k++) ctx.fish.push(spawn(ctx, true));
    return ctx;
}

export function newGame(_ctx: FishingContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

/** The hook to a spot of the water (not while a fish is on). */
export function cast(ctx: FishingContext, x: number, y: number): Step {
    if (ctx.over || ctx.fight || y < SURFACE) return same(ctx);
    const hook = { x: Math.max(10, Math.min(FIELD.width - 10, x)), y: SURFACE, target: Math.max(SURFACE + 12, Math.min(BOTTOM - 8, y)), state: 'sinking' as const };
    return { context: { ...ctx, hook, bite: null }, events: [{ type: 'cast' }] };
}

/** A strike: in the bite's window it hooks the fish; otherwise the fish near flee and the hook comes back. */
export function strike(ctx: FishingContext): Step {
    if (ctx.over || ctx.fight || ctx.hook.state === 'none') return same(ctx);
    const c = { ...ctx, fish: ctx.fish.map((f) => ({ ...f })) };
    const b = c.bite;
    if (b && b.nibble <= 0 && b.window > 0) {
        const fish = c.fish.find((f) => f.id === b.fish);
        if (fish) {
            const line = Math.hypot(c.hook.x - TIP.x, c.hook.y - TIP.y);
            return { context: { ...c, bite: null, hook: { ...c.hook, state: 'hooked' }, fight: { fish: fish.id, line, tension: 0.3, pulling: 0, rest: 0.4, slack: 0, time: 0 } }, events: [{ type: 'hooked', kind: fish.kind }] };
        }
    }
    for (const f of c.fish) if (Math.abs(f.x - c.hook.x) < NOTICE.x * 1.5 && Math.abs(f.y - c.hook.y) < NOTICE.y * 1.5) f.shy = SHY_S;
    return { context: { ...c, bite: null, hook: { ...c.hook, state: 'none' } }, events: [{ type: 'missed', early: true }] };
}

/** The frame: the clock, the fish, the hook, a bite, the fight. */
export function advance(ctx: FishingContext, dt: number, holding: boolean): Step {
    if (ctx.over || dt <= 0) return same(ctx);
    const c: FishingContext = { ...ctx, time: ctx.time + dt, fish: ctx.fish.map((f) => ({ ...f })), hook: { ...ctx.hook }, bite: ctx.bite ? { ...ctx.bite } : null, fight: ctx.fight ? { ...ctx.fight } : null, caught: [...ctx.caught] };
    const events: FishingEmitted[] = [];
    const lv = LEVELS[c.level] ?? LEVELS.easy;
    // the hook sinks to its spot
    if (c.hook.state === 'sinking') {
        c.hook.y = Math.min(c.hook.target, c.hook.y + SINK * dt);
        if (c.hook.y >= c.hook.target) c.hook.state = 'waiting';
    }
    // the fish
    const keep: Fish[] = [];
    for (const f of c.fish) {
        const k = KINDS[f.kind];
        f.shy = Math.max(0, f.shy - dt);
        if (c.fight?.fish === f.id) {
            keep.push(f);
            continue;
        }
        if (c.bite?.fish === f.id) {
            // at the hook: nibbling
            f.x = c.hook.x - f.dir * k.size * 0.45;
            f.y = c.hook.y;
            keep.push(f);
            continue;
        }
        const near = c.hook.state === 'waiting' && !c.bite && !f.shy && k.speed > 0 && Math.abs(f.x - c.hook.x) < NOTICE.x && Math.abs(f.y - c.hook.y) < NOTICE.y;
        if (near) {
            // Turn toward the bait once. Do not flip every frame when the hook is inside a body length.
            f.dir = c.hook.x >= f.x ? 1 : -1;
            const mouthX = f.x + f.dir * Math.min(k.size * 0.45, Math.abs(c.hook.x - f.x));
            const dx = c.hook.x - mouthX;
            const dy = c.hook.y - f.y;
            const d = Math.hypot(dx, dy);
            if (d < 6) {
                c.bite = { fish: f.id, nibble: 0.6 + rand(c) * 1.2, window: lv.window };
                events.push({ type: 'nibble' });
            } else {
                const step = Math.min(d, k.speed * 0.6 * dt);
                f.x += (dx / d) * step;
                f.y += (dy / d) * step;
            }
            keep.push(f);
            continue;
        }
        if (k.speed > 0) {
            f.x += f.dir * k.speed * dt;
            f.y += (f.baseY + Math.sin(f.phase + c.time * 1.3) * 6 - f.y) * Math.min(1, dt * 2);
        }
        if (f.x < -k.size * 2 || f.x > FIELD.width + k.size * 2) continue;
        keep.push(f);
    }
    c.fish = keep;
    // a bite: nibbles, then the window to strike
    if (c.bite) {
        if (c.bite.nibble > 0) {
            c.bite.nibble -= dt;
            if (c.bite.nibble <= 0) events.push({ type: 'bite' });
        } else {
            c.bite.window -= dt;
            if (c.bite.window <= 0) {
                const f = c.fish.find((x) => x.id === c.bite?.fish);
                if (f) f.shy = SHY_S;
                c.bite = null;
                events.push({ type: 'missed', early: false });
            }
        }
    }
    // the fight
    if (c.fight) {
        const fight = c.fight;
        const f = c.fish.find((x) => x.id === fight.fish);
        const k = f ? KINDS[f.kind] : KINDS[0];
        fight.time += dt;
        // the fish tires as the fight goes on
        const s = k.strength * lv.pull * Math.max(0.35, 1 - fight.time / 30);
        if (fight.pulling > 0) fight.pulling -= dt;
        else {
            fight.rest -= dt;
            if (fight.rest <= 0) {
                fight.pulling = (0.4 + rand(c) * 0.9) * (0.5 + k.strength);
                fight.rest = 0.7 + rand(c) * 1.4;
            }
        }
        const pulls = fight.pulling > 0 && k.strength > 0.12;
        if (holding) {
            fight.tension += (TENSION_UP + (pulls ? TENSION_PULL * s : 0)) * dt;
            fight.line -= REEL * (pulls ? 0.35 : 1) * dt;
        } else {
            fight.tension = Math.max(0, fight.tension - TENSION_DOWN * dt);
            if (pulls) fight.line += RUN * s * dt;
        }
        fight.line = Math.min(fight.line, 520);
        fight.slack = fight.tension < SLACK ? fight.slack + dt : 0;
        // the fish hangs at the end of the line, wriggling
        if (f) {
            const ux = c.hook.x - TIP.x;
            const uy = c.hook.y - TIP.y;
            const len = Math.hypot(ux, uy) || 1;
            const half = k.size * 0.7;
            const x = TIP.x + (ux / len) * fight.line + Math.sin(c.time * 9) * (pulls ? 6 : 2);
            f.x = Math.max(half, Math.min(FIELD.width - half, x));
            f.y = Math.min(BOTTOM - k.size * 0.22, Math.max(TIP.y + 12, TIP.y + (uy / len) * fight.line));
            f.dir = ux >= 0 ? -1 : 1;
        }
        const lose = (snapped: boolean) => {
            events.push({ type: 'lost', kind: f?.kind ?? 0, snapped });
            c.fish = c.fish.filter((x) => x.id !== fight.fish);
            c.fight = null;
            c.hook = { x: TIP.x, y: TIP.y, target: 0, state: 'none' };
        };
        if (fight.tension >= 1) lose(true);
        else if (fight.slack >= SLACK_S) lose(false);
        else if (fight.line <= 26 || (f && f.y <= SURFACE + 8 && fight.line < 80)) {
            const kind = f?.kind ?? 0;
            c.score += KINDS[kind].points;
            c.caught.push(kind);
            events.push({ type: 'caught', kind, points: KINDS[kind].points });
            c.fish = c.fish.filter((x) => x.id !== fight.fish);
            c.fight = null;
            c.hook = { x: TIP.x, y: TIP.y, target: 0, state: 'none' };
        }
    }
    // the lake stays full
    while (c.fish.length < lv.fish) c.fish.push(spawn(c, false));
    // the end of the session (a fish on the line is played out first)
    if (c.time >= SESSION && !c.fight) {
        events.push({ type: 'over', score: c.score, caught: c.caught });
        return { context: { ...c, over: true, bite: null, hook: { x: TIP.x, y: TIP.y, target: 0, state: 'none' } }, events };
    }
    return { context: c, events };
}
