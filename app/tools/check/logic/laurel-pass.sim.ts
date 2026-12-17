/** „Лавровият проход“ (tower defense) logic: building, funds, the route, targeting, slowing, rewards, the base, garrisons and capture, breakers, builders (repair, upgrade), reinforcements, pulling down, pause, win, loss, restart. Run with `node tools/check/logic.mjs laurel-pass`. */
import { verges } from '../../../src/game/laurel-pass/road';
import { currents } from '../../../src/game/laurel-pass/water';
import { battlefield } from '../../../src/game/laurel-pass/viewport';
import { LAUREL_RULES, LAUREL_STAGES, stageRules, waveOf } from '../../../src/game/laurel-pass/config';
import { TowerDefenseLogic, buildFacility, reserveSoldiers, inRange, freeBuilders, orderProblem, startWave, build, chooseTarget, crewRoute, createContext, enemyPoint, order, pointAt, refundOf, routeLength, sell, select, tick, type Enemy, type Step, type TowerDefenseContext, type TowerDefenseEmitted, type TowerDefenseRules } from '../../../src/game/tower-defense';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

function start(rules: TowerDefenseRules = LAUREL_RULES) {
    const logic = new TowerDefenseLogic();
    const events: TowerDefenseEmitted[] = [];
    for (const type of ['started', 'selected', 'built', 'denied', 'sold', 'ordered', 'waveStarted', 'shot', 'volley', 'killed', 'thrown', 'fired', 'smashed', 'captured', 'destroyed', 'unitLost', 'recalled', 'reinforced', 'repaired', 'upgraded', 'leaked', 'waveCleared', 'won', 'lost'] as const) logic.on$(type).subscribe((e) => events.push(e));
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
        const near = inRange(LAUREL_RULES, p, at, radius);
        if (near && from < 0) from = d;
        if (!near && from >= 0) return [from, d - 1];
    }
    return [from, length];
}

for (const view of ['portrait', 'wide'] as const) {
    const { width, height } = currents[view];
    const road = verges[view];
    check(view + ' road edges stay distinct and inside the painting', road.length > 1 &&
        road.every(([x, y, u, v]) => Math.hypot(x - u, y - v) > 10 &&
            x >= 0 && x <= width && u >= 0 && u <= width && y >= 0 && y <= height && v >= 0 && v <= height));
}

{
    const { logic } = start();
    buy(logic, 'bolt', 2);
    for (const [w, h] of [[390, 844], [844, 390], [768, 1024]]) {
        const view = battlefield(w, h, w > h);
        logic.send({ type: 'PROJECT_REACH', project: view.reachPlane });
        const rules = ctx(logic).rules;
        const pad = rules.pads[2], centre = view.project(pad);
        const radius = rules.towers.bolt.radius;
        const rx = radius * rules.reachWidth! * view.reachScale;
        const ry = rx * rules.reachDepth!;
        check('range matches the displayed ellipse at ' + w, rules.route.every(at => {
            const q = view.project(at);
            return inRange(rules, pad, at, radius) === (Math.hypot((q.x - centre.x) / rx, (q.y - centre.y) / ry) <= 1);
        }) && ctx(logic).towers.length === 1);
    }
    logic.destroy();
}

// Flow strips interpolate along one axis and must stay inside the corresponding board.
for (const [view, { width, height, channels, pools }] of Object.entries(currents)) {
    check(view + ' has falls, splash zones and a current on the right', channels.some(c => c.fall) && pools.length > 0 &&
        channels.some(c => !c.vertical && c.banks.some(([x]) => x > width * 0.8)));
    const eddies = pools.filter(([, , , kind]) => kind === 'eddy');
    check(view + ' has one bridge eddy on the map and two separate waterfalls',
        eddies.length === 1 && pools.filter(([, , , kind]) => kind === 'waterfall').length === 2 &&
        eddies.every(([x, y, radius]) => radius > 0 && x > radius && x + radius < width && y > radius * 0.53 && y + radius * 0.53 < height));
    check(view + ' water sections are ordered and within the picture', channels.every(({ vertical, banks, speed }) =>
        speed > 0 && banks.length >= 2 && banks.every(([d, l, r], i) => d >= 0 && d <= (vertical ? height : width) &&
            (!i || d > banks[i - 1][0]) && l >= 0 && l < r && r <= (vertical ? width : height))));
}

