/** „Лавровият проход“ (tower defense) logic: building, funds, the route, targeting, slowing, rewards, the base, pause, win, loss, restart. Run with `node tools/check/logic.mjs laurel-pass`. */
import { LAUREL_RULES } from '../../../src/game/laurel-pass/config';
import { TowerDefenseLogic, build, chooseTarget, createContext, enemyPoint, pointAt, routeLength, tick, type TowerDefenseContext, type TowerDefenseEmitted, type TowerDefenseRules } from '../../../src/game/tower-defense';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

function start(rules: TowerDefenseRules = LAUREL_RULES) {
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
    l.send({ type: 'SELECT', kind });
    l.send({ type: 'BUILD', pad });
};
/** Run until the machine leaves the wave (or `max` steps). */
function finishWave(l: TowerDefenseLogic, max = 4000) {
    for (let i = 0; i < max && tag(l) === 'wave'; i++) l.send({ type: 'TICK' });
}
const rich: TowerDefenseRules = { ...LAUREL_RULES, startSupplies: 100000 };
/** Distance from a point to the route polyline. */
function offRoute(p: { x: number; y: number }): number {
    let best = Infinity;
    const r = LAUREL_RULES.route;
    for (let i = 1; i < r.length; i++) {
        const [a, b] = [r[i - 1], r[i]];
        const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2));
        best = Math.min(best, Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))));
    }
    return best;
}

/** The stretch of the route (from, to) that is within `radius` of a pad (the first one, 1-unit steps). */
function inReach(pad: number, radius: number): [number, number] {
    const p = LAUREL_RULES.pads[pad];
    const length = routeLength(LAUREL_RULES.route);
    let from = -1;
    for (let d = 0; d <= length; d++) {
        const at = pointAt(LAUREL_RULES.route, d);
        const near = Math.hypot(at.x - p.x, at.y - p.y) <= radius;
        if (near && from < 0) from = d;
        if (!near && from >= 0) return [from, d - 1];
    }
    return [from, length];
}

// ---- the data
{
    const r = LAUREL_RULES;
    const last = r.route[r.route.length - 1];
    check('route from the gate (122,150) to the bottom edge (37,1066)', r.route.length === 40 && r.route[0].x === 122 && r.route[0].y === 150 && last.x === 37 && last.y === 1066);
    check('seven pads, each off the road and on the map', r.pads.length === 7 && r.pads.every((p) => offRoute(p) > 60 && p.x > 40 && p.x < 560 && p.y > 150 && p.y < 1000), r.pads.map((p) => Math.round(offRoute(p))).join());
    check('every pad reaches the road', r.pads.every((_, i) => inReach(i, 135)[0] >= 0));
    check('waves of 4, 6, 8, 10, 12 enemies, 0.8 s apart', r.waves.map((w) => w.enemies.length).join() === '4,6,8,10,12' && r.waves.every((w) => w.spacingMs === 800));
    check('wave 1 all fast; from wave 2 every third heavy', r.waves[0].enemies.every((k) => k === 'scout') && r.waves[1].enemies.join() === 'scout,scout,heavy,scout,scout,heavy' && r.waves[4].enemies.filter((k) => k === 'heavy').length === 4);
    check('numbers: fast 40 hp 90/s; heavy 90 hp 56/s; reward 15', r.enemies.scout.hp === 40 && r.enemies.scout.speed === 90 && r.enemies.heavy.hp === 90 && r.enemies.heavy.speed === 56 && r.enemies.scout.reward === 15 && r.enemies.heavy.reward === 15);
    check('towers: 60 / 20 dmg / 0.6 s / 145; 80 / 12 / 0.9 s / 135 / slow 35 % 1.5 s', r.towers.bolt.cost === 60 && r.towers.bolt.damage === 20 && r.towers.bolt.intervalMs === 600 && r.towers.bolt.radius === 145 && r.towers.pulse.cost === 80 && r.towers.pulse.damage === 12 && r.towers.pulse.intervalMs === 900 && r.towers.pulse.radius === 135 && r.towers.pulse.slow?.amount === 0.35 && r.towers.pulse.slow?.durationMs === 1500);
    check('route about as long as the first map’s (1874), so the balance holds', routeLength(r.route) > 1700 && routeLength(r.route) < 1900, `${Math.round(routeLength(r.route))}`);
}

