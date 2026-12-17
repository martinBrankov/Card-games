/**
 * The battle simulation of the tower defense: one fixed step (`tick`) of enemies, the player's people, towers,
 * the gate and the hero. Pure and deterministic like the commands in `rules.ts`, which it builds on.
 */
import { approach, chooseTarget, crewRoute, facilityBonus, distance, enemyPoint, inRange, levelOf, maxGuard, pointAt, routeLength, same, towerStats, type Step } from './rules';
import type { Enemy, EnemySpec, Point, Tower, TowerDefenseContext, TowerDefenseEmitted, TowerDefenseRules, Unit } from './types';

/** The working copy one step changes (copied from the context first, so the rules stay pure). */
interface World {
    rules: TowerDefenseRules;
    dt: number;
    inWave: boolean;
    events: TowerDefenseEmitted[];
    base: number;
    gateCooldown: number;
    supplies: number;
    income: number;
    incomeCarry: number;
    casualties: number;
    repairSpeed: number;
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
        income: facilityBonus(ctx, 'farm') ?? 0,
        incomeCarry: ctx.incomeCarry,
        casualties: 0,
        repairSpeed: 1 + (facilityBonus(ctx, 'forge') ?? 0) / 100,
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
    const recovery = ctx.recoveryCarry + w.casualties * (facilityBonus(ctx, 'hospital') ?? 0);
    const next: TowerDefenseContext = {
        ...ctx,
        recovered: ctx.recovered + Math.floor(recovery / 100),
        recoveryCarry: recovery % 100,
        incomeCarry: w.incomeCarry,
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
        tower.hp = Math.min(max, tower.hp + (crew.repair.perSecond * w.repairSpeed * w.dt) / 1000);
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
    const earned = w.rules.enemies[target.kind].reward * (100 + w.income) + w.incomeCarry;
    const reward = Math.floor(earned / 100);
    w.incomeCarry = earned % 100;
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
        damageUnit(w, unit, spec.damage * fire);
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

/** Count only lethal hits on individual soldiers, never wounded HP or crew returning home. */
function damageSoldiers(w: World, hp: number, damage: number): number {
    const left = Math.max(0, hp - damage);
    const health = w.rules.crew?.soldierHp;
    if (health) w.casualties += Math.ceil(hp / health - 1e-9) - Math.ceil(left / health - 1e-9);
    return left;
}

function damageUnit(w: World, unit: Unit, damage: number) {
    unit.hp = unit.kind === 'squad' ? damageSoldiers(w, unit.hp, damage) : unit.hp - damage;
}

function hitCrew(w: World, enemy: Enemy, unit: Unit, attack: { intervalMs: number; damage: number }, melee: boolean) {
    enemy.cooldownMs = attack.intervalMs;
    damageUnit(w, unit, attack.damage);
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
    tower.guard = damageSoldiers(w, tower.guard, attack.damage);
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
    if (tower.owner === 'player') damageSoldiers(w, tower.guard, tower.guard);
    w.towers = w.towers.filter((t) => t !== tower);
    away.phase = 'back';
    w.events.push({ type: 'destroyed', pad: tower.pad, kind: tower.kind });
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
        tower.guard = damageSoldiers(w, tower.guard, damage);
        if (!tower.guard) {
            tower.owner = 'enemy';
            tower.cooldownMs = 0;
            w.events.push({ type: 'captured', pad: tower.pad, kind: tower.kind });
        }
    }
    for (const u of w.units) {
        if (u !== unit && !(magic && distance(u.at, to) <= h.splash)) continue;
        damageUnit(w, u, damage);
        if (u.hp <= 0) w.events.push({ type: 'unitLost', unit: u.id, kind: u.kind, job: u.job, pad: u.pad, at: u.at });
    }
    w.units = w.units.filter((u) => u.hp > 0);
}
