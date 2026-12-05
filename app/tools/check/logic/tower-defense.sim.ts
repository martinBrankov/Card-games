/**
 * „Пазители на Лунната порта“ (`tower-defense`) logic with a controlled clock (one TICK = 50 ms): the data, buying,
 * invalid builds, targeting, slowing, area damage, pause, rewards, the portal, both endings, restart and the
 * documented winning plan. Run with `node tools/check/logic.mjs tower-defense`.
 */
import { CELL, COLS, MOON_RULES, ROWS, mixWave } from '../../../src/game/tower-defense/config';
import { TowerDefenseLogic } from '../../../src/game/tower-defense/TowerDefenseLogic';
import { createContext, enemyPoint, routeLength, select, startWave, tick, build } from '../../../src/game/tower-defense/rules';
import type { Enemy, TowerDefenseContext, TowerDefenseEmitted, TowerDefenseRules } from '../../../src/game/tower-defense/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

const R = MOON_RULES;
function start(rules: TowerDefenseRules = R) {
    const logic = new TowerDefenseLogic();
    const events: TowerDefenseEmitted[] = [];
    for (const type of ['started', 'selected', 'built', 'denied', 'waveStarted', 'shot', 'killed', 'leaked', 'waveCleared', 'won', 'lost'] as const) logic.on$(type).subscribe((e) => events.push(e));
    logic.start({ rules });
    return { logic, events };
}
const ctx = (l: TowerDefenseLogic): TowerDefenseContext => l.snapshot!.context;
const tag = (l: TowerDefenseLogic) => (['ready', 'wave', 'paused', 'won', 'lost'] as const).find((t) => l.snapshot!.hasTag(t));
const ticks = (l: TowerDefenseLogic, n: number) => {
    for (let i = 0; i < n; i++) l.send({ type: 'TICK' });
};
const buy = (l: TowerDefenseLogic, kind: string, pad: number) => {
    if (ctx(l).selected !== kind) l.send({ type: 'SELECT', kind });
    l.send({ type: 'BUILD', pad });
};
function finishWave(l: TowerDefenseLogic, max = 20000) {
    for (let i = 0; i < max && tag(l) === 'wave'; i++) l.send({ type: 'TICK' });
}
/** The cell (col,row) of each route cell, walked in small steps. */
function routeCells(): Set<string> {
    const cells = new Set<string>();
    for (let i = 1; i < R.route.length; i++) {
        const [a, b] = [R.route[i - 1], R.route[i]];
        for (let k = 0; k <= 100; k++) {
            const x = a.x + ((b.x - a.x) * k) / 100;
            const y = a.y + ((b.y - a.y) * k) / 100;
            if (y >= 0) cells.add(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
        }
    }
    return cells;
}
/** A context with hand-placed enemies (for targeting / effect checks). */
function scene(towers: { pad: number; kind: string }[], enemies: Partial<Enemy>[]): TowerDefenseContext {
    const base = createContext({ rules: R });
    return {
        ...base,
        wave: 1,
        running: { queue: [], nextInMs: 99999 },
        towers: towers.map((t) => ({ ...t, cooldownMs: 0 })),
        enemies: enemies.map((e, i) => ({ id: i + 1, kind: 'wisp', hp: 24, dist: 0, slowMs: 0, slowBy: 0, ...e })),
        nextEnemyId: enemies.length + 1,
    };
}
/** Distance along the route at which the route is closest to a point. */
function distNear(p: { x: number; y: number }): number {
    let best = { d: Infinity, at: 0 };
    const len = routeLength(R.route);
    for (let s = 0; s <= len; s += 1) {
        const q = enemyPoint(R, { id: 0, kind: 'wisp', hp: 1, dist: s, slowMs: 0, slowBy: 0 });
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < best.d) best = { d, at: s };
    }
    return best.at;
}

