/**
 * „Космически стрелец“ as pure steps: `move` (the finger leads the ship; the first touch starts wave 1) and
 * `advance` – the frame in 1/120 s steps: the ship flies to the finger and fires by itself, the wave's enemies come
 * in, weave, spin, sweep and fire, shots and pickups fly, hits are counted, a cleared wave brings the next.
 */
import { FIELD, GUN, KINDS, SECTORS, difficulty, sectorIndex, PICKUP, SAFE, SHIP, isWardenWave, nextRandom, touches, type EnemyKind, type PickupKind } from './rules';
import type { Enemy, Shot, SpaceShooterContext, SpaceShooterEmitted, Spawn } from './types';

export interface Step {
    context: SpaceShooterContext;
    events: SpaceShooterEmitted[];
}

export interface SpaceShooterInput {
    level?: string;
    seed?: number;
}

const STEP_S = 1 / 120;
/** The pause between two waves, s; the warden stops this low; shots are aimed at most this far off straight down. */
const WAVE_PAUSE = 1.6;
const WARDEN_Y = 92;
const AIM_LIMIT = 0.6;
const same = (context: SpaceShooterContext): Step => ({ context, events: [] });
// Include the 27px shield, its stroke and a small margin even before it is picked up.
const clampX = (x: number, inset = 31) => Math.max(inset, Math.min(FIELD.width - inset, x));

/** A random number in [0, 1) from the context's seed (the context is a fresh copy). */
function random(c: SpaceShooterContext): number {
    const r = nextRandom(c.seed);
    c.seed = r.seed;
    return r.value;
}

/** How much faster than the level's base this wave is, and its shots. */
function pace(c: SpaceShooterContext): { fast: number; shot: number; fire: number } {
    const lv = difficulty(c.level);
    const grown = c.wave - 1;
    return { fast: Math.min(2.2, lv.speed * (1 + lv.ramp * grown)), shot: lv.shotSpeed * Math.min(1.6, 1 + lv.ramp * grown * 0.5), fire: lv.fire * Math.min(2, 1 + 0.05 * grown) };
}

/** The enemies of a wave: a column that follows one path, mirrored pairs or a scatter, with meteors among them; every fifth wave a warden and a few probes. */
export function buildWave(c: SpaceShooterContext, wave: number): Spawn[] {
    const lv = difficulty(c.level);
    const { fast } = pace({ ...c, wave });
    const W = FIELD.width;
    if (isWardenWave(wave)) {
        const spawns: Spawn[] = [{ at: 0, kind: 'warden', x0: W / 2, amp: 120, phase: 0, vy: 50 }];
        const escort = 2 + Math.floor(wave / 5);
        for (let k = 0; k < escort; k++) spawns.push({ at: 4 + k * 3, kind: 'probe', x0: 50 + random(c) * (W - 100), amp: 40, phase: random(c) * 6, vy: 60 * fast });
        return spawns;
    }
    const sector = SECTORS[sectorIndex(c.level)];
    if (sector) {
        const every = .74 / Math.sqrt(fast);
        return Array.from({ length: lv.waveSize + wave - 1 }, (_, k): Spawn => {
            const lane = sector.lanes[(k + 2 * (wave - 1)) % sector.lanes.length];
            const rock = lane >= 'A';
            const col = lane.charCodeAt(0) - (rock ? 65 : 49);
            const x0 = 52 + (wave % 2 ? col : 4 - col) * 64;
            const pair = wave === 2 || wave === 4;
            const at = (pair ? k - k % 2 : k) * every;
            const phase = (k % 2) * Math.PI + wave * .6;
            const amp = rock ? (k % 2 ? -28 : 28) : Math.min(sector.sweep, x0 - 20, W - x0 - 20);
            return { at, kind: rock ? 'rock' : 'probe', x0, amp, phase, vy: (rock ? 58 : 70) * fast };
        });
    }
    const count = Math.min(24, lv.waveSize + wave - 1);
    const pattern = Math.floor(random(c) * 3);
    const rocks = Math.min(0.35, 0.1 + wave * 0.02);
    const every = 0.85 / Math.sqrt(fast);
    const columnX = 90 + random(c) * (W - 180);
    const spawns: Spawn[] = [];
    for (let k = 0; k < count; k++) {
        if (random(c) < rocks) {
            spawns.push({ at: k * every, kind: 'rock', x0: 40 + random(c) * (W - 80), amp: (random(c) - 0.5) * 50, phase: random(c) * 6, vy: (45 + random(c) * 20) * fast });
            continue;
        }
        if (pattern === 0) spawns.push({ at: k * every, kind: 'probe', x0: columnX, amp: 70, phase: 0, vy: 70 * fast });
        else if (pattern === 1) {
            const a = 70 + ((k >> 1) % 3) * 35;
            spawns.push({ at: (k >> 1) * every * 2, kind: 'probe', x0: k % 2 ? W - a : a, amp: 40, phase: k % 2 ? Math.PI : 0, vy: 70 * fast });
        } else spawns.push({ at: k * every, kind: 'probe', x0: 40 + random(c) * (W - 80), amp: 20 + random(c) * 40, phase: random(c) * 6, vy: 70 * fast });
    }
    return spawns.sort((a, b) => a.at - b.at);
}