// ---- building and funds
{
    const { logic, events } = start();
    check('start: base 10, supplies 120, ready, no towers', ctx(logic).base === 10 && ctx(logic).supplies === 120 && tag(logic) === 'ready' && ctx(logic).towers.length === 0);
    logic.send({ type: 'BUILD', pad: 0 });
    check('build with nothing chosen: denied, nothing changes', events.at(-1)?.type === 'denied' && ctx(logic).supplies === 120 && ctx(logic).towers.length === 0);
    buy(logic, 'bolt', 0);
    check('first tower on an empty pad leaves 60', ctx(logic).supplies === 60 && ctx(logic).towers.length === 1 && ctx(logic).selected === null);
    buy(logic, 'pulse', 1);
    check('tower for 80 with 60: denied, 60 and one tower stay', events.at(-1)?.type === 'denied' && ctx(logic).supplies === 60 && ctx(logic).towers.length === 1);
    logic.send({ type: 'SELECT', kind: 'bolt' });
    logic.send({ type: 'BUILD', pad: 0 });
    check('building on an occupied pad: denied, 60 and one tower stay', events.at(-1)?.type === 'denied' && (events.at(-1) as { reason: string }).reason === 'occupied' && ctx(logic).supplies === 60 && ctx(logic).towers.length === 1);
    logic.send({ type: 'SELECT', kind: 'bolt' });
    check('the same kind again cancels the choice', ctx(logic).selected === null);
    logic.send({ type: 'SELECT', kind: 'pulse' });
    logic.send({ type: 'CANCEL' });
    check('CANCEL cancels the choice', ctx(logic).selected === null && ctx(logic).supplies === 60);
    logic.send({ type: 'SELECT', kind: 'nope' });
    check('an unknown kind chooses nothing', ctx(logic).selected === null);
    buy(logic, 'bolt', 99);
    check('a pad that does not exist: denied', ctx(logic).supplies === 60 && ctx(logic).towers.length === 1);
}

// ---- the wave: start, movement along the route, one wave at a time
{
    const { logic } = start();
    check('before the wave: can start, TICK does nothing', logic.can({ type: 'START_WAVE' }) && (ticks(logic, 5), ctx(logic).time === 0));
    logic.send({ type: 'START_WAVE' });
    check('wave 1 started: 1 wave, 4 enemies waiting', tag(logic) === 'wave' && ctx(logic).wave === 1 && ctx(logic).running?.queue.length === 4);
    check('the start is unavailable until the wave ends', !logic.can({ type: 'START_WAVE' }));
    ticks(logic, 1);
    check('first enemy comes out at once (step 50 ms)', ctx(logic).enemies.length === 1 && ctx(logic).time === 50);
    ticks(logic, 16);
    check('one more every 0.8 s', ctx(logic).enemies.length === 2, `${ctx(logic).enemies.length} after ${ctx(logic).time} ms`);
    let worst = 0;
    for (let i = 0; i < 300; i++) {
        ticks(logic, 1);
        for (const e of ctx(logic).enemies) worst = Math.max(worst, offRoute(enemyPoint(LAUREL_RULES, e)));
    }
    check('enemies stay on the drawn route', worst < 0.01, `max ${worst.toFixed(4)}`);
    const first = ctx(logic).enemies[0];
    check('a fast enemy walks 90 units a second', first.dist > 0 && Math.abs(first.dist - ctx(logic).time * 0.09) < 1e-6, `${first.dist}`);
}
{
    // pointAt
    const r = LAUREL_RULES.route;
    const first = Math.hypot(r[1].x - r[0].x, r[1].y - r[0].y);
    const p = pointAt(r, first + 0.5 * Math.hypot(r[2].x - r[1].x, r[2].y - r[1].y));
    check('pointAt walks the corners', pointAt(r, 0).y === 150 && Math.abs(p.x - (r[1].x + r[2].x) / 2) < 1e-9 && Math.abs(p.y - (r[1].y + r[2].y) / 2) < 1e-9 && pointAt(r, 1e9).y === 1066);
}

// ---- damage to the base, an empty defence
{
    const { logic, events } = start();
    logic.send({ type: 'START_WAVE' });
    finishWave(logic);
    check('no towers: all 4 get through, base 6, wave over', ctx(logic).base === 6 && ctx(logic).enemies.length === 0 && tag(logic) === 'ready' && events.filter((e) => e.type === 'leaked').length === 4);
    check('each one leaves the field', ctx(logic).running === null && ctx(logic).enemies.length === 0);
    check('the wave end is announced', events.some((e) => e.type === 'waveCleared'));
    const t = ctx(logic).time;
    ticks(logic, 10);
    check('ticks do nothing between waves', ctx(logic).time === t);
}