// ---- the data (spec AT-48)
{
    const corners = R.route.length - 2;
    const path = routeCells();
    const padCells = R.pads.map((p) => `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`);
    check('map 8 × 10 cells', COLS === 8 && ROWS === 10);
    check('route from the entrance (top) to the portal with at least two turns', corners >= 2 && R.route[0].y < 0, `turns ${corners}, ${(routeLength(R.route) / CELL).toFixed(1)} cells`);
    check('eight pads, all off the route and inside the map', R.pads.length === 8 && padCells.every((c) => !path.has(c)) && R.pads.every((p) => p.x > 0 && p.x < COLS * CELL && p.y > 0 && p.y < ROWS * CELL));
    check('start: 10 life, 100 mana, +20 per wave, building only between waves', R.startBase === 10 && R.startSupplies === 100 && R.waveReward === 20 && R.buildDuringWave === false);
    const { obelisk, lantern, bloom } = R.towers;
    check('Лунен обелиск 35 · 12 / 0,7 s · 2,5 cells', obelisk.cost === 35 && obelisk.damage === 12 && obelisk.intervalMs === 700 && obelisk.radius === 2.5 * CELL && !obelisk.slow && !obelisk.splash);
    check('Скрежен фенер 45 · 5 / 1 s · −35 % 1,5 s · 2 cells', lantern.cost === 45 && lantern.damage === 5 && lantern.intervalMs === 1000 && lantern.radius === 2 * CELL && lantern.slow?.amount === 0.35 && lantern.slow?.durationMs === 1500);
    check('Трънен цвят 55 · 9 / 1,2 s · area 0,8 cells · 2 cells', bloom.cost === 55 && bloom.damage === 9 && bloom.intervalMs === 1200 && bloom.radius === 2 * CELL && bloom.splash === 0.8 * CELL);
    check('дух 24 HP 1,4 cells/s +5; голем 60 HP 0,8 cells/s +8', R.enemies.wisp.hp === 24 && R.enemies.wisp.speed === 1.4 * CELL && R.enemies.wisp.reward === 5 && R.enemies.golem.hp === 60 && R.enemies.golem.speed === 0.8 * CELL && R.enemies.golem.reward === 8);
    const count = (w: readonly string[], k: string) => w.filter((e) => e === k).length;
    const waves = R.waves.map((w) => `${count(w.enemies, 'wisp')}+${count(w.enemies, 'golem')}`).join(' ');
    check('waves 6, 8, 6+2, 8+4, 10+6; one every 0,9 s', waves === '6+0 8+0 6+2 8+4 10+6' && R.waves.every((w) => w.spacingMs === 900), waves);
    check('golems spread among the spirits', mixWave(6, 2).join() === 'wisp,wisp,wisp,golem,wisp,wisp,wisp,golem');
}

// ---- buying and invalid builds
{
    const { logic, events } = start();
    check('start: life 10, mana 100, ready, no towers, wave 0', ctx(logic).base === 10 && ctx(logic).supplies === 100 && tag(logic) === 'ready' && ctx(logic).towers.length === 0 && ctx(logic).wave === 0);
    buy(logic, 'obelisk', 4);
    check('buying an obelisk from 100 leaves 65', ctx(logic).supplies === 65 && ctx(logic).towers.length === 1 && events.some((e) => e.type === 'built'));
    check('the choice is let go after building', ctx(logic).selected === null);
    buy(logic, 'obelisk', 4);
    check('building on the same pad again: denied, mana and towers unchanged', ctx(logic).supplies === 65 && ctx(logic).towers.length === 1 && events.some((e) => e.type === 'denied' && e.reason === 'occupied'));
    logic.send({ type: 'CANCEL' });
    buy(logic, 'obelisk', 99);
    check('building off the pads (on the path): denied, nothing changes', ctx(logic).supplies === 65 && ctx(logic).towers.length === 1 && events.some((e) => e.type === 'denied' && e.reason === 'noPad'));
    logic.send({ type: 'CANCEL' });
    buy(logic, 'bloom', 0);
    check('bloom (55) with 65: built, 10 left', ctx(logic).supplies === 10 && ctx(logic).towers.length === 2);
    buy(logic, 'lantern', 1);
    check('lantern (45) with 10: denied for mana, nothing changes', ctx(logic).supplies === 10 && ctx(logic).towers.length === 2 && events.some((e) => e.type === 'denied' && e.reason === 'funds' && e.need === 45));
    logic.send({ type: 'CANCEL' });
    logic.send({ type: 'SELECT', kind: 'obelisk' });
    logic.send({ type: 'SELECT', kind: 'obelisk' });
    check('a second tap on the chosen tower lets it go', ctx(logic).selected === null);
    logic.send({ type: 'START_WAVE' });
    ticks(logic, 5);
    buy(logic, 'obelisk', 2);
    check('during a wave building is closed (busy), nothing changes', ctx(logic).towers.length === 2 && events.some((e) => e.type === 'denied' && e.reason === 'busy'));
    logic.stop();
}

