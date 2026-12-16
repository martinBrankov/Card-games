import type { DeniedReason, Enemy, EnemySpec, Job, Point, Tower, TowerDefenseContext, TowerDefenseEmitted, TowerDefenseInput, TowerDefenseRules, TowerLevel, Unit } from './types';

/** A pure rule returns the new state and what happened. */
export interface Step {
    context: TowerDefenseContext;
    events: TowerDefenseEmitted[];
}

const same = (context: TowerDefenseContext, events: TowerDefenseEmitted[] = []): Step => ({ context, events });

// ---------------------------------------------------------------- geometry

function distance(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Length of the whole route. */
export function routeLength(route: readonly Point[]): number {
    let total = 0;
    for (let i = 1; i < route.length; i++) total += distance(route[i], route[i - 1]);
    return total;
}

/** The point `dist` units along the route (clamped to its ends). */
export function pointAt(route: readonly Point[], dist: number): Point {
    let left = Math.max(0, dist);
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1];
        const b = route[i];
        const len = distance(a, b);
        if (left <= len) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
        left -= len;
    }
    return { ...route[route.length - 1] };
}

/** Where an enemy stands on the map: on the route, or off it (a breaker going for a tower). */
export function enemyPoint(rules: TowerDefenseRules, enemy: Enemy): Point {
    if (enemy.away) return { ...enemy.away.at };
    const at = pointAt(rules.route, enemy.dist);
    // Keep simultaneously released columns and the siege line readable.
    const lane = enemy.besieging ? ((enemy.id % 5) - 2) * 13 : enemy.lane;
    if (!lane) return at;
    const ahead = pointAt(rules.route, enemy.dist + 12);
    const len = distance(ahead, at) || 1;
    return { x: at.x - lane * (ahead.y - at.y) / len, y: at.y + lane * (ahead.x - at.x) / len };
}

/** Walk from `from` towards `to` by at most `step`, stopping `stopAt` short of it; `arrived` once there. */
function approach(from: Point, to: Point, step: number, stopAt: number): { at: Point; arrived: boolean } {
    const d = distance(from, to);
    const left = d - stopAt;
    if (left <= step) {
        if (left <= 0) return { at: { ...from }, arrived: true };
        const k = stopAt / d;
        return { at: { x: to.x + (from.x - to.x) * k, y: to.y + (from.y - to.y) * k }, arrived: true };
    }
    return { at: { x: from.x + ((to.x - from.x) * step) / d, y: from.y + ((to.y - from.y) * step) / d }, arrived: false };
}

/** Camp spur, road in reverse, short approach to the tower. Non-road maps retain direct travel. */
export function crewRoute(rules: TowerDefenseRules, pad: number): Point[] {
    const crew = rules.crew!;
    const road = crew.road;
    const turns = road ? rules.route.slice(road.exits[pad], road.join + 1).reverse() : [];
    return [crew.camp, ...turns, rules.pads[pad]];
}

// ---------------------------------------------------------------- towers

/** What a kind of tower is at `level` (1 = as built), or null past its last level. */
export function levelOf(rules: TowerDefenseRules, kind: string, level: number): TowerLevel | null {
    const spec = rules.towers[kind];
    if (!spec) return null;
    return level <= 1 ? spec : spec.upgrades?.[level - 2] ?? null;
}

/** The highest level a kind of tower can reach. */
export function maxLevel(rules: TowerDefenseRules, kind: string): number {
    return 1 + (rules.towers[kind]?.upgrades?.length ?? 0);
}

/** What a standing tower does now (its kind at its level). */
export function towerStats(rules: TowerDefenseRules, tower: Tower): TowerLevel {
    return levelOf(rules, tower.kind, tower.level) ?? rules.towers[tower.kind];
}

/** Hit points of a full garrison of the tower (0 = it has none). */
export function maxGuard(rules: TowerDefenseRules, tower: Pick<Tower, 'kind' | 'level'>): number {
    const troops = levelOf(rules, tower.kind, tower.level)?.troops ?? 0;
    return rules.crew ? troops * rules.crew.soldierHp : 0;
}

/** Soldiers left in the tower (a wounded one still counts). */
export function soldiersIn(rules: TowerDefenseRules, tower: Tower): number {
    return rules.crew && tower.guard > 0 ? Math.ceil(tower.guard / rules.crew.soldierHp - 1e-9) : 0;
}

export function towerAt(ctx: Pick<TowerDefenseContext, 'towers'>, pad: number): Tower | undefined {
    return ctx.towers.find((t) => t.pad === pad);
}

/** What the player gets back for pulling the tower down. */
export function refundOf(rules: TowerDefenseRules, tower: Tower): number {
    return Math.floor(tower.paid * rules.refund);
}

// ---------------------------------------------------------------- start