// ---- rewards, targeting, slow
{
    const { logic, events } = start();
    buy(logic, 'bolt', 0);
    logic.send({ type: 'START_WAVE' });
    let guard = 0;
    while (!events.some((e) => e.type === 'killed') && guard++ < 2000) ticks(logic, 1);
    const kills = events.filter((e) => e.type === 'killed') as { id: number; reward: number }[];
    check('a destroyed enemy gives 15 supplies once', kills.length === 1 && kills[0].reward === 15 && ctx(logic).supplies === 75, `${ctx(logic).supplies}`);
    const id = kills[0].id;
    ticks(logic, 40);
    check('… and not again', events.filter((e) => e.type === 'killed' && (e as { id: number }).id === id).length === 1 && !ctx(logic).enemies.some((e) => e.id === id));
    const shots = events.filter((e) => e.type === 'shot') as { enemy: number }[];
    check('a fast enemy takes 2 hits of 20', shots.filter((s) => s.enemy === id).length === 2);
}
{
    // targeting: furthest along the route in reach; tie → lower id
    const base = createContext({ rules: LAUREL_RULES });
    const mk = (id: number, dist: number) => ({ id, kind: 'scout', hp: 40, dist, slowMs: 0, slowBy: 0 });
    // pad 2 (298, 390) sits inside the first bend; two enemies on the stretch it reaches, one at the gate (too far)
    const [from, to] = inReach(2, 145);
    const a = mk(1, from + (to - from) * 0.3);
    const b = mk(2, from + (to - from) * 0.6); // further along, still in reach
    const far = mk(3, 0); // at the gate: out of reach
    const t = chooseTarget({ ...base, enemies: [a, far, b] }, 2, 145);
    check('picks the enemy furthest along the route within reach', t?.id === 2 && chooseTarget({ ...base, enemies: [far] }, 2, 145) === null, `${t?.id} (stretch ${from}–${to})`);
    const tie = chooseTarget({ ...base, enemies: [mk(9, a.dist), mk(4, a.dist)] }, 2, 145);
    check('on a tie the older enemy (lower id)', tie?.id === 4);
}
{
    // slow: 35 % for 1.5 s, renewed by a new hit, expires
    const rules: TowerDefenseRules = { ...LAUREL_RULES, startSupplies: 1000 };
    let c = createContext({ rules });
    c = build({ ...c, selected: 'pulse' }, 2).context;
    const [from, to] = inReach(2, 135);
    c = { ...c, wave: 1, running: { queue: [], nextInMs: 99999 }, enemies: [{ id: 1, kind: 'heavy', hp: 90, dist: from + (to - from) * 0.2, slowMs: 0, slowBy: 0 }] };
    let step = tick(c);
    c = step.context;
    const hit = c.enemies[0];
    check('a ballista hit does 12 and slows 1.5 s', hit.hp === 78 && hit.slowMs === 1500 && hit.slowBy === 0.35 && step.events.some((e) => e.type === 'shot'));
    step = tick(c);
    c = step.context;
    const moved = c.enemies[0].dist - hit.dist;
    check('slowed: 65 % of 56 units a second', Math.abs(moved - 56 * 0.65 * 0.05) < 1e-9 && c.enemies[0].slowMs === 1450, `${moved}`);
    // the ballista shoots every 0.9 s = 18 steps; the second hit renews the time
    for (let i = 0; i < 16; i++) c = tick(c).context;
    const before = c.enemies[0].slowMs;
    c = tick(c).context;
    check('a new hit renews the time', c.enemies[0].slowMs === 1500 && before < 1500, `${before} → ${c.enemies[0].slowMs}`);
    // without more hits the slow runs out: remove the tower
    c = { ...c, towers: [], enemies: c.enemies.map((e) => ({ ...e, slowMs: 100 })) };
    const d0 = c.enemies[0].dist;
    c = tick(c).context;
    c = tick(c).context;
    const d1 = c.enemies[0].dist;
    c = tick(c).context;
    const d2 = c.enemies[0].dist;
    check('the slow wears off', Math.abs(d1 - d0 - 2 * 56 * 0.65 * 0.05) < 1e-9 && Math.abs(d2 - d1 - 56 * 0.05) < 1e-9 && c.enemies[0].slowMs === 0);
}