// ---- targeting: the one closest to the portal along the route
{
    const pad = 1;
    const near = distNear(R.pads[pad]);
    const s = scene([{ pad, kind: 'obelisk' }], [{ dist: near - 20 }, { dist: near + 20 }, { dist: near }]);
    const step = tick(s);
    const shot = step.events.find((e) => e.type === 'shot');
    check('obelisk aims at the enemy furthest along the route (closest to the portal)', shot?.type === 'shot' && shot.enemy === 2, JSON.stringify(shot && shot.type === 'shot' ? shot.enemy : null));
    check('obelisk hits for 12, one target only', step.context.enemies.find((e) => e.id === 2)!.hp === 12 && step.context.enemies.find((e) => e.id === 1)!.hp === 24 && step.context.enemies.find((e) => e.id === 3)!.hp === 24);
    const far = scene([{ pad, kind: 'obelisk' }], [{ dist: near + 6 * CELL }]);
    check('an enemy out of reach is not shot', !tick(far).events.some((e) => e.type === 'shot'));
}

// ---- slowing: renewed, never stacked
{
    const pad = 0;
    const near = distNear(R.pads[pad]);
    let s = scene([{ pad, kind: 'lantern' }], [{ dist: near, hp: 60, kind: 'golem' }]);
    s = tick(s).context;
    const e1 = s.enemies[0];
    check('lantern: 5 damage and 35 % slowing for 1,5 s', e1.hp === 55 && e1.slowBy === 0.35 && e1.slowMs === 1500);
    const before = s.enemies[0].dist;
    s = tick(s).context;
    const moved = s.enemies[0].dist - before;
    check('a slowed golem walks 65 % of its speed', Math.abs(moved - (R.enemies.golem.speed * 0.65 * R.stepMs) / 1000) < 1e-9, moved.toFixed(3));
    for (let i = 0; i < 19; i++) s = tick(s).context; // the second shot comes 1 s (20 steps) after the first
    const e2 = s.enemies[0];
    check('the next hit renews the time, the amount stays 35 %', e2.hp === 50 && e2.slowBy === 0.35 && e2.slowMs > 1000 && e2.slowMs <= 1500, `hp ${e2.hp} slow ${e2.slowMs}`);
    const lone = scene([], [{ dist: 3 * CELL, slowMs: 100, slowBy: 0.35 }]);
    let l = lone;
    for (let i = 0; i < 3; i++) l = tick(l).context;
    check('slowing runs out', l.enemies[0].slowMs === 0);
}

// ---- area damage of the thorn bloom
{
    const pad = 1;
    const near = distNear(R.pads[pad]);
    const s = scene([{ pad, kind: 'bloom' }], [{ dist: near + 10 }, { dist: near + 10 - 0.5 * CELL }, { dist: near + 10 - 1.2 * CELL }]);
    const step = tick(s);
    const hp = (id: number) => step.context.enemies.find((e) => e.id === id)?.hp;
    check('bloom: 9 to the target and to enemies within 0,8 cells, not further', hp(1) === 15 && hp(2) === 15 && hp(3) === 24, `${hp(1)} ${hp(2)} ${hp(3)}`);
    const killing = scene([{ pad, kind: 'bloom' }], [{ dist: near, hp: 5 }, { dist: near - 0.3 * CELL, hp: 9, kind: 'golem' }]);
    const k = tick(killing);
    const rewards = k.events.filter((e) => e.type === 'killed').map((e) => (e.type === 'killed' ? e.reward : 0));
    check('area kills pay each enemy once (5 + 8), then the cleared wave 20', rewards.join() === '5,8' && k.context.supplies === 100 + 13 + 20 && k.context.enemies.length === 0);
}