export function createContext(input: SpaceShooterInput = {}): SpaceShooterContext {
    return {
        level: input.level ?? 'easy',
        ship: { x: FIELD.width / 2, target: FIELD.width / 2, lives: SHIP.lives, shield: false, twin: 0, safe: 0, cool: 0 },
        enemies: [],
        shots: [],
        pickups: [],
        queue: [],
        wave: 0,
        waveTime: 0,
        pause: 0,
        time: 0,
        waiting: true,
        score: 0,
        kills: 0,
        seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)),
        nextId: 1,
        over: false,
    };
}

export function newGame(_ctx: SpaceShooterContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

/** Starts the next wave (the context is a fresh copy). */
function startWave(c: SpaceShooterContext, events: SpaceShooterEmitted[]): void {
    c.wave += 1;
    c.queue = buildWave(c, c.wave);
    c.waveTime = 0;
    c.pause = 0;
    events.push({ type: 'wave', wave: c.wave, warden: isWardenWave(c.wave) });
}

/** The finger leads the ship to x; the first touch starts the game. */
export function move(ctx: SpaceShooterContext, x: number): Step {
    if (ctx.over) return same(ctx);
    const c: SpaceShooterContext = { ...ctx, ship: { ...ctx.ship, target: clampX(x) } };
    const events: SpaceShooterEmitted[] = [];
    if (c.waiting) {
        c.waiting = false;
        startWave(c, events);
    }
    return { context: c, events };
}

function spawn(c: SpaceShooterContext, s: Spawn): Enemy {
    const k = KINDS[s.kind];
    const hp = s.kind === 'warden' ? k.hp + 8 * (c.wave / 5 - 1) : k.hp;
    const { fire } = pace(c);
    const lv = difficulty(c.level);
    const cool = s.kind === 'warden' ? lv.wardenEvery : s.kind === 'probe' ? (0.4 + random(c) * 1.2) / fire : Infinity;
    return { id: c.nextId++, kind: s.kind, x: s.x0 + (s.kind === 'probe' ? s.amp * Math.sin(s.phase) : 0), y: -k.r, vx: s.kind === 'rock' ? s.amp : 0, vy: s.vy, x0: s.x0, amp: s.amp, phase: s.phase, age: 0, hp, maxHp: hp, cool, spin: s.kind === 'warden' ? 0 : s.phase };
}

/** An enemy shot from (x, y) towards the ship, turned by `turn`, never more than AIM_LIMIT off straight down. */
function aimed(c: SpaceShooterContext, x: number, y: number, turn = 0): Shot {
    const { shot } = pace(c);
    const angle = Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, Math.atan2(c.ship.x - x, SHIP.y - y))) + turn;
    return { id: c.nextId++, x, y, vx: Math.sin(angle) * shot, vy: Math.cos(angle) * shot, mine: false };
}

