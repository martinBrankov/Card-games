import type { DeniedReason, Enemy, Point, TowerDefenseContext, TowerDefenseEmitted, TowerDefenseInput, TowerDefenseRules } from './types';

/** A pure rule returns the new state and what happened. */
export interface Step {
    context: TowerDefenseContext;
    events: TowerDefenseEmitted[];
}

const same = (context: TowerDefenseContext, events: TowerDefenseEmitted[] = []): Step => ({ context, events });

// ---------------------------------------------------------------- geometry

/** Length of the whole route. */
export function routeLength(route: readonly Point[]): number {
    let total = 0;
    for (let i = 1; i < route.length; i++) total += Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
    return total;
}

/** The point `dist` units along the route (clamped to its ends). */
export function pointAt(route: readonly Point[], dist: number): Point {
    let left = Math.max(0, dist);
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1];
        const b = route[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (left <= len) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
        left -= len;
    }
    return { ...route[route.length - 1] };
}

/** Where an enemy stands on the map. */
export function enemyPoint(rules: TowerDefenseRules, enemy: Enemy): Point {
    return pointAt(rules.route, enemy.dist);
}

// ---------------------------------------------------------------- start

export function createContext(input: TowerDefenseInput): TowerDefenseContext {
    const { rules } = input;
    return {
        rules,
        base: rules.startBase,
        supplies: rules.startSupplies,
        wave: 0,
        running: null,
        towers: [],
        enemies: [],
        nextEnemyId: 1,
        selected: null,
        pausedIn: null,
        outcome: null,
        time: 0,
    };
}

/** (Re)start: the start values and empty pads. */
export function restart(ctx: TowerDefenseContext): Step {
    return same(createContext({ rules: ctx.rules }), [{ type: 'started' }]);
}

// ---------------------------------------------------------------- building

/** The tower kind the player holds (a second tap on the same kind lets go of it). */
export function select(ctx: TowerDefenseContext, kind: string | null): Step {
    const next = kind !== null && kind !== ctx.selected && ctx.rules.towers[kind] ? kind : null;
    return same({ ...ctx, selected: next }, [{ type: 'selected', kind: next }]);
}

/** May the player build at this moment? (Not while a wave runs when `rules.buildDuringWave` is false; never after the end.) */
export function mayBuildNow(ctx: TowerDefenseContext): boolean {
    if (ctx.outcome !== null) return false;
    return ctx.running === null || ctx.rules.buildDuringWave !== false;
}

/** Why a tower of `kind` can not be built on `pad` now, or null. */
export function buildProblem(ctx: TowerDefenseContext, pad: number, kind: string | null = ctx.selected): DeniedReason | null {
    if (kind === null || !ctx.rules.towers[kind]) return 'noTower';
    if (!mayBuildNow(ctx)) return 'busy';
    if (!ctx.rules.pads[pad]) return 'noPad';
    if (ctx.towers.some((t) => t.pad === pad)) return 'occupied';
    if (ctx.supplies < ctx.rules.towers[kind].cost) return 'funds';
    return null;
}

/** Build the chosen tower on a free pad if the supplies allow; otherwise nothing changes. */
export function build(ctx: TowerDefenseContext, pad: number): Step {
    const problem = buildProblem(ctx, pad);
    if (problem) {
        const need = ctx.selected ? ctx.rules.towers[ctx.selected]?.cost : undefined;
        return same(ctx, [{ type: 'denied', reason: problem, need }]);
    }
    const kind = ctx.selected!;
    const next: TowerDefenseContext = {
        ...ctx,
        supplies: ctx.supplies - ctx.rules.towers[kind].cost,
        towers: [...ctx.towers, { pad, kind, cooldownMs: 0 }],
        selected: null,
    };
    return same(next, [{ type: 'built', pad, kind }]);
}

// ---------------------------------------------------------------- waves

export function canStartWave(ctx: TowerDefenseContext): boolean {
    return ctx.running === null && ctx.outcome === null && ctx.wave < ctx.rules.waves.length;
}

/** Start the next wave: its enemies come out one by one. */
export function startWave(ctx: TowerDefenseContext): Step {
    if (!canStartWave(ctx)) return same(ctx);
    const spec = ctx.rules.waves[ctx.wave];
    const next: TowerDefenseContext = { ...ctx, wave: ctx.wave + 1, running: { queue: [...spec.enemies], nextInMs: 0 } };
    return same(next, [{ type: 'waveStarted', wave: next.wave, count: spec.enemies.length }]);
}

// ---------------------------------------------------------------- one step of the simulation