// ---- the data
{
    const r = LAUREL_RULES;
    const last = r.route[r.route.length - 1];
    check('route from the gate (122,150) to the wall (302,800)', r.route.length === 32 && r.route[0].x === 122 && r.route[0].y === 150 && last.x === 302 && last.y === 800);
    check('both village sites behind the wall', r.village?.sites.length === 2 && r.village.sites.every(p => p.y > last.y + 60));
    check('seven pads, each off the road and on the map', r.pads.length === 7 && r.pads.every((p) => offRoute(p) > 60 && p.x > 40 && p.x < 560 && p.y > 150 && p.y < 1000), r.pads.map((p) => Math.round(offRoute(p))).join());
    check('every pad reaches the road', r.pads.every((_, i) => inReach(i, 135)[0] >= 0));
    const counts = r.waves.map((w) => w.enemies.length).join();
    const breakers = r.waves.map((w) => w.enemies.filter((k) => k === 'breaker').length).join();
    check('waves of 4, 6, 9, 12, 16 enemies (0, 0, 1, 2, 3 breakers), 0.8 s apart', counts === '4,6,9,12,16' && breakers === '0,0,1,2,3' && r.waves.every((w) => w.spacingMs === 800), `${counts} / ${breakers}`);
    check('wave 1 all fast; from wave 2 every third warrior heavy; breakers in the middle of the column', r.waves[0].enemies.every((k) => k === 'scout') && r.waves[1].enemies.join() === 'scout,scout,heavy,scout,scout,heavy' && r.waves[2].enemies.join() === 'scout,scout,heavy,scout,breaker,scout,heavy,scout,scout' && r.waves[4].enemies.filter((k) => k === 'heavy').length === 4);
    check('numbers: fast 40 hp 90/s; heavy 90 hp 56/s; reward 15', r.enemies.scout.hp === 40 && r.enemies.scout.speed === 90 && r.enemies.heavy.hp === 90 && r.enemies.heavy.speed === 56 && r.enemies.scout.reward === 15 && r.enemies.heavy.reward === 15);
    check('throws: fast 3 / 1.8 s, heavy 6 / 2 s, reach 95; breaker 140 hp 50/s, 12 a blow / 1 s, looks 160 around, reward 30', r.enemies.scout.attack?.damage === 3 && r.enemies.scout.attack.intervalMs === 1800 && r.enemies.heavy.attack?.damage === 6 && r.enemies.heavy.attack.intervalMs === 2000 && r.enemies.heavy.attack.radius === 95 && r.enemies.breaker.hp === 140 && r.enemies.breaker.speed === 50 && r.enemies.breaker.breaker?.damage === 12 && r.enemies.breaker.breaker.seek === 160 && r.enemies.breaker.reward === 30 && !r.enemies.breaker.attack);
    check('the chief: 450 hp, 38/s, reward 150, throws 20 / 1.2 s at 115', r.enemies.chief.hp === 450 && r.enemies.chief.speed === 38 && r.enemies.chief.reward === 150 && r.enemies.chief.attack?.damage === 20 && r.enemies.chief.attack.radius === 115);
    check('towers: 60 / 20 dmg / 0.6 s / 145; 80 / 12 / 0.9 s / 135 / slow 35 % 1.5 s', r.towers.bolt.cost === 60 && r.towers.bolt.damage === 20 && r.towers.bolt.intervalMs === 600 && r.towers.bolt.radius === 145 && r.towers.pulse.cost === 80 && r.towers.pulse.damage === 12 && r.towers.pulse.intervalMs === 900 && r.towers.pulse.radius === 135 && r.towers.pulse.slow?.amount === 0.35 && r.towers.pulse.slow?.durationMs === 1500);
    check('towers: building 100 / 120, 4 soldiers; two upgrades each (70 → 100; 80 → 110), stronger every level', r.towers.bolt.hp === 100 && r.towers.pulse.hp === 120 && r.towers.bolt.troops === 4 && r.towers.bolt.upgrades?.map((u) => u.cost).join() === '70,100' && r.towers.pulse.upgrades?.map((u) => u.cost).join() === '80,110' && Object.values(r.towers).every((t) => [t, ...(t.upgrades ?? [])].every((l, i, all) => i === 0 || (l.damage > all[i - 1].damage && l.radius > all[i - 1].radius && (l.hp ?? 0) > (all[i - 1].hp ?? 0) && (l.troops ?? 0) > (all[i - 1].troops ?? 0)))));
    const crew = r.crew!;
    check('crew: camp in the village off the road, 100/s, soldier 10 hp, builder 20, squad of 3 for 30, repair 20 (25/s), upgrade 4 s, half back', offRoute(crew.camp) > 100 && crew.speed === 100 && crew.soldierHp === 10 && crew.builderHp === 20 && crew.squad.soldiers === 3 && crew.squad.cost === 30 && crew.repair.cost === 20 && crew.repair.perSecond === 25 && crew.upgradeMs === 4000 && r.refund === 0.5, `camp ${Math.round(offRoute(crew.camp))} off the road`);
    check('route ends at the gate', Math.round(routeLength(r.route)) === 1360, `${Math.round(routeLength(r.route))}`);
}

// ---- the levels
{
    const s = LAUREL_STAGES;
    const total = (i: number) => stageRules(LAUREL_RULES, s[i]).waves.reduce((n, w) => n + w.enemies.length, 0);
    check('five levels; the first is the game as it was (its waves are LAUREL_RULES)', s.length === 5 && JSON.stringify(stageRules(LAUREL_RULES, s[0]).waves) === JSON.stringify(LAUREL_RULES.waves) && stageRules(LAUREL_RULES, s[0]).startSupplies === 120);
    check('every level has more Celts, tougher, with more supplies', s.every((_, i) => i === 0 || (total(i) > total(i - 1) && s[i].toughness > s[i - 1].toughness && s[i].startSupplies > s[i - 1].startSupplies)), s.map((_, i) => total(i)).join());
    const last = stageRules(LAUREL_RULES, s[4]);
    check('the chief walks last in the last wave of the last level, nowhere else', last.waves.at(-1)!.enemies.at(-1) === 'chief' && s.every((st, i) => st.counts.every((_, w) => waveOf(st, w + 1).filter((k) => k === 'chief').length === (i === 4 && w === st.counts.length - 1 ? 1 : 0))));
    const second = stageRules(LAUREL_RULES, s[1]);
    check('a level makes the Celts tougher and pay as much more; the map, towers and crew stay', second.enemies.scout.hp === Math.round(40 * s[1].toughness) && second.enemies.heavy.reward === Math.round(15 * s[1].toughness) && second.pads === LAUREL_RULES.pads && second.towers === LAUREL_RULES.towers && second.crew === LAUREL_RULES.crew);
    check('every level has a line before its first wave and its name', s.every((st) => st.name.length > 0 && st.talk.length === st.counts.length && st.talk[0].length > 0));
    // the chief stays at the gate
    let c = createContext({ rules: last });
    const end = routeLength(last.route);
    c = { ...c, wave: 1, running: { queue: [], nextInMs: 1e9 }, enemies: [{ id: 1, kind: 'chief', hp: 1e9, dist: end - 1, slowMs: 0, slowBy: 0, cooldownMs: 0, away: null }] };
    const step = tick(c);
    check('the chief stays and attacks the gate', step.context.base === LAUREL_RULES.startBase - 20 && step.events.some((e) => e.type === 'gateHit') && !!step.context.enemies[0].besieging);
}