/** Moves one enemy by h seconds; returns the shots it fires. */
function fly(c: SpaceShooterContext, e: Enemy, h: number): Shot[] {
    const lv = difficulty(c.level);
    const { fire, fast } = pace(c);
    e.age += h;
    if (e.kind === 'probe') {
        const x = clampX(e.x0 + e.amp * Math.sin(e.age * 1.6 * Math.sqrt(fast) + e.phase), 20);
        e.vx = (x - e.x) / h;
        e.x = x;
        e.y += e.vy * h;
        e.cool -= h;
        if (e.cool <= 0 && e.y > 10 && e.y < 330) {
            e.cool = (0.5 + random(c)) / fire;
            return [aimed(c, e.x, e.y + 10)];
        }
        return [];
    }
    if (e.kind === 'rock') {
        e.x += e.vx * h;
        e.y += e.vy * h;
        if (e.x !== clampX(e.x, 25)) {
            e.x = clampX(e.x, 25);
            e.vx = -e.vx;
        }
        e.spin += h * (0.6 + (e.phase % 1));
        return [];
    }
    // the warden comes down, then sweeps and fires a sector-specific spread
    if (e.y < WARDEN_Y) {
        e.y = Math.min(WARDEN_Y, e.y + e.vy * h);
        e.vx = 0;
        return [];
    }
    // its spin counts the time since it arrived, so the sweep starts in the middle
    e.spin += h;
    const x = e.x0 + e.amp * Math.sin(e.spin * 0.7 * Math.sqrt(fast));
    e.vx = (x - e.x) / h;
    e.x = x;
    e.vy = 0;
    e.cool -= h;
    if (e.cool <= 0) {
        e.cool = lv.wardenEvery;
        const fan = SECTORS[sectorIndex(c.level)]?.fan ?? 3;
        return Array.from({ length: fan }, (_, i) => aimed(c, e.x, e.y + 26, (i - (fan - 1) / 2) * .32));
    }
    return [];
}

/** Probes drop twin guns, meteors drop shields and wardens always drop lives. */
function drop(c: SpaceShooterContext, e: Enemy): void {
    if (random(c) >= KINDS[e.kind].drop) return;
    const kind: PickupKind = e.kind === 'warden' ? 'life' : e.kind === 'rock' ? 'shield' : 'twin';
    c.pickups.push({ id: c.nextId++, kind, x: clampX(e.x, 22), y: e.y });
}

/** The ship is touched: a shield takes it, safety ignores it, otherwise a life goes. */
function harm(c: SpaceShooterContext, events: SpaceShooterEmitted[]): void {
    const ship = c.ship;
    if (ship.safe > 0) return;
    if (ship.shield) {
        ship.shield = false;
        ship.safe = SAFE.shield;
        events.push({ type: 'shielded' });
        return;
    }
    ship.lives -= 1;
    ship.safe = SAFE.hit;
    ship.twin = 0;
    events.push({ type: 'hit', lives: ship.lives });
    if (ship.lives <= 0) {
        c.over = true;
        events.push({ type: 'over', score: c.score, wave: c.wave });
    }
}