export function createContext(input: TowerDefenseInput): TowerDefenseContext {
    const { rules } = input;
    return {
        rules,
        base: rules.startBase,
        gateCooldown: 0,
        builders: rules.crew?.builders ?? Infinity,
        squads: rules.crew?.squads ?? Infinity,
        supplies: rules.startSupplies,
        wave: 0,
        running: null,
        nextWaveInMs: null,
        towers: [],
        enemies: [],
        nextEnemyId: 1,
        units: [],
        nextUnitId: 1,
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

// ---------------------------------------------------------------- building and pulling down

/** The tower kind the player holds (a second tap on the same kind lets go of it). */
export function select(ctx: TowerDefenseContext, kind: string | null): Step {
    const next = kind !== null && kind !== ctx.selected && ctx.rules.towers[kind] ? kind : null;
    return same({ ...ctx, selected: next }, [{ type: 'selected', kind: next }]);
}

/** Why a tower of `kind` can not be built on `pad` now, or null. */
export function buildProblem(ctx: TowerDefenseContext, pad: number, kind: string | null = ctx.selected): 'noTower' | 'noPad' | 'occupied' | 'funds' | null {
    if (kind === null || !ctx.rules.towers[kind]) return 'noTower';
    if (!ctx.rules.pads[pad]) return 'noPad';
    if (towerAt(ctx, pad)) return 'occupied';
    if (ctx.supplies < ctx.rules.towers[kind].cost) return 'funds';
    return null;
}

/** Build the chosen tower on a free pad if the supplies allow (full garrison, whole building); otherwise nothing changes. */
export function build(ctx: TowerDefenseContext, pad: number): Step {
    const problem = buildProblem(ctx, pad);
    if (problem) {
        const need = ctx.selected ? ctx.rules.towers[ctx.selected]?.cost : undefined;
        return same(ctx, [{ type: 'denied', reason: problem, need }]);
    }
    const kind = ctx.selected!;
    const spec = ctx.rules.towers[kind];
    const tower: Tower = { pad, kind, level: 1, cooldownMs: 0, hp: spec.hp ?? 0, guard: maxGuard(ctx.rules, { kind, level: 1 }), owner: 'player', paid: spec.cost };
    const next: TowerDefenseContext = { ...ctx, supplies: ctx.supplies - spec.cost, towers: [...ctx.towers, tower], selected: null };
    return same(next, [{ type: 'built', pad, kind }]);
}

/** Pull down the player's own tower: a part of what it cost comes back, the pad is free, its people go home. */
export function sell(ctx: TowerDefenseContext, pad: number): Step {
    const tower = towerAt(ctx, pad);
    if (!tower) return same(ctx, [{ type: 'denied', reason: 'empty' }]);
    if (tower.owner !== 'player') return same(ctx, [{ type: 'denied', reason: 'enemyTower' }]);
    const refund = refundOf(ctx.rules, tower);
    const events: TowerDefenseEmitted[] = [{ type: 'sold', pad, kind: tower.kind, refund }];
    for (const unit of ctx.units) if (unit.pad === pad) events.push({ type: 'recalled', unit: unit.id, job: unit.job, pad });
    const next: TowerDefenseContext = { ...ctx, supplies: ctx.supplies + refund, towers: ctx.towers.filter((t) => t !== tower), units: ctx.units.filter((u) => u.pad !== pad) };
    return same(next, events);
}

// ---------------------------------------------------------------- orders: reinforcements, repair, upgrade

/** What an order costs now (the upgrade to the next level, a squad, a repair); null when it makes no sense. */
export function orderCost(ctx: TowerDefenseContext, pad: number, job: Job): number | null {
    const crew = ctx.rules.crew;
    const tower = towerAt(ctx, pad);
    if (!crew || !tower) return null;
    if (job === 'reinforce') return crew.squad.cost;
    if (job === 'repair') return crew.repair.cost;
    return levelOf(ctx.rules, tower.kind, tower.level + 1)?.cost ?? null;
}

export function freeBuilders(ctx: TowerDefenseContext) {
    return ctx.builders - ctx.units.filter((u) => u.kind === 'builder').length;
}

/** Why `job` can not be ordered for the tower on `pad` now, or null. One builder and one squad per own tower at a time. */
export function orderProblem(ctx: TowerDefenseContext, pad: number, job: Job): DeniedReason | null {
    const { rules } = ctx;
    if (!rules.crew) return 'noCrew';
    if (!rules.pads[pad]) return 'noPad';
    const tower = towerAt(ctx, pad);
    if (!tower) return 'empty';
    const stats = towerStats(rules, tower);
    if (job === 'reinforce') {
        if (ctx.squads <= 0) return 'noSquad';
        if (!stats.troops) return 'full';
        // to take a tower back several squads may go at once (it shoots at them); to one's own, one at a time
        if (tower.owner === 'player' && ctx.units.some((u) => u.kind === 'squad' && u.pad === pad)) return 'busy';
        if (tower.owner === 'player' && tower.guard >= maxGuard(rules, tower) && !(ctx.running && rules.crew.combat)) return 'full';
    } else {
        if (tower.owner !== 'player') return 'enemyTower';
        if (!freeBuilders(ctx)) return 'noBuilder';
        if (ctx.units.some((u) => u.kind === 'builder' && u.pad === pad)) return 'busy';
        if (job === 'repair' && (!stats.hp || tower.hp >= stats.hp)) return 'full';
        if (job === 'upgrade' && tower.level >= maxLevel(rules, tower.kind)) return 'maxLevel';
    }
    if (ctx.supplies < (orderCost(ctx, pad, job) ?? Infinity)) return 'funds';
    return null;
}

/** Send people from the camp: a squad (reinforcements) or a builder (repair, upgrade); paid at once. */
export function order(ctx: TowerDefenseContext, pad: number, job: Job): Step {
    const problem = orderProblem(ctx, pad, job);
    const cost = orderCost(ctx, pad, job);
    if (problem || cost === null) return same(ctx, [{ type: 'denied', reason: problem ?? 'empty', need: cost ?? undefined }]);
    const crew = ctx.rules.crew!;
    const squad = job === 'reinforce';
    const unit: Unit = {
        id: ctx.nextUnitId,
        kind: squad ? 'squad' : 'builder',
        job,
        pad,
        at: { ...crew.camp },
        hp: squad ? crew.squad.soldiers * crew.soldierHp : crew.builderHp,
        working: false,
        workedMs: 0,
        travelled: 0,
        cooldownMs: 0,
    };
    const next: TowerDefenseContext = { ...ctx, squads: ctx.squads - Number(squad), supplies: ctx.supplies - cost, units: [...ctx.units, unit], nextUnitId: ctx.nextUnitId + 1 };
    return same(next, [{ type: 'ordered', pad, job, unit: unit.id, cost }]);
}

// ---------------------------------------------------------------- waves

export function canStartWave(ctx: TowerDefenseContext): boolean {
    return ctx.pausedIn === null && ctx.outcome === null && ctx.wave < ctx.rules.waves.length;
}

/** Start the next wave: its enemies come out one by one (`auto` = the countdown ran out, the player did not start it). */
export function startWave(ctx: TowerDefenseContext, auto = false): Step {
    if (!canStartWave(ctx)) return same(ctx);
    const spec = ctx.rules.waves[ctx.wave];
    const queue = { queue: [...spec.enemies], nextInMs: 0, spacingMs: spec.spacingMs };
    const concurrent = ctx.running?.concurrent ?? [];
    const lane = (concurrent.length % 2 ? -1 : 1) * (10 + 5 * Math.floor(concurrent.length / 2));
    const running = ctx.running ? { ...ctx.running, concurrent: [...concurrent, { ...queue, lane }] } : queue;
    const units = [...ctx.units];
    const { heroes, crew } = ctx.rules;
    if (!ctx.wave && heroes && crew) {
        units.push({ id: 0, kind: 'legatus', job: 'reinforce', pad: -1, hp: heroes.hp, at: { ...crew.camp },
            working: false, workedMs: 0, travelled: -distance(crew.camp, ctx.rules.route[crew.road?.join ?? heroes.post]), cooldownMs: 0 });
    }
    const next: TowerDefenseContext = { ...ctx, units, wave: ctx.wave + 1, running, nextWaveInMs: null };
    return same(next, [{ type: 'waveStarted', wave: next.wave, count: spec.enemies.length, auto }]);
}

/** The countdown between waves ran out: the next wave starts by itself. */
export function breakOver(ctx: TowerDefenseContext): boolean {
    return ctx.nextWaveInMs !== null && ctx.nextWaveInMs <= 0 && canStartWave(ctx);
}

// ---------------------------------------------------------------- one step of the simulation

/**
 * The enemy a tower aims at: one that is breaking this very tower first, then the one furthest along the route
 * within reach; on a tie the older one (lower id).
 */
export function chooseTarget(ctx: Pick<TowerDefenseContext, 'rules' | 'enemies'>, pad: number, radius: number): Enemy | null {
    const centre = ctx.rules.pads[pad];
    let best: Enemy | null = null;
    const attacking = (e: Enemy) => (e.away?.pad === pad && e.away.phase !== 'back' ? 1 : 0);
    for (const enemy of ctx.enemies) {
        if (enemy.hp <= 0) continue;
        if (!inRange(ctx.rules, centre, enemyPoint(ctx.rules, enemy), radius)) continue;
        if (!best) best = enemy;
        else if (attacking(enemy) !== attacking(best)) best = attacking(enemy) > attacking(best) ? enemy : best;
        else if (enemy.dist > best.dist || (enemy.dist === best.dist && enemy.id < best.id)) best = enemy;
    }
    return best;
}

/** Test the same ground ellipse as the selection overlay. */
export function inRange(rules: TowerDefenseRules, centre: Point, at: Point, radius: number) {
    if (rules.reachPlane) {
        centre = rules.reachPlane(centre);
        at = rules.reachPlane(at);
    }
    return Math.hypot(at.x - centre.x, (at.y - centre.y) / (rules.reachDepth ?? 1)) <= radius * (rules.reachWidth ?? 1);
}

/** The working copy one step changes (copied from the context first, so the rules stay pure). */
interface World {
    rules: TowerDefenseRules;
    dt: number;
    inWave: boolean;
    events: TowerDefenseEmitted[];
    base: number;
    gateCooldown: number;
    supplies: number;
    towers: Tower[];
    enemies: Enemy[];
    units: Unit[];
    nextEnemyId: number;
}

/**
 * One fixed step (`rules.stepMs`): enemies come out and walk (breakers go for towers), the player's people walk and
 * work, towers shoot (the taken ones at the player's people), enemies throw at people and garrisons and hit
 * buildings, then rewards, damage to the base, taken and fallen towers and the end of the wave are settled. Between
 * waves only the player's people move and the countdown to the next wave runs (with neither, nothing happens).
 * Deterministic: no randomness, no real time.
 */
export function tick(ctx: TowerDefenseContext): Step {
    if (ctx.outcome !== null || (!ctx.running && !ctx.units.length && ctx.nextWaveInMs === null)) return same(ctx);
    const w: World = {
        rules: ctx.rules,
        dt: ctx.rules.stepMs,
        inWave: ctx.running !== null,
        events: [],
        base: ctx.base,
        gateCooldown: ctx.gateCooldown,
        supplies: ctx.supplies,
        towers: ctx.towers.map((t) => ({ ...t })),
        enemies: ctx.enemies.map((e) => ({ ...e, away: e.away ? { ...e.away, at: { ...e.away.at } } : null })),
        units: ctx.units.map((u) => ({ ...u, at: { ...u.at } })),
        nextEnemyId: ctx.nextEnemyId,
    };
    const running = ctx.running ? release(w, ctx.running, ctx.rules.waves[ctx.wave - 1].spacingMs) : null;
    walkEnemies(w);
    moveCrew(w);
    towersShoot(w);
    gateFire(w);
    heroCombat(w);
    squadCombat(w);
    takenTowersShoot(w);
    enemiesStrike(w);

    let outcome: TowerDefenseContext['outcome'] = null;
    let nextRunning = running;
    let nextWaveInMs = ctx.nextWaveInMs === null ? null : Math.max(0, ctx.nextWaveInMs - w.dt);
    if (running && w.base <= 0) {
        w.base = 0;
        outcome = 'lost';
        w.events.push({ type: 'lost' });
    } else if (running && !running.queue.length && !running.concurrent.length && !w.enemies.length) {
        nextRunning = null;
        w.events.push({ type: 'waveCleared', wave: ctx.wave });
        if (ctx.wave >= ctx.rules.waves.length) {
            outcome = 'won';
            w.events.push({ type: 'won', base: w.base });
        } else if (ctx.rules.waveBreakMs !== undefined) {
            nextWaveInMs = ctx.rules.waveBreakMs;
        }
    }
    const next: TowerDefenseContext = {
        ...ctx,
        base: w.base,
        gateCooldown: w.gateCooldown,
        builders: ctx.builders - w.events.filter((e) => e.type === 'unitLost' && e.kind === 'builder').length,
        supplies: w.supplies,
        towers: w.towers,
        enemies: w.enemies,
        units: w.units,
        nextEnemyId: w.nextEnemyId,
        running: nextRunning,
        nextWaveInMs,
        outcome,
        time: ctx.time + w.dt,
    };
    return same(next, w.events);
}

/** 1. Enemies of the wave come out at the gate, one every `spacing` ms. */
function release(w: World, state: NonNullable<TowerDefenseContext['running']>, spacing: number) {
    const releaseOne = (wave: { queue: string[]; nextInMs: number; spacingMs?: number; lane?: number }) => {
        const queue = [...wave.queue];
        let nextInMs = wave.nextInMs - w.dt;
        while (queue.length && nextInMs <= 0) {
            const kind = queue.shift()!;
            w.enemies.push({ id: w.nextEnemyId++, kind, hp: w.rules.enemies[kind].hp, dist: 0, lane: wave.lane, slowMs: 0, slowBy: 0, cooldownMs: 0, away: null });
            nextInMs += wave.spacingMs ?? spacing;
        }
        return { queue, nextInMs };
    };
    const first = releaseOne(state);
    const concurrent = (state.concurrent ?? []).map((q) => ({ ...q, ...releaseOne(q) })).filter((q) => q.queue.length);
    return { ...first, spacingMs: state.spacingMs, concurrent };
}

/** 2. Enemies walk the road; breakers leave it for a tower in reach and come back; the ones at the exit take points of the base (`harm`, 1). */
function walkEnemies(w: World): void {
    const length = routeLength(w.rules.route);
    for (const enemy of w.enemies) {
        const spec = w.rules.enemies[enemy.kind];
        const slow = enemy.slowMs > 0 ? 1 - enemy.slowBy : 1;
        const step = (spec.speed * slow * w.dt) / 1000;
        enemy.slowMs = Math.max(0, enemy.slowMs - w.dt);
        if (enemy.besieging) continue;
        if (enemy.away) {
            walkAway(w, enemy, spec, step);
            continue;
        }
        const hero = w.rules.heroes;
        const rival = hero && enemy.kind === hero.rival;
        const here = enemyPoint(w.rules, enemy);
        if (rival && (w.units.some((u) => distance(u.at, here) <= hero.range) ||
            w.towers.some((t) => t.owner === 'player' && distance(w.rules.pads[t.pad], here) <= hero.range))) continue;
        const fight = w.rules.crew?.combat;
        if (fight && (spec.attack || spec.breaker) && w.units.some((u) => u.kind !== 'builder')) {
            if (w.units.some((u) => u.kind !== 'builder' && distance(u.at, here) <= fight.contact)) continue;
            // Keep space behind the front rank so the column does not collapse into one figure at contact.
            const gap = fight.contact * 0.94;
            const ahead = w.enemies.some((other) => !other.besieging && !other.away && other.lane === enemy.lane && other.dist > enemy.dist && other.dist - enemy.dist < gap + step);
            if (ahead) continue;
        }
        enemy.dist += rival && enemy.dist < 180 ? step * 0.55 : step;
        if (w.rules.gate && enemy.dist >= length - w.rules.gate.contact) {
            enemy.dist = length - w.rules.gate.contact;
            enemy.besieging = true;
            continue;
        }
        if (spec.breaker && enemy.dist < length) seekTower(w, enemy, spec.breaker.seek);
    }
    if (w.rules.gate) return;
    for (const enemy of w.enemies) {
        if (enemy.away || enemy.dist < length) continue;
        w.base -= w.rules.enemies[enemy.kind].harm ?? 1;
        w.events.push({ type: 'leaked', id: enemy.id });
    }
    w.enemies = w.enemies.filter((e) => e.away || e.dist < length);
}

/** A tower the player holds whose building can be broken. */
function breakable(w: World, tower: Tower): boolean {
    return tower.owner === 'player' && tower.hp > 0 && towerStats(w.rules, tower).hp !== undefined;
}

/** A breaker on the road picks the nearest breakable tower within `seek` and leaves the road for it. */
function seekTower(w: World, enemy: Enemy, seek: number): void {
    const here = enemyPoint(w.rules, enemy);
    let best: Tower | null = null;
    let bestDistance = Infinity;
    for (const tower of w.towers) {
        if (!breakable(w, tower)) continue;
        const d = distance(here, w.rules.pads[tower.pad]);
        if (d <= seek && d < bestDistance) {
            best = tower;
            bestDistance = d;
        }
    }
    if (best) enemy.away = { pad: best.pad, phase: 'go', at: here };
}

/** A breaker off the road: to its tower, at it (the blows are in `enemiesStrike`), join the road ahead of the closest point on this bend. */
function walkAway(w: World, enemy: Enemy, spec: EnemySpec, step: number): void {
    const away = enemy.away!;
    const tower = w.towers.find((t) => t.pad === away.pad);
    if (away.phase !== 'back' && (!tower || !breakable(w, tower))) away.phase = 'back';
    if (away.phase === 'go') {
        const r = approach(away.at, w.rules.pads[away.pad], step, spec.breaker?.reach ?? 0);
        away.at = r.at;
        if (r.arrived) away.phase = 'hit';
    } else if (away.phase === 'back') {
        if (away.rejoin === undefined) {
            const end = routeLength(w.rules.route) - (w.rules.gate?.contact ?? 0);
            let best = enemy.dist;
            for (let d = enemy.dist; d <= Math.min(end, enemy.dist + 210); d += 5) {
                if (distance(away.at, pointAt(w.rules.route, d)) < distance(away.at, pointAt(w.rules.route, best))) best = d;
            }
            away.rejoin = Math.min(end, best + 65);
        }
        const r = approach(away.at, pointAt(w.rules.route, away.rejoin), step, 0);
        away.at = r.at;
        if (r.arrived) {
            enemy.dist = away.rejoin;
            enemy.lane = 0;
            enemy.away = null;
        }
    }
}

/** 3. The player's people walk to their tower; a squad goes in (or takes it back), a builder repairs or upgrades it. */
function moveCrew(w: World): void {
    const crew = w.rules.crew;
    if (!crew) return;
    const stay: Unit[] = [];
    for (const unit of w.units) {
        if (unit.kind === 'legatus') {
            moveHero(w, unit);
            stay.push(unit);
            continue;
        }
        const tower = w.towers.find((t) => t.pad === unit.pad);
        if (!tower || (unit.kind === 'builder' && tower.owner !== 'player')) {
            w.events.push({ type: 'recalled', unit: unit.id, job: unit.job, pad: unit.pad });
            continue;
        }
        if (!unit.working) {
            const path = crewRoute(w.rules, unit.pad);
            const end = Math.max(0, routeLength(path) - crew.reach);
            const combat = unit.kind === 'squad' && crew.combat;
            const engaged = combat && w.enemies.some((e) => distance(enemyPoint(w.rules, e), unit.at) <= combat.contact);
            // While a wave is active, a full garrison needs its squad on the road at the turn.
            const patrol = combat && crew.road && w.inWave && tower.owner === 'player' && tower.guard >= maxGuard(w.rules, tower);
            const turn = patrol ? routeLength(path.slice(0, -1)) : end;
            if (!engaged) unit.travelled = Math.max(unit.travelled, Math.min(end, turn, unit.travelled + (crew.speed * w.dt) / 1000));
            unit.at = pointAt(path, unit.travelled);
            if (unit.travelled < end || engaged || patrol) {
                stay.push(unit);
                continue;
            }
            if (unit.kind === 'squad') {
                enterTower(w, unit, tower);
                continue;
            }
            unit.working = true;
        }
        if (!work(w, unit, tower)) stay.push(unit);
    }
    w.units = stay;
}

/** A squad reaches its tower: its soldiers join the garrison, or take the tower back from the enemy. */
function enterTower(w: World, unit: Unit, tower: Tower): void {
    const max = maxGuard(w.rules, tower);
    const retaken = tower.owner === 'enemy';
    tower.guard = Math.min(max, (retaken ? 0 : tower.guard) + unit.hp);
    if (retaken) {
        tower.owner = 'player';
        tower.cooldownMs = 0;
    }
    w.events.push({ type: 'reinforced', pad: tower.pad, retaken });
}

/** A builder at work for one step; true when the job is done (the builder then goes in). */
function work(w: World, unit: Unit, tower: Tower): boolean {
    const crew = w.rules.crew!;
    const stats = towerStats(w.rules, tower);
    if (unit.job === 'repair') {
        const max = stats.hp ?? 0;
        tower.hp = Math.min(max, tower.hp + (crew.repair.perSecond * w.dt) / 1000);
        if (tower.hp < max) return false;
        w.events.push({ type: 'repaired', pad: tower.pad });
        return true;
    }
    unit.workedMs += w.dt;
    if (unit.workedMs < crew.upgradeMs) return false;
    const next = levelOf(w.rules, tower.kind, tower.level + 1);
    if (!next) return true;
    tower.level += 1;
    tower.paid += next.cost;
    tower.hp = Math.max(0, tower.hp + (next.hp ?? 0) - (stats.hp ?? 0));
    tower.guard = Math.max(0, tower.guard + ((next.troops ?? 0) - (stats.troops ?? 0)) * crew.soldierHp);
    w.events.push({ type: 'upgraded', pad: tower.pad, level: tower.level });
    return true;
}

/** 4. The player's towers shoot (in the order they were built); a taken tower is silent. */
function towersShoot(w: World): void {
    for (const tower of w.towers) {
        if (tower.owner !== 'player') continue;
        const spec = towerStats(w.rules, tower);
        tower.cooldownMs = Math.max(0, tower.cooldownMs - w.dt);
        if (tower.cooldownMs > 0) continue;
        const target = chooseTarget(w, tower.pad, spec.radius);
        if (!target) continue;
        tower.cooldownMs = spec.intervalMs;
        target.hp -= spec.damage;
        if (spec.slow && target.hp > 0) {
            target.slowMs = spec.slow.durationMs;
            target.slowBy = spec.slow.amount;
        }
        const killed = target.hp <= 0;
        const at = enemyPoint(w.rules, target);
        w.events.push({ type: 'shot', pad: tower.pad, kind: tower.kind, enemy: target.id, from: w.rules.pads[tower.pad], to: at, killed });
        if (killed) rewardKill(w, target, at);
    }
    w.enemies = w.enemies.filter((e) => e.hp > 0);
}

function rewardKill(w: World, target: Enemy, at: Point) {
    const reward = w.rules.enemies[target.kind].reward;
    w.supplies += reward;
    w.events.push({ type: 'killed', id: target.id, kind: target.kind, reward, at });
}

/** Surviving legionaries attack together. Nearest living target wins, ties keep spawn order. */
function squadCombat(w: World) {
    const crew = w.rules.crew;
    const combat = crew?.combat;
    if (!crew || !combat) return;
    for (const unit of w.units) {
        if (unit.kind !== 'squad') continue;
        unit.cooldownMs = Math.max(0, unit.cooldownMs - w.dt);
        if (unit.cooldownMs) continue;
        const enemy = nearest(w.enemies.filter((e) => e.hp > 0), (e) => enemyPoint(w.rules, e), unit.at, combat.range);
        if (!enemy) continue;
        const to = enemyPoint(w.rules, enemy);
        const melee = distance(unit.at, to) <= combat.contact;
        enemy.hp -= Math.ceil(unit.hp / crew.soldierHp) * (melee ? combat.melee : combat.ranged);
        unit.cooldownMs = combat.intervalMs;
        w.events.push({ type: 'volley', unit: unit.id, enemy: enemy.id, from: { ...unit.at }, to, melee });
        if (enemy.hp <= 0) rewardKill(w, enemy, to);
    }
    w.enemies = w.enemies.filter((e) => e.hp > 0);
}

/** 4b. Towers the enemy took shoot at the nearest of the player's people in reach (`rules.takenFire` of their damage). */
function takenTowersShoot(w: World): void {
    const fire = w.rules.takenFire ?? 0;
    if (fire <= 0) return;
    for (const tower of w.towers) {
        if (tower.owner !== 'enemy') continue;
        const spec = towerStats(w.rules, tower);
        tower.cooldownMs = Math.max(0, tower.cooldownMs - w.dt);
        if (tower.cooldownMs > 0) continue;
        const from = w.rules.pads[tower.pad];
        const unit = nearest(w.units.filter((u) => u.hp > 0 && inRange(w.rules, from, u.at, spec.radius)), (u) => u.at, from, Infinity);
        if (!unit) continue;
        tower.cooldownMs = spec.intervalMs;
        unit.hp -= spec.damage * fire;
        const killed = unit.hp <= 0;
        w.events.push({ type: 'fired', pad: tower.pad, kind: tower.kind, unit: unit.id, from, to: { ...unit.at }, killed });
        if (killed) w.events.push({ type: 'unitLost', unit: unit.id, kind: unit.kind, job: unit.job, pad: unit.pad, at: { ...unit.at } });
    }
}

/** 5. Enemies strike: throwers at the nearest of the player's people in reach, else at the nearest garrison; breakers at their tower. */
function enemiesStrike(w: World): void {
    for (const enemy of w.enemies) {
        const spec = w.rules.enemies[enemy.kind];
        if (enemy.kind === w.rules.heroes?.rival) continue;
        enemy.cooldownMs = Math.max(0, enemy.cooldownMs - w.dt);
        if (enemy.cooldownMs > 0) continue;
        const combat = w.rules.crew?.combat;
        const here = enemyPoint(w.rules, enemy);
        if (enemy.besieging) {
            const hit = spec.attack ?? spec.breaker;
            hitGate(w, enemy, hit?.damage ?? spec.harm ?? 1, hit?.intervalMs ?? 1200);
            continue;
        }
        const opponent = combat && nearest(w.units.filter((u) => u.hp > 0 && (!enemy.away || u.kind === 'builder')), (u) => u.at, here, combat.contact);
        const attack = spec.attack ?? spec.breaker;
        if (opponent && attack) {
            hitCrew(w, enemy, opponent, attack, true);
        } else if (spec.breaker) {
            if (enemy.away?.phase === 'hit') smash(w, enemy, spec.breaker);
        } else if (spec.attack && !enemy.away) {
            throwAt(w, enemy, spec.attack);
        }
    }
    w.units = w.units.filter((u) => u.hp > 0);
}

function nearest<T>(items: T[], where: (item: T) => Point, from: Point, radius: number): T | null {
    let best: T | null = null;
    let bestDistance = Infinity;
    for (const item of items) {
        const d = distance(from, where(item));
        if (d <= radius && d < bestDistance) {
            best = item;
            bestDistance = d;
        }
    }
    return best;
}

function hitCrew(w: World, enemy: Enemy, unit: Unit, attack: { intervalMs: number; damage: number }, melee: boolean) {
    enemy.cooldownMs = attack.intervalMs;
    unit.hp -= attack.damage;
    w.events.push({ type: 'thrown', enemy: enemy.id, unit: unit.id, from: enemyPoint(w.rules, enemy), to: { ...unit.at }, target: 'unit', melee });
    if (unit.hp <= 0) w.events.push({ type: 'unitLost', unit: unit.id, kind: unit.kind, job: unit.job, pad: unit.pad, at: { ...unit.at } });
}

function throwAt(w: World, enemy: Enemy, attack: NonNullable<EnemySpec['attack']>): void {
    const from = enemyPoint(w.rules, enemy);
    const unit = nearest(w.units.filter((u) => u.hp > 0), (u) => u.at, from, attack.radius);
    if (unit) {
        return hitCrew(w, enemy, unit, attack, false);
    }
    const tower = nearest(w.towers.filter((t) => t.owner === 'player' && t.guard > 0), (t) => w.rules.pads[t.pad], from, attack.radius);
    if (!tower) return;
    enemy.cooldownMs = attack.intervalMs;
    tower.guard = Math.max(0, tower.guard - attack.damage);
    w.events.push({ type: 'thrown', enemy: enemy.id, from, to: { ...w.rules.pads[tower.pad] }, target: 'tower' });
    if (tower.guard > 0) return;
    tower.owner = 'enemy';
    tower.cooldownMs = 0;
    w.events.push({ type: 'captured', pad: tower.pad, kind: tower.kind });
}

function smash(w: World, enemy: Enemy, breaker: NonNullable<EnemySpec['breaker']>): void {
    const away = enemy.away!;
    const tower = w.towers.find((t) => t.pad === away.pad);
    if (!tower || !breakable(w, tower)) return;
    enemy.cooldownMs = breaker.intervalMs;
    tower.hp = Math.max(0, tower.hp - breaker.damage);
    w.events.push({ type: 'smashed', pad: tower.pad, enemy: enemy.id });
    if (tower.hp > 0) return;
    w.towers = w.towers.filter((t) => t !== tower);
    away.phase = 'back';
    w.events.push({ type: 'destroyed', pad: tower.pad, kind: tower.kind });
}

// ---------------------------------------------------------------- pause

export function pause(ctx: TowerDefenseContext, from: 'ready' | 'wave'): Step {
    return same({ ...ctx, pausedIn: from });
}

export function resume(ctx: TowerDefenseContext): Step {
    return same({ ...ctx, pausedIn: null });
}

function gatePoint(rules: TowerDefenseRules): Point {
    return rules.route[rules.route.length - 1];
}

/** The gate uses the basic tower's damage, range and cadence. */
function gateFire(w: World) {
    if (!w.rules.gate || !w.base) return;
    w.gateCooldown = Math.max(0, w.gateCooldown - w.dt);
    if (w.gateCooldown) return;
    const kind = w.rules.gate.kind;
    const spec = w.rules.towers[kind];
    const from = gatePoint(w.rules);
    const foe = nearest(w.enemies.filter((e) => inRange(w.rules, from, enemyPoint(w.rules, e), spec.radius)), (e) => enemyPoint(w.rules, e), from, Infinity);
    if (!foe) return;
    w.gateCooldown = spec.intervalMs;
    foe.hp -= spec.damage;
    const to = enemyPoint(w.rules, foe);
    w.events.push({ type: 'shot', pad: -1, kind, from, to, enemy: foe.id, killed: foe.hp <= 0 });
    if (foe.hp <= 0) {
        rewardKill(w, foe, to);
        w.enemies = w.enemies.filter((e) => e !== foe);
    }
}

function hitGate(w: World, e: Enemy, damage: number, interval: number) {
    if (w.base <= 0) return;
    w.base = Math.max(0, w.base - damage);
    e.cooldownMs = interval;
    w.events.push({ type: 'gateHit', id: e.id, from: enemyPoint(w.rules, e), to: gatePoint(w.rules) });
}

/** Join the road from camp, hold the bend, then pursue anyone who breaks through. */
function moveHero(w: World, unit: Unit) {
    const { heroes: h, route, crew } = w.rules;
    if (!h || !crew) return;
    const join = crew.road?.join ?? h.post;
    if (unit.travelled < 0) {
        const step = approach(unit.at, route[join], h.speed * w.dt / 1000, 0);
        unit.at = step.at;
        if (step.arrived) unit.travelled = routeLength(route.slice(0, join + 1));
        return;
    }
    const post = routeLength(route.slice(0, h.post + 1));
    const front = w.enemies.reduce((d, e) => Math.max(d, e.dist), 0);
    const left = Math.max(post, front - 32) - unit.travelled;
    const speed = h.speed * (Math.abs(left) < 110 ? 0.55 : 1);
    unit.travelled += Math.sign(left) * Math.min(Math.abs(left), speed * w.dt / 1000);
    unit.at = pointAt(route, unit.travelled);
}

/** Shared spell timing and damage. Both advisors use a direct attack between area spells. */
function heroCombat(w: World) {
    const h = w.rules.heroes;
    if (!h) return;
    const ally = w.units.find((u) => u.kind === 'legatus');
    const rival = w.enemies.find((e) => e.kind === h.rival);
    const cast = (caster: Enemy | Unit, source: string, from: Point, target: string, to: Point) => {
        const magic = !caster.spellMs;
        if (magic) caster.spellMs = h.spellMs;
        caster.cooldownMs = h.intervalMs;
        w.events.push({ type: 'duel', source, target, from, to, magic });
        return magic;
    };
    if (ally) {
        ally.cooldownMs = Math.max(0, ally.cooldownMs - w.dt);
        ally.spellMs = Math.max(0, (ally.spellMs ?? 0) - w.dt);
        const foe = nearest(w.enemies, (e) => enemyPoint(w.rules, e), ally.at, h.range);
        if (foe && !ally.cooldownMs) {
            const to = enemyPoint(w.rules, foe);
            const magic = cast(ally, 'u' + ally.id, ally.at, 'e' + foe.id, to);
            for (const e of w.enemies) {
                const at = enemyPoint(w.rules, e);
                if (e !== foe && !(magic && distance(at, to) <= h.splash)) continue;
                e.hp -= magic ? h.blast : h.damage;
                if (e.hp <= 0) rewardKill(w, e, at);
            }
            w.enemies = w.enemies.filter((e) => e.hp > 0);
        }
    }
    if (!rival || rival.hp <= 0) return;
    rival.cooldownMs = Math.max(0, rival.cooldownMs - w.dt);
    rival.spellMs = Math.max(0, (rival.spellMs ?? 0) - w.dt);
    if (rival.cooldownMs) return;
    const from = enemyPoint(w.rules, rival);
    const unit = nearest(w.units, (u) => u.at, from, h.range);
    const tower = nearest(w.towers.filter((t) => t.owner === 'player'), (t) => w.rules.pads[t.pad], from, h.range);
    if (!unit && !tower && !rival.besieging) return;
    const to = unit?.at ?? (tower ? w.rules.pads[tower.pad] : gatePoint(w.rules));
    const magic = cast(rival, 'e' + rival.id, from, unit ? 'u' + unit.id : 'tower', to);
    const damage = magic ? h.blast : h.damage;
    if (!unit && !tower) hitGate(w, rival, damage, h.intervalMs);
    if (!unit && tower) {
        tower.guard = Math.max(0, tower.guard - damage);
        if (!tower.guard) {
            tower.owner = 'enemy';
            tower.cooldownMs = 0;
            w.events.push({ type: 'captured', pad: tower.pad, kind: tower.kind });
        }
    }
    for (const u of w.units) {
        if (u !== unit && !(magic && distance(u.at, to) <= h.splash)) continue;
        u.hp -= damage;
        if (u.hp <= 0) w.events.push({ type: 'unitLost', unit: u.id, kind: u.kind, job: u.job, pad: u.pad, at: u.at });
    }
    w.units = w.units.filter((u) => u.hp > 0);
}