// The two green sites share the budget, but cannot take towers or overwrite a building.
{
    const { logic } = start();
    const site = LAUREL_RULES.pads.length;
    const construct = (pad: number, kind: string) => logic.send({ type: 'FACILITY', pad, kind });
    construct(0, 'farm');
    construct(site, 'bolt');
    buy(logic, 'bolt', site);
    check('separate building menus', ctx(logic).supplies === 120 && !ctx(logic).towers.length);
    construct(site, 'farm');
    construct(site, 'hospital');
    construct(site + 1, 'barracks');
    check('both green sites, no overwrite', ctx(logic).supplies === 20 && ctx(logic).facilities[site] === 'farm');
    logic.send({ type: 'START_WAVE' });
    check('barracks increase reserves from 18 to 27 without a wave payout', ctx(logic).supplies === 20 && reserveSoldiers(ctx(logic)) === 27);
    logic.send({ type: 'SELL', pad: site });
    check('sale frees site and refunds half', !ctx(logic).facilities[site] && ctx(logic).supplies === 40);
    logic.send({ type: 'RESTART' });
    check('restart clears buildings', !Object.keys(ctx(logic).facilities).length);
    buy(logic, 'bolt', 0);
    construct(site, 'hospital');
    construct(site + 1, 'farm');
    const before = ctx(logic);
    const result = startWave({ ...before, towers: before.towers.map(t => ({ ...t, guard: 27 })) });
    check('hospital does not heal wounds on wave start, funds prevent a second purchase', result.context.towers[0].guard === 27 && result.context.supplies === 10);
    logic.destroy();
}

