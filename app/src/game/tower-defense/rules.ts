import type { DeniedReason, Enemy, Job, Point, Tower, TowerDefenseContext, TowerDefenseEmitted, TowerDefenseInput, TowerDefenseRules, TowerLevel, Unit } from './types';

/** A pure rule returns the new state and what happened. */
export interface Step {
    context: TowerDefenseContext;
    events: TowerDefenseEmitted[];
}

/** A step that changes nothing but may report events. */
export const same = (context: TowerDefenseContext, events: TowerDefenseEmitted[] = []): Step => ({ context, events });

// ---------------------------------------------------------------- geometry

/** Straight distance between two points. */
export function distance(a: Point, b: Point): number {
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
export function approach(from: Point, to: Point, step: number, stopAt: number): { at: Point; arrived: boolean } {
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
        facilities: {},
        facilityLevels: {},
        recruitmentCarry: 50,
        recoveryCarry: 0,
        incomeCarry: 0,
        recovered: 0,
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

export function facilityBonus(ctx: TowerDefenseContext, kind: string): number | undefined {
    const pad = Object.keys(ctx.facilities).find(p => ctx.facilities[Number(p)] === kind);
    return pad === undefined ? undefined : ctx.rules.village?.buildings[kind]?.bonuses[ctx.facilityLevels[Number(pad)] - 1];
}

export function facilityRefund(ctx: TowerDefenseContext, pad: number): number {
    const spec = ctx.rules.village!.buildings[ctx.facilities[pad]];
    const paid = spec.upgrades.slice(0, ctx.facilityLevels[pad] - 1).reduce((sum, price) => sum + price, spec.cost);
    return Math.floor(paid * (ctx.rules.refund ?? 0));
}

function upgradeFacility(ctx: TowerDefenseContext, pad: number): Step {
    const level = ctx.facilityLevels[pad] + 1;
    const cost = ctx.rules.village!.buildings[ctx.facilities[pad]].upgrades[level - 2];
    if (cost === undefined) return same(ctx, [{ type: 'denied', reason: 'maxLevel' }]);
    if (ctx.supplies < cost) return same(ctx, [{ type: 'denied', reason: 'funds', need: cost }]);
    return same({ ...ctx, supplies: ctx.supplies - cost, facilityLevels: { ...ctx.facilityLevels, [pad]: level } },
        [{ type: 'upgraded', pad, level }]);
}

export function buildFacility(ctx: TowerDefenseContext, pad: number, kind: string): Step {
    const { village, pads } = ctx.rules;
    if (!village?.sites[pad - pads.length]) return same(ctx, [{ type: 'denied', reason: 'noPad' }]);
    if (ctx.facilities[pad] || Object.values(ctx.facilities).includes(kind)) return same(ctx, [{ type: 'denied', reason: 'occupied' }]);
    if (!Object.hasOwn(village.buildings, kind)) return same(ctx, [{ type: 'denied', reason: 'noTower' }]);
    const { cost } = village.buildings[kind];
    if (ctx.supplies < cost) return same(ctx, [{ type: 'denied', reason: 'funds', need: cost }]);
    return same({ ...ctx, selected: null, supplies: ctx.supplies - cost, facilities: { ...ctx.facilities, [pad]: kind }, facilityLevels: { ...ctx.facilityLevels, [pad]: 1 } }, [{ type: 'built', pad, kind }]);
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
    const facility = ctx.facilities[pad];
    if (facility && ctx.rules.village) {
        const refund = facilityRefund(ctx, pad);
        const facilityLevels = { ...ctx.facilityLevels };
        delete facilityLevels[pad];
        if (facility === 'forge' && ctx.units.some(u => u.job === 'repair')) return same(ctx, [{ type: 'denied', reason: 'busy' }]);
        const facilities = { ...ctx.facilities };
        delete facilities[pad];
        return same({ ...ctx, facilities, facilityLevels, supplies: ctx.supplies + refund }, [{ type: 'sold', pad, kind: facility, refund }]);
    }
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
    if (job === 'reinforce') return ctx.squads > 0 ? crew.squad.cost :
        Math.ceil(crew.squad.cost * Math.min(ctx.recovered, crew.squad.soldiers) / crew.squad.soldiers);
    if (job === 'repair') return crew.repair.cost;
    return levelOf(ctx.rules, tower.kind, tower.level + 1)?.cost ?? null;
}

/** The same running remainder is used for the HUD and for the squad that sets out. */
export function reserveSoldiers(ctx: TowerDefenseContext) {
    const size = ctx.rules.crew!.squad.soldiers;
    return Math.floor((ctx.squads * size * (100 + (facilityBonus(ctx, 'barracks') ?? 0)) + ctx.recruitmentCarry) / 100) + ctx.recovered;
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
        if (ctx.squads <= 0 && !ctx.recovered) return 'noSquad';
        if (!stats.troops) return 'full';
        // to take a tower back several squads may go at once (it shoots at them); to one's own, one at a time
        if (tower.owner === 'player' && ctx.units.some((u) => u.kind === 'squad' && u.pad === pad)) return 'busy';
        if (tower.owner === 'player' && tower.guard >= maxGuard(rules, tower) && !(ctx.running && rules.crew.combat)) return 'full';
    } else {
        if (tower.owner !== 'player') return 'enemyTower';
        if (!freeBuilders(ctx)) return 'noBuilder';
        if (ctx.units.some((u) => u.kind === 'builder' && u.pad === pad)) return 'busy';
        if (job === 'repair' && (!stats.hp || tower.hp >= stats.hp)) return 'full';
        if (job === 'repair' && rules.village?.buildings.forge && facilityBonus(ctx, 'forge') === undefined) return 'noForge';
        if (job === 'upgrade' && tower.level >= maxLevel(rules, tower.kind)) return 'maxLevel';
    }
    if (ctx.supplies < (orderCost(ctx, pad, job) ?? Infinity)) return 'funds';
    return null;
}

/** Send people from the camp: a squad (reinforcements) or a builder (repair, upgrade); paid at once. */
export function order(ctx: TowerDefenseContext, pad: number, job: Job): Step {
    if (job === 'upgrade' && ctx.facilities[pad]) return upgradeFacility(ctx, pad);
    const problem = orderProblem(ctx, pad, job);
    const cost = orderCost(ctx, pad, job);
    if (problem || cost === null) return same(ctx, [{ type: 'denied', reason: problem ?? 'empty', need: cost ?? undefined }]);
    const crew = ctx.rules.crew!;
    const squad = job === 'reinforce';
    const recruit = squad && ctx.squads > 0;
    const count = crew.squad.soldiers * (100 + (facilityBonus(ctx, 'barracks') ?? 0)) + ctx.recruitmentCarry;
    const veterans = squad && !recruit ? Math.min(ctx.recovered, crew.squad.soldiers) : 0;
    const hp = squad ? ((recruit ? Math.floor(count / 100) : 0) + veterans) * crew.soldierHp : crew.builderHp;
    const unit: Unit = {
        id: ctx.nextUnitId,
        kind: squad ? 'squad' : 'builder',
        job,
        pad,
        at: { ...crew.camp },
        hp, initialHp: hp,
        working: false,
        workedMs: 0,
        travelled: 0,
        cooldownMs: 0,
    };
    const next: TowerDefenseContext = { ...ctx, squads: ctx.squads - Number(recruit), recovered: ctx.recovered - veterans,
        recruitmentCarry: recruit ? count % 100 : ctx.recruitmentCarry, supplies: ctx.supplies - cost, units: [...ctx.units, unit], nextUnitId: ctx.nextUnitId + 1 };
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

// ---------------------------------------------------------------- pause

export function pause(ctx: TowerDefenseContext, from: 'ready' | 'wave'): Step {
    return same({ ...ctx, pausedIn: from });
}

export function resume(ctx: TowerDefenseContext): Step {
    return same({ ...ctx, pausedIn: null });
}