/** One small step of everything. */
function stepAll(c: SpaceShooterContext, h: number, events: SpaceShooterEmitted[]): void {
    const ship = c.ship;
    // the ship and its gun
    const dx = ship.target - ship.x;
    ship.x += Math.sign(dx) * Math.min(Math.abs(dx), SHIP.speed * h);
    ship.twin = Math.max(0, ship.twin - h);
    ship.safe = Math.max(0, ship.safe - h);
    ship.cool -= h;
    if (ship.cool <= 0) {
        ship.cool += GUN.every;
        const xs = ship.twin > 0 ? [ship.x - 9, ship.x + 9] : [ship.x];
        for (const x of xs) c.shots.push({ id: c.nextId++, x, y: SHIP.y - 18, vx: 0, vy: -GUN.speed, mine: true, twin: ship.twin > 0 });
    }
    // the wave
    if (c.pause > 0) {
        c.pause -= h;
        if (c.pause <= 0) {
            if (sectorIndex(c.level) >= 0 && c.wave === 5) {
                c.over = true;
                events.push({ type: 'over', score: c.score, wave: c.wave, won: true });
                return;
            }
            startWave(c, events);
        }
    } else {
        c.waveTime += h;
        while (c.queue.length && c.queue[0].at <= c.waveTime) c.enemies.push(spawn(c, c.queue.shift()!));
    }
    for (const e of c.enemies) c.shots.push(...fly(c, e, h));
    for (const s of c.shots) {
        s.x += s.vx * h;
        s.y += s.vy * h;
    }
    for (const p of c.pickups) p.y += PICKUP.speed * h;
    // my shots against the enemies
    const gone = new Set<number>();
    for (const s of c.shots) {
        if (!s.mine) continue;
        const e = c.enemies.find((en) => en.hp > 0 && touches(s.x, s.y, GUN.r, en.x, en.y, KINDS[en.kind].r));
        if (!e) continue;
        gone.add(s.id);
        e.hp -= 1;
        if (e.hp > 0) {
            events.push({ type: 'struck', kind: e.kind, x: e.x, y: e.y });
            continue;
        }
        const points = KINDS[e.kind].points;
        c.score += points;
        c.kills += 1;
        events.push({ type: 'killed', kind: e.kind, x: e.x, y: e.y, points });
        drop(c, e);
    }
    // their shots and bodies against the ship
    for (const s of c.shots) {
        if (s.mine || gone.has(s.id) || c.over) continue;
        if (!touches(s.x, s.y, 4, ship.x, SHIP.y, SHIP.r * 0.6)) continue;
        gone.add(s.id);
        harm(c, events);
    }
    for (const e of c.enemies) {
        if (e.hp <= 0 || c.over || !touches(e.x, e.y, KINDS[e.kind].r * 0.85, ship.x, SHIP.y, SHIP.r * 0.75)) continue;
        if (ship.safe > 0) continue;
        harm(c, events);
        if (e.kind !== 'warden') {
            e.hp = 0;
            events.push({ type: 'killed', kind: e.kind, x: e.x, y: e.y, points: 0 });
        }
    }
    for (const p of c.pickups) {
        if (c.over || !touches(p.x, p.y, PICKUP.r, ship.x, SHIP.y, SHIP.r + 4)) continue;
        gone.add(p.id);
        if (p.kind === 'twin') ship.twin = GUN.twinFor;
        else if (p.kind === 'shield') ship.shield = true;
        else ship.lives = Math.min(5, ship.lives + 1);
        events.push({ type: 'picked', kind: p.kind });
    }
    const inside = (x: number, y: number, r: number) => y < FIELD.height + r + 10 && y > -r - 60 && x > -r - 20 && x < FIELD.width + r + 20;
    c.shots = c.shots.filter((s) => !gone.has(s.id) && inside(s.x, s.y, 4));
    c.pickups = c.pickups.filter((p) => !gone.has(p.id) && inside(p.x, p.y, PICKUP.r));
    c.enemies = c.enemies.filter((e) => e.hp > 0 && inside(e.x, e.y, KINDS[e.kind].r));
    if (!c.over && c.pause <= 0 && c.queue.length === 0 && c.enemies.length === 0) {
        // Let the last reward reach the ship before finishing a sector.
        if (c.wave !== 5 || sectorIndex(c.level) < 0 || !c.pickups.length) c.pause = WAVE_PAUSE;
    }
}

export function advance(ctx: SpaceShooterContext, dt: number): Step {
    if (ctx.over || dt <= 0) return same(ctx);
    const c: SpaceShooterContext = {
        ...ctx,
        ship: { ...ctx.ship },
        enemies: ctx.enemies.map((e) => ({ ...e })),
        shots: ctx.shots.map((s) => ({ ...s })),
        pickups: ctx.pickups.map((p) => ({ ...p })),
        queue: ctx.queue.slice(),
        time: ctx.time + dt,
    };
    const events: SpaceShooterEmitted[] = [];
    if (c.waiting) return { context: c, events };
    for (let left = dt; left > 1e-9 && !c.over; left -= STEP_S) stepAll(c, Math.min(STEP_S, left), events);
    return { context: c, events };
}

/** For tests and the bot: an enemy of a kind placed at (x, y). */
export function placeEnemy(ctx: SpaceShooterContext, kind: EnemyKind, x: number, y: number, vy = 0): SpaceShooterContext {
    const c = { ...ctx, enemies: ctx.enemies.slice() };
    const k = KINDS[kind];
    c.enemies.push({ id: c.nextId, kind, x, y, vx: 0, vy, x0: x, amp: 0, phase: 0, age: 0, hp: k.hp, maxHp: k.hp, cool: Infinity, spin: 0 });
    c.nextId += 1;
    return c;
}