function distanceBetween(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The enemy a tower aims at: the one furthest along the route within reach; on a tie the older one (lower id). */
export function chooseTarget(ctx: TowerDefenseContext, pad: number, radius: number): Enemy | null {
    const centre = ctx.rules.pads[pad];
    let best: Enemy | null = null;
    for (const enemy of ctx.enemies) {
        if (enemy.hp <= 0) continue;
        if (distanceBetween(centre, enemyPoint(ctx.rules, enemy)) > radius) continue;
        if (!best || enemy.dist > best.dist || (enemy.dist === best.dist && enemy.id < best.id)) best = enemy;
    }
    return best;
}

/**
 * One fixed step (`rules.stepMs`): enemies come out and walk, towers shoot, rewards and damage to the base
 * are settled, the wave ends. Deterministic: no randomness, no real time.
 */
export function tick(ctx: TowerDefenseContext): Step {
    if (ctx.outcome !== null || !ctx.running) return same(ctx);
    const { rules } = ctx;
    const dt = rules.stepMs;
    const events: TowerDefenseEmitted[] = [];
    const length = routeLength(rules.route);

    // 1. release enemies
    const running = { queue: [...ctx.running.queue], nextInMs: ctx.running.nextInMs - dt };
    const spacing = rules.waves[ctx.wave - 1].spacingMs;
    let enemies = ctx.enemies.map((e) => ({ ...e }));
    let nextEnemyId = ctx.nextEnemyId;
    while (running.queue.length && running.nextInMs <= 0) {
        const kind = running.queue.shift()!;
        enemies.push({ id: nextEnemyId++, kind, hp: rules.enemies[kind].hp, dist: 0, slowMs: 0, slowBy: 0 });
        running.nextInMs += spacing;
    }

    // 2. walk; the ones that reach the exit take a point of the base
    let base = ctx.base;
    for (const enemy of enemies) {
        const slow = enemy.slowMs > 0 ? 1 - enemy.slowBy : 1;
        enemy.dist += (rules.enemies[enemy.kind].speed * slow * dt) / 1000;
        enemy.slowMs = Math.max(0, enemy.slowMs - dt);
    }
    const arrived = enemies.filter((e) => e.dist >= length);
    for (const enemy of arrived) {
        base -= 1;
        events.push({ type: 'leaked', id: enemy.id });
    }
    enemies = enemies.filter((e) => e.dist < length);

    // 3. towers shoot (in the order they were built)
    let supplies = ctx.supplies;
    const world: TowerDefenseContext = { ...ctx, enemies };
    const towers = ctx.towers.map((t) => ({ ...t }));
    for (const tower of towers) {
        const spec = rules.towers[tower.kind];
        tower.cooldownMs = Math.max(0, tower.cooldownMs - dt);
        if (tower.cooldownMs > 0) continue;
        const target = chooseTarget(world, tower.pad, spec.radius);
        if (!target) continue;
        tower.cooldownMs = spec.intervalMs;
        const at = enemyPoint(rules, target);
        // the target, and with `splash` everyone alive close to it, takes the damage (target first)
        const hit = spec.splash
            ? [target, ...enemies.filter((e) => e !== target && e.hp > 0 && distanceBetween(at, enemyPoint(rules, e)) <= spec.splash!)]
            : [target];
        for (const enemy of hit) enemy.hp -= spec.damage;
        // slowing is renewed, never stacked: the newest hit sets the time and the amount
        if (spec.slow && target.hp > 0) {
            target.slowMs = spec.slow.durationMs;
            target.slowBy = spec.slow.amount;
        }
        events.push({ type: 'shot', pad: tower.pad, kind: tower.kind, enemy: target.id, from: rules.pads[tower.pad], to: at, killed: target.hp <= 0, ...(spec.splash ? { splash: spec.splash } : {}) });
        for (const enemy of hit) {
            if (enemy.hp > 0) continue;
            const reward = rules.enemies[enemy.kind].reward;
            supplies += reward;
            events.push({ type: 'killed', id: enemy.id, kind: enemy.kind, reward, at: enemyPoint(rules, enemy) });
        }
        enemies = enemies.filter((e) => e.hp > 0);
        world.enemies = enemies;
    }
    enemies = enemies.filter((e) => e.hp > 0);

    // 4. the end of the wave, the game
    let outcome: TowerDefenseContext['outcome'] = null;
    let nextRunning: TowerDefenseContext['running'] = running;
    if (base <= 0) {
        base = 0;
        outcome = 'lost';
        events.push({ type: 'lost' });
    } else if (!running.queue.length && !enemies.length) {
        nextRunning = null;
        const reward = rules.waveReward ?? 0;
        supplies += reward;
        events.push({ type: 'waveCleared', wave: ctx.wave, reward });
        if (ctx.wave >= rules.waves.length) {
            outcome = 'won';
            events.push({ type: 'won' });
        }
    }
    return same({ ...ctx, base, supplies, towers, enemies, nextEnemyId, running: nextRunning, outcome, time: ctx.time + dt }, events);
}

// ---------------------------------------------------------------- pause

export function pause(ctx: TowerDefenseContext, from: 'ready' | 'wave'): Step {
    return same({ ...ctx, pausedIn: from });
}

export function resume(ctx: TowerDefenseContext): Step {
    return same({ ...ctx, pausedIn: null });
}