// ---- building and funds
{
    const { logic, events } = start();
    check('start: base 100, supplies 120, ready, no towers', ctx(logic).base === 100 && ctx(logic).supplies === 120 && tag(logic) === 'ready' && ctx(logic).towers.length === 0);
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

// ---- the wave: start, movement along the route, simultaneous launches
{
    const { logic } = start();
    check('before the wave: can start, TICK does nothing', logic.can({ type: 'START_WAVE' }) && (ticks(logic, 5), ctx(logic).time === 0));
    logic.send({ type: 'START_WAVE' });
    check('wave 1 started: 1 wave, 4 enemies waiting', tag(logic) === 'wave' && ctx(logic).wave === 1 && ctx(logic).running?.queue.length === 4);
    check('can start another wave immediately', logic.can({ type: 'START_WAVE' }));
    ticks(logic, 1);
    check('first enemy comes out at once (step 50 ms)', ctx(logic).enemies.length === 1 && ctx(logic).time === 50);
    ticks(logic, 16);
    check('one more every 0.8 s', ctx(logic).enemies.length === 2, `${ctx(logic).enemies.length} after ${ctx(logic).time} ms`);
    let worst = 0;
    for (let i = 0; i < 185; i++) {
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
    check('pointAt walks the corners', pointAt(r, 0).y === 150 && Math.abs(p.x - (r[1].x + r[2].x) / 2) < 1e-9 && Math.abs(p.y - (r[1].y + r[2].y) / 2) < 1e-9 && pointAt(r, 1e9).y === 800);
}

// ---- damage to the base, an empty defence
{
    const { logic, events } = start();
    logic.send({ type: 'START_WAVE' });
    finishWave(logic);
    check('all four fall to the defenders', ctx(logic).base > 0 && events.filter((e) => e.type === 'killed').length === 4 && !events.some((e) => e.type === 'leaked'));
    check('each one leaves the field', ctx(logic).running === null && ctx(logic).enemies.length === 0);
    check('the wave end is announced', events.some((e) => e.type === 'waveCleared'));
    check('after a wave the next one counts down 30 s', ctx(logic).nextWaveInMs === 30000 && LAUREL_RULES.waveBreakMs === 30000);
    ticks(logic, 10);
    check('… the countdown runs between waves (TICK in ready)', ctx(logic).nextWaveInMs === 29500 && tag(logic) === 'ready');
    logic.send({ type: 'PAUSE' });
    ticks(logic, 100);
    check('… and stops while paused', ctx(logic).nextWaveInMs === 29500);
    logic.send({ type: 'RESUME' });
    ticks(logic, 589);
    check('… one step before the end it still waits', tag(logic) === 'ready' && ctx(logic).nextWaveInMs === 50 && ctx(logic).wave === 1);
    ticks(logic, 1);
    const auto = events.filter((e) => e.type === 'waveStarted').at(-1) as { wave: number; auto: boolean } | undefined;
    check('at 0 the next wave starts by itself', tag(logic) === 'wave' && ctx(logic).wave === 2 && ctx(logic).nextWaveInMs === null && auto?.wave === 2 && auto.auto === true);
}
{
    // the player may start the next wave before the countdown ends; before the first wave nothing counts down
    const { logic, events } = start();
    check('before the first wave: no countdown', ctx(logic).nextWaveInMs === null);
    logic.send({ type: 'START_WAVE' });
    check('a wave the player starts is not „auto“', (events.filter((e) => e.type === 'waveStarted').at(-1) as { auto: boolean }).auto === false);
    finishWave(logic);
    ticks(logic, 100);
    logic.send({ type: 'START_WAVE' });
    check('starting it early ends the countdown', tag(logic) === 'wave' && ctx(logic).wave === 2 && ctx(logic).nextWaveInMs === null);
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
    c = build({ ...c, selected: 'pulse' }, 0).context;
    const [from, to] = inReach(0, 135);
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

// ---- garrisons, breakers, builders, reinforcements, pulling down (pure rules on hand-made states)
const crewRules = LAUREL_RULES.crew!;
/** Run steps until `until` sees one of its events (or `max` steps); returns the state, all events and the steps taken. */
function runUntil(c: TowerDefenseContext, until: (e: TowerDefenseEmitted) => boolean, max = 2000) {
    const all: TowerDefenseEmitted[] = [];
    for (let i = 1; i <= max; i++) {
        const step: Step = tick(c);
        c = step.context;
        all.push(...step.events);
        if (step.events.some(until)) return { c, all, steps: i };
    }
    return { c, all, steps: -1 };
}
/** The point of the road nearest to a pad (its distance along the route and how far it is). */
function nearestRoad(pad: number): { dist: number; gap: number } {
    const p = LAUREL_RULES.pads[pad];
    let best = { dist: 0, gap: Infinity };
    for (let d = 0; d <= routeLength(LAUREL_RULES.route); d += 0.5) {
        const at = pointAt(LAUREL_RULES.route, d);
        const gap = Math.hypot(at.x - p.x, at.y - p.y);
        if (gap < best.gap) best = { dist: d, gap };
    }
    return best;
}
/** A copy of the rules whose enemy `kind` stands still and does not die (hp huge), with changes. */
function standing(kind: string, change: Partial<TowerDefenseRules['enemies'][string]> = {}): TowerDefenseRules {
    return { ...LAUREL_RULES, startSupplies: 10000, enemies: { ...LAUREL_RULES.enemies, [kind]: { ...LAUREL_RULES.enemies[kind], speed: 0, hp: 1e9, ...change } } };
}
const foe = (id: number, kind: string, dist: number): Enemy => ({ id, kind, hp: 1e9, dist, slowMs: 0, slowBy: 0, cooldownMs: 0, away: null });
const withTower = (rules: TowerDefenseRules, kind: string, pad: number): TowerDefenseContext => build(select(createContext({ rules }), kind).context, pad).context;
const inWave = (c: TowerDefenseContext, enemies: Enemy[]): TowerDefenseContext => ({ ...c, wave: 1, running: { queue: [], nextInMs: 1e9 }, enemies });
const PAD = 2;
const villagePad = LAUREL_RULES.pads.length;
const facility = (c: TowerDefenseContext, kind: string) => buildFacility(c, villagePad, kind).context;
const smith = (c: TowerDefenseContext) => facility({ ...c, supplies: c.supplies + 40 }, 'forge');
{
    const c = withTower(standing('scout'), 'bolt', PAD);
    const damaged = { ...c, towers: [{ ...c.towers[0], hp: 20 }] };
    check('no repairs before a forge', orderProblem(damaged, PAD, 'repair') === 'noForge');
    let smithy = facility(damaged, 'forge');
    for (const speed of [25, 37.5, 50]) {
        const job = order(smithy, PAD, 'repair').context;
        const step = tick({ ...job, units: [{ ...job.units[0], working: true }] });
        check('forge repairs at ' + speed, step.context.towers[0].hp === 20 + speed * 0.05);
        check('active repair keeps forge open', sell(job, villagePad).events[0].type === 'denied');
        smithy = order(smithy, villagePad, 'upgrade').context;
    }
    const sale = sell(smithy, villagePad).context;
    check('max III, sale refunds half the total and locks repairs', smithy.facilityLevels[villagePad] === 3 && sale.supplies === c.supplies - 80 && orderProblem(sale, PAD, 'repair') === 'noForge');
    let camp = facility({ ...c, towers: [{ ...c.towers[0], owner: 'enemy' }] }, 'barracks');
    for (const expected of [5, 4, 5, 4, 5, 4]) {
        camp = order(camp, PAD, 'reinforce').context;
        check('barracks carry over fractional recruits', camp.units.at(-1)?.hp === expected * 10);
    }
    const clinic = facility(withTower(standing('scout', { attack: { damage: 20, radius: 900, intervalMs: 200 } }), 'bolt', PAD), 'hospital');
    const wounded = tick(inWave(clinic, [foe(1, 'scout', 1)])).context;
    check('hospital returns one of two casualties to reserve', wounded.recovered === 1 && wounded.towers[0].guard === 20);
    const veterans = order({ ...wounded, squads: 0 }, PAD, 'reinforce').context;
    check('a single veteran can be deployed', veterans.recovered === 0 && veterans.units[0].hp === 10);
    let farm = facility(withTower(standing('scout'), 'bolt', 1), 'farm');
    const balance = farm.supplies;
    for (let i = 0; i < 2; i++) farm = tick(inWave({ ...farm, towers: [{ ...farm.towers[0], cooldownMs: 0 }] }, [{ ...foe(1, 'scout', 100), hp: 1 }])).context;
    check('farm carries fractions between rewards', farm.supplies === balance + 45);
    const upgrade = (state: TowerDefenseContext) => order(state, villagePad, 'upgrade').context;
    const recruits = facility(c, 'barracks');
    check('upgraded barracks increase reserves', reserveSoldiers(upgrade(recruits)) === 32 && reserveSoldiers(upgrade(upgrade(recruits))) === 36);
    check('insufficient funds preserve the building and level', upgrade({ ...recruits, supplies: 0 }).facilityLevels[villagePad] === 1);
    const road = order({ ...upgrade(upgrade(clinic)), towers: [{ ...clinic.towers[0], guard: 10 }] }, PAD, 'reinforce').context;
    const hit = tick(inWave(road, [foe(1, 'scout', 1)])).context;
    check('hospital III recovers casualties from moving squads', hit.recovered === 2 && hit.units[0]?.hp === 10);
    const harvest = upgrade(upgrade(farm));
    const win = tick(inWave({ ...harvest, towers: [{ ...harvest.towers[0], cooldownMs: 0 }] }, [{ ...foe(1, 'scout', 100), hp: 1 }])).context;
    check('farm III doubles a reward', win.supplies === harvest.supplies + 30);
    check('sale removes farm bonus and level', !sell(harvest, villagePad).context.facilityLevels[villagePad]);
}
const travel = (pad: number) => Math.ceil((routeLength(crewRoute(LAUREL_RULES, pad)) - crewRules.reach) / (crewRules.speed * 0.05) - 1e-9);

{
    const c = inWave(withTower(LAUREL_RULES, 'bolt', 1), [{ ...foe(1, 'scout', 450), hp: 40 }]);
    const sent = order(c, 1, 'reinforce').context;
    check('during a wave a full tower can send a road patrol', sent.units.length === 1 && sent.supplies === 30);
    const joined = runUntil(sent, (e) => e.type === 'volley');
    const attack = joined.all.find((e) => e.type === 'volley');
    check('first volley comes from the winding road, at range', attack?.type === 'volley' && !attack.melee && Math.hypot(attack.from.x - attack.to.x, attack.from.y - attack.to.y) <= 128 && joined.c.enemies[0]?.hp === 31);
    const clash = runUntil(joined.c, (e) => e.type === 'volley' && e.melee);
    check('opponents stop and fight at contact', clash.steps > 0 && clash.c.enemies.length === 1 && tick(clash.c).context.enemies[0]?.dist === clash.c.enemies[0].dist && tick(clash.c).context.units[0].travelled === clash.c.units[0].travelled);
    const win = runUntil(clash.c, (e) => e.type === 'waveCleared');
    check('squad kill awards supplies once and ends the wave', win.c.supplies === 45 && win.all.filter((e) => e.type === 'killed').length === 1 && win.all.some((e) => e.type === 'thrown' && e.melee));
    check('survivors continue to the tower when the road clears', runUntil(win.c, (e) => e.type === 'reinforced').steps > 0);
    const path = crewRoute(LAUREL_RULES, 1);
    check('the patrol follows the road from the village past the bends', path[1] === LAUREL_RULES.route[28] && path[10] === LAUREL_RULES.route[19] && path.at(-1) === LAUREL_RULES.pads[1]);
}

{
    // a new tower: level 1, whole, full garrison
    const c = withTower(LAUREL_RULES, 'bolt', PAD);
    const t = c.towers[0];
    check('a built tower: level 1, building 100, 4 soldiers (40), ours, paid 60', t.level === 1 && t.hp === 100 && t.guard === 40 && t.owner === 'player' && t.paid === 60);
}
{
    // the Celts throw at the garrison; with nobody left they take the tower, which then is silent
    const road = nearestRoad(PAD);
    let c = inWave(withTower(standing('scout'), 'bolt', PAD), [foe(1, 'scout', road.dist)]);
    const first = tick(c);
    check('a Celt in reach throws at the garrison: −3', first.events.some((e) => e.type === 'thrown' && e.target === 'tower') && first.context.towers[0].guard === 37, `road ${road.gap.toFixed(0)} from the pad`);
    const run = runUntil(c, (e) => e.type === 'captured', 3000);
    c = run.c;
    check('14 throws, 1.8 s apart: the last soldier falls, the tower is theirs', run.steps === 1 + 13 * 36 && c.towers[0].owner === 'enemy' && c.towers[0].guard === 0 && run.all.filter((e) => e.type === 'thrown').length === 14, `${run.steps} steps`);
    const after = runUntil(c, () => false, 100);
    check('a taken tower does not shoot at the Celts, and they leave it alone', !after.all.some((e) => e.type === 'shot' || e.type === 'thrown'));
    check('nothing to pull down or repair in a taken tower; building there is refused', sell(c, PAD).events[0].type === 'denied' && order(c, PAD, 'repair').events[0].type === 'denied' && order(c, PAD, 'upgrade').events[0].type === 'denied' && build(select(c, 'bolt').context, PAD).events[0].type === 'denied');
    // a squad takes it back
    let r = { ...c, running: null, enemies: [] as Enemy[] };
    const sent = order(r, PAD, 'reinforce');
    r = sent.context;
    check('reinforcements for a taken tower: 30, a squad of 3 sets out from the camp', sent.events[0].type === 'ordered' && r.supplies === c.supplies - 30 && r.units.length === 1 && r.units[0].kind === 'squad' && r.units[0].hp === 30 && r.units[0].at.x === crewRules.camp.x);
    check('to take a tower back several squads may go at once', order(r, PAD, 'reinforce').events[0].type === 'ordered');
    const back = runUntil(r, (e) => e.type === 'reinforced');
    const tw = back.c.towers[0];
    const fired = back.all.filter((e) => e.type === 'fired');
    check('the taken tower shoots at the squad in its reach: half its damage (10), every 0.6 s', fired.length >= 1 && fired.every((e) => e.type === 'fired' && e.pad === PAD && !e.killed), `${fired.length} shots`);
    check('the squad walks there at 100/s and takes the tower back with the soldiers left', back.steps === travel(PAD) && tw.owner === 'player' && tw.guard === 30 - 10 * fired.length && back.c.units.length === 0 && back.all.some((e) => e.type === 'reinforced' && e.retaken), `${back.steps} steps, expected ${travel(PAD)}; garrison ${tw.guard}`);
    const more = order(back.c, PAD, 'reinforce').context;
    check('to an own tower one squad at a time', (order(more, PAD, 'reinforce').events[0] as { reason?: string }).reason === 'busy');
    const full = runUntil(more, (e) => e.type === 'reinforced');
    check('more reinforcements top the garrison up to its 4 soldiers; an own tower does not fire at them', full.c.towers[0].guard === 40 && full.c.towers[0].owner === 'player' && !full.all.some((e) => e.type === 'fired'));
    check('a full garrison needs none', (order({ ...back.c, towers: [full.c.towers[0]] }, PAD, 'reinforce').events[0] as { reason?: string }).reason === 'full');
}
{
    // upgrades: a builder walks, works 4 s, the tower gets the next level
    let c = withTower(LAUREL_RULES, 'bolt', PAD);
    const poor = order({ ...c, supplies: 50 }, PAD, 'upgrade').events[0] as { reason?: string; need?: number };
    check('upgrade without the supplies: refused, says it needs 70', poor.reason === 'funds' && poor.need === 70);
    c = { ...c, supplies: 1000 };
    c = order(c, PAD, 'upgrade').context;
    check('upgrade ordered: −70, a builder sets out', c.supplies === 930 && c.units[0]?.kind === 'builder' && c.units[0].hp === 20);
    check('one builder per tower at a time', (order(c, PAD, 'repair').events[0] as { reason?: string }).reason === 'busy');
    const up = runUntil(c, (e) => e.type === 'upgraded');
    const t = up.c.towers[0];
    check('the builder works 4 s at the tower, then level 2: building 140, 6 soldiers', up.steps === travel(PAD) + 79 && t.level === 2 && t.hp === 140 && t.guard === 60 && t.paid === 130 && up.c.units.length === 0, `${up.steps} steps, expected ${travel(PAD) + 79}`);
    check('pulling it down now gives back half of 60 + 70', refundOf(up.c.rules, t) === 65);
    const three = runUntil(order(up.c, PAD, 'upgrade').context, (e) => e.type === 'upgraded').c;
    check('level 3 for 100 more; then no more levels', three.towers[0].level === 3 && three.towers[0].guard === 80 && (order(three, PAD, 'upgrade').events[0] as { reason?: string }).reason === 'maxLevel');
}
{
    // repair: 25 a second until whole
    let c = withTower(LAUREL_RULES, 'bolt', PAD);
    check('a whole building needs no repair', (order(c, PAD, 'repair').events[0] as { reason?: string }).reason === 'full');
    c = { ...c, towers: [{ ...c.towers[0], hp: 40 }] };
    c = order(smith(c), PAD, 'repair').context;
    check('repair ordered: −20', c.supplies === 120 - 60 - 20);
    const done = runUntil(c, (e) => e.type === 'repaired');
    check('the builder puts back 25 a second: 60 in 2.4 s after he gets there', done.steps === travel(PAD) + 47 && done.c.towers[0].hp === 100 && done.c.units.length === 0, `${done.steps} steps`);
}
{
    // builders can be killed on the way; the Celts throw at people before garrisons
    const rules = standing('scout', { attack: { damage: 50, intervalMs: 1400, radius: 95 } });
    // pad 6 lies across the road from the camp: a Celt stands on the road where the builder crosses it
    const target = LAUREL_RULES.pads[6];
    const mid = { x: (crewRules.camp.x + target.x) / 2, y: (crewRules.camp.y + target.y) / 2 };
    let d = 0;
    let gap = Infinity;
    for (let x = 0; x <= routeLength(LAUREL_RULES.route); x += 0.5) {
        const at = pointAt(LAUREL_RULES.route, x);
        const g = Math.hypot(at.x - mid.x, at.y - mid.y);
        if (g < gap) [d, gap] = [x, g];
    }
    let c = withTower(rules, 'bolt', 6);
    c = inWave({ ...c, towers: [{ ...c.towers[0], hp: 50 }] }, [foe(1, 'scout', d)]);
    c = order(smith(c), 6, 'repair').context;
    const run = runUntil(c, (e) => e.type === 'unitLost', 200);
    check('a Celt near the path kills the builder; the repair never happens', run.steps > 0 && run.c.builders === 2 && run.c.units.length === 0 && run.c.towers[0].hp === 50 && run.all.some((e) => e.type === 'unitLost' && e.kind === 'builder' && e.job === 'repair') && !run.all.some((e) => e.type === 'repaired'), `${run.steps} steps`);
}
{
    // a taken tower shoots the builder passing by on his way to another tower
    let c = withTower({ ...LAUREL_RULES, startSupplies: 1000 }, 'bolt', 1);
    c = build(select(c, 'bolt').context, 5).context;
    c = { ...c, towers: c.towers.map((t) => (t.pad === 5 ? { ...t, owner: 'enemy' as const, guard: 0 } : { ...t, hp: 10 })) };
    const d = Math.hypot(LAUREL_RULES.pads[5].x - crewRules.camp.x, LAUREL_RULES.pads[5].y - crewRules.camp.y);
    c = order(smith(c), 1, 'repair').context;
    const run = runUntil(c, (e) => e.type === 'unitLost' || e.type === 'repaired', 600);
    const shots = run.all.filter((e) => e.type === 'fired');
    check('a taken tower shoots the builder walking by (20 hp: two shots of 10)', shots.length === 2 && run.all.some((e) => e.type === 'unitLost' && e.kind === 'builder') && !run.all.some((e) => e.type === 'repaired'), `${shots.length} shots; camp ${d.toFixed(0)} from the taken tower`);
}
{
    // breakers leave the road for a tower, break it, then go back to the road and on
    const road = nearestRoad(PAD);
    const rules = { ...standing('breaker'), enemies: { ...LAUREL_RULES.enemies, breaker: { ...LAUREL_RULES.enemies.breaker, hp: 1e9 } } };
    let c = inWave(withTower(rules, 'bolt', PAD), [foe(1, 'breaker', road.dist - 40)]);
    let step = tick(c);
    check('a breaker sees the tower and leaves the road', step.context.enemies[0].away?.phase === 'go' && step.context.enemies[0].away?.pad === PAD);
    const hit = runUntil(c, (e) => e.type === 'smashed');
    const e = hit.c.enemies[0];
    const gap = Math.hypot(e.away!.at.x - LAUREL_RULES.pads[PAD].x, e.away!.at.y - LAUREL_RULES.pads[PAD].y);
    check('… stops 36 from the pad and hits: −12', e.away?.phase === 'hit' && Math.abs(gap - 36) < 1e-6 && hit.c.towers[0].hp === 88);
    const down = runUntil(hit.c, (ev) => ev.type === 'destroyed');
    check('nine blows a second apart: the tower falls, the pad is free', down.steps === 8 * 20 && down.c.towers.length === 0 && down.all.filter((ev) => ev.type === 'smashed').length === 8 && down.c.enemies[0].away?.phase === 'back', `${down.steps} steps`);
    const leftAt = down.c.enemies[0].dist;
    let joining = down.c;
    for (let i = 0; i < 200 && joining.enemies[0].away; i++) joining = tick(joining).context;
    const back = joining.enemies[0];
    check('… and it joins the road ahead', back.away === null && back.dist >= leftAt + 65);
    step = tick({ ...c, towers: [] });
    check('no tower in reach: it stays on the road', step.context.enemies[0].away === null);
}
{
    // the tower shoots the breaker that hits it before the Celt furthest along
    const base = withTower(LAUREL_RULES, 'bolt', PAD);
    const [from, to] = inReach(PAD, 145);
    const runner = foe(1, 'scout', to - 5);
    const breaker: Enemy = { ...foe(2, 'breaker', from), away: { pad: PAD, phase: 'hit', at: { x: LAUREL_RULES.pads[PAD].x - 36, y: LAUREL_RULES.pads[PAD].y } } };
    check('a tower defends itself first: it aims at the breaker hitting it', chooseTarget({ ...base, enemies: [runner, breaker] }, PAD, 145)?.id === 2 && chooseTarget({ ...base, enemies: [runner, { ...breaker, away: null }] }, PAD, 145)?.id === 1);
}
{
    // pulling down
    const c = withTower(LAUREL_RULES, 'bolt', PAD);
    const sold = sell(c, PAD);
    check('pulling a tower down gives back half its price, the pad is free', sold.context.supplies === 60 + 30 && sold.context.towers.length === 0 && sold.events[0].type === 'sold' && (sold.events[0] as { refund: number }).refund === 30);
    check('nothing to pull down on an empty pad', (sell(c, 0).events[0] as { reason?: string }).reason === 'empty');
    const busy = order({ ...smith(c), towers: [{ ...c.towers[0], hp: 10 }] }, PAD, 'repair').context;
    const gone = sell(busy, PAD);
    check('… and the builder on his way goes home', gone.context.units.length === 0 && gone.events.some((e) => e.type === 'recalled'));
}
{
    // the machine: orders and pulling down in ready and wave, the people move between waves, nothing while paused
    const { logic, events } = start();
    buy(logic, 'bolt', PAD);
    logic.send({ type: 'SELL', pad: PAD });
    check('SELL in the machine', ctx(logic).towers.length === 0 && ctx(logic).supplies === 90 && events.some((e) => e.type === 'sold'));
    buy(logic, 'bolt', PAD);
    logic.send({ type: 'ORDER', pad: PAD, job: 'upgrade' });
    check('ORDER in the machine: 30 left, the upgrade (70) is refused', ctx(logic).supplies === 30 && ctx(logic).units.length === 0 && events.at(-1)?.type === 'denied', `${ctx(logic).supplies}`);
    logic.send({ type: 'ORDER', pad: PAD, job: 'reinforce' });
    check('… a squad for 30 is not needed (full garrison)', ctx(logic).units.length === 0 && (events.at(-1) as { reason?: string }).reason === 'full');
    const rich2 = start({ ...LAUREL_RULES, startSupplies: 1000 }).logic;
    buy(rich2, 'bolt', PAD);
    rich2.send({ type: 'ORDER', pad: PAD, job: 'upgrade' });
    const at = { ...ctx(rich2).units[0].at };
    ticks(rich2, 3);
    check('between waves the builder walks (TICK in ready)', tag(rich2) === 'ready' && ctx(rich2).units[0].at.y !== at.y && ctx(rich2).time === 150);
    rich2.send({ type: 'PAUSE' });
    const paused = JSON.stringify(ctx(rich2).units);
    ticks(rich2, 10);
    rich2.send({ type: 'ORDER', pad: PAD, job: 'repair' });
    rich2.send({ type: 'SELL', pad: PAD });
    check('paused: nobody moves, no orders, nothing pulled down', paused === JSON.stringify(ctx(rich2).units) && ctx(rich2).towers.length === 1);
    rich2.send({ type: 'RESUME' });
    for (let i = 0; i < 400 && ctx(rich2).towers[0].level === 1; i++) rich2.send({ type: 'TICK' });
    check('… resumed, the upgrade is finished before the first wave', ctx(rich2).towers[0].level === 2 && tag(rich2) === 'ready');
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
    check('last wave cleared with base above 0: victory, no countdown', tag(logic) === 'won' && ctx(logic).nextWaveInMs === null && ctx(logic).base > 0 && ctx(logic).outcome === 'won' && events.some((e) => e.type === 'won' && e.base === ctx(logic).base), `base ${ctx(logic).base}`);
    check('nothing runs after the end', !logic.can({ type: 'START_WAVE' }) && (ticks(logic, 5), ctx(logic).time > 0));
    logic.send({ type: 'RESTART' });
    const c = ctx(logic);
    check('restart: start values, empty pads, wave 0', tag(logic) === 'ready' && c.base === 100 && c.supplies === 100000 && c.towers.length === 0 && c.wave === 0 && c.enemies.length === 0 && c.outcome === null && c.time === 0);
}

// ---- defeat
{
    const { logic, events } = start({ ...LAUREL_RULES, heroes: undefined, waves: [{ enemies: ['scout'], spacingMs: 200 }, { enemies: Array(12).fill('chief'), spacingMs: 200 }] });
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
    check('restart after a defeat', tag(logic) === 'ready' && ctx(logic).base === 100 && ctx(logic).supplies === 120 && ctx(logic).wave === 0);
}

// ---- rotating the viewport changes only the presentation
for (const [width, height] of [[390, 844], [844, 390], [1200, 800], [1024, 1024], [320, 568]]) {
    const wide = width > height;
    const view = battlefield(width, height, wide);
    const title = width + '×' + height;
    check(title + ' covers the screen', Math.abs(view.width * view.scale - width) < 0.01 && Math.abs(view.height * view.scale - height) < 0.01);
    const pads = LAUREL_RULES.pads.map(view.project);
    check(title + ' all seven pads are usable', pads.length === 7 && pads.every(({ x, y }, i) =>
        x >= 42 && x <= view.width - 42 && y >= 42 && y <= view.height - 42 &&
        pads.every((other, j) => i === j || Math.hypot(x - other.x, y - other.y) > 80)));
    const road = LAUREL_RULES.route.map(view.project);
    const exit = road[road.length - 1];
    check(title + ' gate fits on the road', exit.x >= 54 && exit.x < view.width - 54 && exit.y <= view.height - 30);
    check(title + ' visible route', road.every(({ x, y }) => x >= 0 && x <= view.width + 0.01 && y >= 0 && y <= view.height + 0.01));
}

{
    const { logic } = start();
    for (let i = 0; i < 5; i++) logic.send({ type: 'START_WAVE' });
    ticks(logic, 1);
    check('five simultaneous columns, one hero per side', ctx(logic).enemies.length === 5 &&
        ctx(logic).units.filter(u => u.kind === 'legatus').length === 1 && ctx(logic).enemies.filter(e => e.kind === 'druid').length === 1 &&
        !logic.can({ type: 'START_WAVE' }));
    ticks(logic, 16);
    check('each column keeps its own clock', ctx(logic).enemies.length === 10);
    finishWave(logic);
    check('all queues resolve', ctx(logic).outcome !== null);
    check('only the last wave includes the enemy advisor at every level', LAUREL_STAGES.every(st => {
        const rules = stageRules(LAUREL_RULES, st);
        return rules.enemies.druid.hp === rules.heroes!.hp && rules.waves.every((wave, i) =>
            wave.enemies.filter(k => k === 'druid').length === Number(i === rules.waves.length - 1));
    }));
}
{
    let c = createContext({ rules: rich });
    for (let pad = 0; pad < 4; pad++) c = build({ ...c, selected: 'bolt' }, pad).context;
    for (let pad = 0; pad < 3; pad++) c = order(c, pad, 'upgrade').context;
    check('three builders, no fourth job', freeBuilders(c) === 0 && orderProblem(c, 3, 'upgrade') === 'noBuilder');
    c = runUntil(c, e => e.type === 'upgraded').c;
    check('returning builders can work again', freeBuilders(c) > 0 && orderProblem(c, 3, 'upgrade') === null);
    c = { ...c, towers: c.towers.map(t => ({ ...t, owner: 'enemy' as const })) };
    for (let i = 0; i < 6; i++) c = order(c, 0, 'reinforce').context;
    check('six squads only', c.squads === 0 && orderProblem(c, 0, 'reinforce') === 'noSquad');
}
{
    const c = startWave(createContext({ rules: { ...rich, waves: [{ enemies: ['druid'], spacingMs: 800 }] } })).context;
    const battle = runUntil(c, e => e.type === 'won' || e.type === 'lost', 2000);
    const spells = battle.all.filter(e => e.type === 'duel' && e.magic);
    check('both advisors cast spells', spells.some(e => e.type === 'duel' && e.source === 'u0') && spells.some(e => e.type === 'duel' && e.source.startsWith('e')));
}
{
    const c = inWave(createContext({ rules: LAUREL_RULES }), [foe(1, 'breaker', routeLength(LAUREL_RULES.route) - 1)]);
    const step = tick(c);
    check('gate shoots like a level I tower and takes repeated blows', step.context.gateCooldown === 600 &&
        step.context.enemies[0].hp === c.enemies[0].hp - 20 && step.context.base === 88 && runUntil(step.context, e => e.type === 'gateHit').c.base === 76);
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