// ---- pause
{
    const { logic } = start();
    buy(logic, 'bolt', 0);
    logic.send({ type: 'START_WAVE' });
    ticks(logic, 60);
    const before = JSON.stringify(ctx(logic).enemies) + ctx(logic).supplies + JSON.stringify(ctx(logic).towers) + JSON.stringify(ctx(logic).running);
    logic.send({ type: 'PAUSE' });
    ticks(logic, 100);
    const after = JSON.stringify(ctx(logic).enemies) + ctx(logic).supplies + JSON.stringify(ctx(logic).towers) + JSON.stringify(ctx(logic).running);
    check('pause keeps positions, timers and resources', tag(logic) === 'paused' && before === after);
    logic.send({ type: 'BUILD', pad: 3 });
    check('no building while paused', ctx(logic).towers.length === 1);
    logic.send({ type: 'RESUME' });
    check('resume goes back to the wave', tag(logic) === 'wave');
    const t = ctx(logic).time;
    ticks(logic, 5);
    check('… and it runs on', ctx(logic).time === t + 250);
    const ready = start().logic;
    ready.send({ type: 'PAUSE' });
    ready.send({ type: 'RESUME' });
    check('pause between waves returns to ready', tag(ready) === 'ready');
}

// ---- building during a wave
{
    const { logic } = start();
    logic.send({ type: 'START_WAVE' });
    ticks(logic, 10);
    buy(logic, 'bolt', 4);
    check('building during a wave works', ctx(logic).towers.length === 1 && ctx(logic).supplies === 60 && tag(logic) === 'wave');
}

// ---- victory
{
    const { logic, events } = start(rich);
    for (let pad = 0; pad < LAUREL_RULES.pads.length; pad++) buy(logic, 'bolt', pad);
    for (let w = 1; w <= 5; w++) {
        check(`wave ${w}: can start`, tag(logic) === 'ready' && logic.can({ type: 'START_WAVE' }));
        logic.send({ type: 'START_WAVE' });
        finishWave(logic);
    }
    check('last wave cleared with base above 0: victory', tag(logic) === 'won' && ctx(logic).base > 0 && ctx(logic).outcome === 'won' && events.some((e) => e.type === 'won'), `base ${ctx(logic).base}`);
    check('nothing runs after the end', !logic.can({ type: 'START_WAVE' }) && (ticks(logic, 5), ctx(logic).time > 0));
    logic.send({ type: 'RESTART' });
    const c = ctx(logic);
    check('restart: start values, empty pads, wave 0', tag(logic) === 'ready' && c.base === 10 && c.supplies === 100000 && c.towers.length === 0 && c.wave === 0 && c.enemies.length === 0 && c.outcome === null && c.time === 0);
}

// ---- defeat
{
    const { logic, events } = start();
    logic.send({ type: 'START_WAVE' });
    finishWave(logic);
    logic.send({ type: 'START_WAVE' });
    finishWave(logic);
    check('base 0: defeat', tag(logic) === 'lost' && ctx(logic).base === 0 && events.some((e) => e.type === 'lost') && !events.some((e) => e.type === 'won'), `base ${ctx(logic).base}`);
    logic.send({ type: 'PAUSE' });
    check('no pause after the end', tag(logic) === 'lost');
    buy(logic, 'bolt', 0);
    check('no building after the end', ctx(logic).towers.length === 0);
    logic.send({ type: 'RESTART' });
    check('restart after a defeat', tag(logic) === 'ready' && ctx(logic).base === 10 && ctx(logic).supplies === 120 && ctx(logic).wave === 0);
}

// ---- the same input gives the same game
{
    const run = () => {
        const { logic } = start();
        buy(logic, 'bolt', 0);
        buy(logic, 'bolt', 2);
        logic.send({ type: 'START_WAVE' });
        finishWave(logic);
        return JSON.stringify([ctx(logic).base, ctx(logic).supplies, ctx(logic).time]);
    };
    check('deterministic: two runs, same result', run() === run(), run());
}

console.log(failures ? `✗ ${failures} check(s) failed` : '✓ all laurel-pass checks passed');
process.exit(failures ? 1 : 0);