// ---- pause, rewards, the portal, the end of a wave
{
    const { logic, events } = start();
    buy(logic, 'obelisk', 1);
    logic.send({ type: 'START_WAVE' });
    ticks(logic, 40);
    const snap = JSON.stringify({ e: ctx(logic).enemies, r: ctx(logic).running, b: ctx(logic).base, s: ctx(logic).supplies, t: ctx(logic).towers });
    logic.send({ type: 'PAUSE' });
    ticks(logic, 200);
    const same = JSON.stringify({ e: ctx(logic).enemies, r: ctx(logic).running, b: ctx(logic).base, s: ctx(logic).supplies, t: ctx(logic).towers });
    check('pause: positions, life, mana, cooldowns and time to the next spawn do not change', tag(logic) === 'paused' && snap === same);
    logic.send({ type: 'RESUME' });
    check('resume: the same wave goes on', tag(logic) === 'wave' && ctx(logic).wave === 1);
    finishWave(logic);
    const kills = events.filter((e) => e.type === 'killed').length;
    const leaks = events.filter((e) => e.type === 'leaked').length;
    check('the wave ends once every enemy is killed or through', kills + leaks === 6 && tag(logic) === 'ready' && ctx(logic).enemies.length === 0, `kills ${kills} leaks ${leaks}`);
    check('kills pay 5 each and the wave 20, once', ctx(logic).supplies === 65 + kills * 5 + 20 && events.filter((e) => e.type === 'waveCleared').length === 1);
    check('each enemy through costs 1 life, once', ctx(logic).base === 10 - leaks);
}
{
    const { logic, events } = start();
    logic.send({ type: 'START_WAVE' });
    finishWave(logic);
    check('no towers: all 6 spirits reach the portal, life 4, no reward for kills', ctx(logic).base === 4 && events.filter((e) => e.type === 'leaked').length === 6 && ctx(logic).supplies === 120);
    logic.send({ type: 'START_WAVE' });
    finishWave(logic);
    check('no towers: defeat in wave 2 (life 0)', tag(logic) === 'lost' && ctx(logic).base === 0 && events.some((e) => e.type === 'lost'));
    logic.send({ type: 'START_WAVE' });
    check('after the defeat nothing starts', tag(logic) === 'lost' && ctx(logic).wave === 2);
    logic.send({ type: 'RESTART' });
    const c = ctx(logic);
    check('„Нова игра“: 10 life, 100 mana, empty pads, wave 1 next', tag(logic) === 'ready' && c.base === 10 && c.supplies === 100 && c.towers.length === 0 && c.wave === 0 && c.enemies.length === 0 && c.outcome === null);
    logic.stop();
}

// ---- the documented winning plan (repeat it in the game: pads are numbered top to bottom, 1–8)
const PLAN: { before: number; kind: string; pad: number }[] = [
    { before: 1, kind: 'obelisk', pad: 1 }, //  pad 2: right of the entrance's turn   100 → 65
    { before: 1, kind: 'obelisk', pad: 4 }, //  pad 5: inside the corner, low         65 → 30
    { before: 3, kind: 'bloom', pad: 5 }, //    pad 6: beside the descent to the portal
    { before: 4, kind: 'lantern', pad: 3 }, //  pad 4: right of the descent
    { before: 4, kind: 'obelisk', pad: 6 }, //  pad 7: right of the descent, above the portal
];
{
    const { logic, events } = start();
    const lifeAfter: number[] = [];
    for (let wave = 1; wave <= 5 && tag(logic) === 'ready'; wave++) {
        for (const step of PLAN.filter((p) => p.before === wave)) buy(logic, step.kind, step.pad);
        logic.send({ type: 'START_WAVE' });
        finishWave(logic);
        lifeAfter.push(ctx(logic).base);
    }
    check('documented plan wins all five waves from 100 mana', tag(logic) === 'won' && events.some((e) => e.type === 'won') && ctx(logic).towers.length === PLAN.length, `life after each wave ${lifeAfter.join(', ')}, mana left ${ctx(logic).supplies}`);
    check('every wave started once and was cleared once', events.filter((e) => e.type === 'waveStarted').length === 5 && events.filter((e) => e.type === 'waveCleared').length === 5);
    logic.send({ type: 'START_WAVE' });
    check('after the victory nothing starts', tag(logic) === 'won');
    logic.stop();
}

// ---- a fresh logic = a clean session
{
    const a = start().logic;
    buy(a, 'obelisk', 0);
    a.stop();
    const b = start().logic;
    check('a new game object starts clean', ctx(b).towers.length === 0 && ctx(b).supplies === 100);
    b.stop();
}

// ---- pure rules stay pure
{
    const c0 = createContext({ rules: R });
    const c1 = select(c0, 'obelisk').context;
    const c2 = build(c1, 0).context;
    check('pure steps do not change their input', c0.supplies === 100 && c1.towers.length === 0 && c2.supplies === 65);
    check('a wave cannot start twice', startWave(startWave(c0).context).context.wave === 1);
}

console.log(failures ? `✗ ${failures} failed` : '✓ tower-defense: all checks passed');
if (failures) process.exit(1);
