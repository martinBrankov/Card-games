import { TRAIL_PLANES, TRAIL_SUPPORTS, WORLDS } from '../../../src/components/RabbitRegions';
import { COURSE, GAP, canyon, GEMS, PADS, LENGTH, route } from '../../../src/game/super-rabbit/level';
import { fresh, hold, pause, press, tick, type Run } from '../../../src/game/super-rabbit/moves';
import { save, restore } from '../../../src/game/super-rabbit/checkpoint';
import { RabbitLogic } from '../../../src/game/super-rabbit/RabbitLogic';

function check(ok: boolean, label: string) {
    if (!ok) throw new Error(label);
}
const scenery = [
    ...TRAIL_PLANES.flat(2), ...TRAIL_SUPPORTS.flat(),
    ...WORLDS.flatMap(w => [w.grove, w.thicket, w.pillar, w.chain, w.pad, w.rungs, ...w.steps, ...w.walls, ...w.ropes, ...w.climbs]),
];
check(new Set(scenery).size === scenery.length, 'distinct landmarks, banks, platforms and rigging per trail');
for (const [i, world] of WORLDS.entries()) {
    check(world.steps.length === 6 && world.ropes.length === 5 && world.climbs.length === 5
        && TRAIL_SUPPORTS[i].length === 5, 'all five swings and the equipment room have art');
}
const alone = (s: Run): Run => ({ ...s, foes: s.foes.map((f) => ({ ...f, beaten: true })) });
const right = { dir: 1, hit: false };
const still = { dir: 0, hit: false };
const run = (s: Run, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) s = tick(s, 1 / 60);
    return s;
};

const walked = run(hold(alone(fresh()), right), 1);
check(walked.x > 450 && walked.carrots === 3 && walked.h === 0, 'walks and picks carrots');
check(run(hold(walked, still), 1).vx < 1, 'stops');
const jumped = tick(press(fresh(), 'jump'), 0.2);
check(jumped.h > 100 && jumped.jumps === 1, 'jumps');
const twice = tick(press(jumped, 'jump'), 0.05);
check(twice.jumps === 2 && twice.airJump && twice.vy > jumped.vy, 'double jump');
check(tick(press(twice, 'jump'), 0.05).jumps === 2, 'no third jump');
check(!tick(hold(twice, { ...right, up: true }), 0.62).gliding, 'ordinary jumps never unfold the wing');
const flying = tick(hold({ ...twice, x: LENGTH - 74 }, { ...right, up: true }), 0.62);
check(flying.gliding && flying.vy >= -88, 'hang glider');
check(!tick(hold(flying, right), 0.1).gliding, 'fold glider');
const climb = tick(press({ ...alone(fresh()), x: 1950 }, 'jump'), 2);
check(climb.standing === climb.doorHeights[0] && climb.entrance === 0, 'ladder reaches first door');
const vine = tick(press({ ...alone(fresh()), x: 1360, h: 140, standing: null }, 'jump'), 0.4);
check(!!vine.swing && vine.x > 1400 && !press(vine, 'jump').swing, 'swing and release');
const blocked = tick(hold({ ...alone(fresh()), x: 650 }, right), 0.6);
check(blocked.x < 700, 'low tunnel blocks walking');
const crawl = tick(hold(blocked, { ...right, down: true }), 1.1);
check(crawl.crouching && crawl.entrance === 5, 'crawl to diving gear');
const cave = tick(press(crawl, 'hit'), 0.95);
check(cave.room === 5 && cave.h === 0, 'enter coral cave');
const gear = tick({ ...cave, held: still, x: 770 }, 1.65);
check(gear.scuba && !gear.relics.length && gear.room === -1, 'tank is separate from relics');
const lake = hold({ ...alone(fresh()), x: 2800 }, { ...still, down: true });
check(tick(lake, 1).h === -94 && tick(lake, 1).gems === 0, 'surface without tank');
const dive = tick({ ...lake, scuba: true }, 1);
check(dive.swimming && dive.h < -300 && dive.gems === 1, 'underwater gem');
check(tick(hold(dive, still), 1.5).h === -94, 'resurface');
check(fresh().hearts === 1, 'one starting heart');
const spent = tick({ ...dive, charge: { ...dive.charge, dive: 0.1 } }, 1.7);
check(spent.charge.dive < -58 && spent.h === -94 && spent.charge.glide === 10, 'spent tank forces surfacing');
check(tick(spent, 60).charge.dive > 0, 'dive recharged');
const folded = tick({ ...flying, charge: { ...flying.charge, glide: 0.02 } }, 0.1);
check(!folded.gliding && folded.charge.glide < 0, 'glider times out');
const bottom = tick(dive, 7.5);
check(bottom.h < -1800 && bottom.swimming, 'deep shaft');
const tunnel = tick(hold(bottom, right), 1.7);
check(tunnel.swimming && tunnel.h <= -1778 && tick(hold(tunnel, still), 1).h <= -1778, 'rock ceiling');
const pool = tick(hold(tunnel, right), 2.38);
check(pool.swimming && pool.h > -1778 && pool.h < -1464, 'rise into inner pool');
const shelf = tick(hold(pool, right), 1.75);
check(shelf.standing === -1464 && !shelf.swimming && shelf.gems === 7, 'dry cave treasure');
const back = tick(hold(shelf, { ...still, dir: -1 }), 6.7);
check(back.swimming && back.x < 2850, 'return through tunnel');
const air = tick(hold(back, still), 10);
check(air.h === -94 && air.charge.dive > 3, 'round trip on one tank');
const approach = hold({ ...alone(fresh()), x: LENGTH - 102, vx: 374 }, right);
const miss = tick(approach, 1);
check(miss.hearts === 0 && miss.x < LENGTH, 'fall returns to the takeoff bank');
for (const dir of [-1, 1]) {
    const launch = { ...approach, x: GAP.x - dir * (GAP.radius + 102), facing: dir, vx: dir * 374, held: { dir, hit: false } };
    const ascent = tick(press(launch, 'jump'), 0.41);
    const second = press(ascent, 'jump');
    check(tick(second, 2).hearts === 0, 'two jumps alone cannot clear the canyon');
    const over = tick(hold(second, { dir, up: true, hit: false }), 3.32);
    check((over.x - GAP.x) * dir > GAP.radius && over.hearts === 1, 'glider clears both ways');
}
for (const weapon of ['bomb', 'grenade', 'blaster', 'sling'] as const) {
    const bag = press(fresh(), 'bag');
    check(tick(bag, 1).time === 0, 'inventory freezes play');
    const armed = press(bag, weapon);
    const shot = tick(press(armed, 'hit'), 0.05);
    check(shot.ammo[weapon] === armed.ammo[weapon] - 1, 'one round per use');
    const empty = { ...armed, ammo: { ...armed.ammo, [weapon]: 0 } };
    check(!tick(press(empty, 'hit'), 0.1).shots.length, 'empty weapon blocked');
    const cache = empty.items.find(i => i.kind === 'chest')!;
    const refill = tick({ ...alone(empty), x: cache.x, h: cache.h - 40, standing: null }, 0.01);
    check(refill.items.some(i => i.openedAt !== undefined) && refill.ammo[weapon] === refill.refill[weapon] && tick(refill, 0.01).ammo[weapon] === refill.ammo[weapon], 'cache pays once');
    const target = weapon === 'bomb' ? 170 : weapon === 'grenade' ? 450 : 390;
    const trial = { ...armed, safe: 2, pads: [], foes: [{ ...armed.foes[0], x: target }], posts: [{ ...armed.posts[0], x: target }] };
    check(tick(press(trial, 'hit'), 1.55).kills === 1, 'damage from ' + weapon);
    check(shot.shots[0]?.kind === weapon && tick(shot, 2).shots.length === 0, 'weapon ' + weapon);
}
check(run(jumped, 1).standing === 0, 'lands');

const under = { ...alone(fresh()), x: PADS[0].x };
const up = run(press(under, 'jump'), 1.2);
check(up.standing === PADS[0].h, 'lands on the ledge above');
check(run(press(up, 'drop'), 1).standing === 0, 'drops through the ledge');
check(tick({ ...up, h: 400, standing: null }, 0.09).h < 400 && run({ ...up, h: 400, vy: -3000, standing: null }, 0.5).standing === PADS[0].h, 'a fast fall does not skip the ledge');

const meet = (s: Run, change: Partial<Run> = {}) => ({ ...s, x: 640, ...change });
const immortal = tick(meet(fresh(1, true), { hearts: 1 }), .2);
check(immortal.hearts === 1 && immortal.phase === 'playing' && !immortal.hurt, 'test mode ignores enemies');
const rescued = tick({ ...approach, testing: true }, 1);
check(rescued.hearts === 1 && rescued.x < LENGTH && rescued.phase === 'playing', 'test mode survives the gap');
check(press(fresh(), 'inspect').x === COURSE.start, 'no test shortcuts on a normal run');
for (let level = 1; level <= 5; level++) {
    let explorer = fresh(level, true);
    for (const i of [5,0,1,2,3,4]) {
        explorer = press(explorer, 'inspect');
        check(explorer.x === explorer.doors[i], 'test mode visits each door');
        check(explorer.entrance === i, 'test door is usable even after skipping the tank');
        const inside = tick(press(explorer, 'hit'), 1);
        check(inside.room === i && inside.testing, 'test door entry');
        const outside = tick(press(inside, 'inspect'), 1.8);
        check(outside.room === -1 && outside.testing, 'test door return');
    }
    check(tick({ ...explorer, x: explorer.end, h: 0, standing: 0 }, 1).phase === 'won', 'test finish without relics');
}
const hurt = tick(meet(fresh(), { hearts: 2 }), 0.02);
check(hurt.hearts === 1 && hurt.safe > 1, 'an enemy hurts');
check(run(hurt, 0.5).hearts === 1, 'once, then it is safe for a while');
check(tick(meet(fresh(), { hearts: 1 }), 0.02).phase === 'lost', 'the last heart ends the run');
const struck = tick(press(meet(fresh()), 'hit'), 0.02);
check(struck.kills === 0 && struck.hearts === 1 && tick(struck, 0.18).foes[0].x > struck.x + 135, 'shield repels and spares foe');
const stomped = run(meet(fresh(), { h: 130, vy: -100, standing: null }), 0.25);
check(stomped.kills === 1 && stomped.hearts === 1 && stomped.vy > 0, 'a jump on its head too');

const heart = fresh().items.find((i) => i.kind === 'heart')!;
const at = { ...alone(fresh()), hearts: 2, x: heart.x, h: heart.h - 40, standing: null };
check(tick(at, 0.01).hearts === 2 && !tick(at, 0.01).items.find((i) => i.kind === 'heart')!.taken, 'a heart waits while both are full');
check(tick({ ...at, hearts: 1 }, 0.01).hearts === 2, 'a heart heals');

const paused = pause(walked);
check(tick(paused, 1) === paused && press(paused, 'jump') === paused && pause(paused).phase === 'playing' && !paused.held.dir, 'pause');

// Every ledge can be reached from the ground or another one: a jump rises 186 points and carries about 340.
function checkClimbs(pads: typeof PADS) {
    const reached = new Set<number>();
    for (let grew = true; grew; ) {
        grew = false;
        pads.forEach((p, i) => {
            if (reached.has(i)) return;
            const near = p.h < 175 || pads.some((q, j) => reached.has(j) && p.h - q.h < 175 && Math.abs(p.x - q.x) - (p.w + q.w) * 0.47 < 180);
            if (near) grew = !!reached.add(i);
        });
    }
    check(reached.size === pads.length, 'ledges out of reach: ' + pads.map((_, i) => i).filter((i) => !reached.has(i)));
}

for (let level = 1; level <= 10; level++) {
    for (let room = -1; room < 5; room++) checkClimbs(route(level, room).pads);
}
const secretLayouts = new Set<string>();
for (const level of [2,3,4,5]) {
    for (let room = 0; room <= 5; room++) {
        const path = route(level, room);
        checkClimbs(path.pads);
        secretLayouts.add(JSON.stringify(path.pads));
    }
}
check(secretLayouts.size === 24, 'distinct relic and tank routes across regions');
const allRoutes = [-1, 0, 1, 2, 3, 4].map(room => route(1, room));
check(allRoutes.flatMap(r => r.items).filter(i => i.kind === 'gem').length === GEMS, 'crystals');
check(allRoutes.flatMap(r => r.items).filter(i => i.kind === 'carrot').length === fresh().totals.carrots, 'carrot total in bag');
check(allRoutes.reduce((n,r) => n + r.foes.length, 0) === fresh().totals.kills, 'enemy total in bag');
check(COURSE.end === 21600 + GAP.radius * 2 && LENGTH === 5400, 'course lengths');
check(tick(hold(fresh(), { ...still, down: true }), 0.1).crouching, 'duck');
check(tick({ ...fresh(), x: COURSE.end }, 0.02).phase === 'playing', 'gate locked');


/** Runs to the gate at 60, 20 and 11 frames a second, hitting all the way. */
for (let level=1;level<=5;level++) for (const fps of [60, 20, 11.2]) {
    const gap = canyon(level);
    let s = hold({ ...fresh(level), scuba: true }, { dir: 1, hit: true });
    for (let t = 0; t < 200 && s.phase === 'playing'; t += 1 / fps) {
        const i = s.relics.length;
        const canyon = s.room < 0 && s.x > gap.x - gap.radius - 138 && s.x < gap.x + gap.radius;
        const crawl = s.zones.some(z => z.kind === 'tunnel' && Math.abs(s.x - z.x) < 198);
        s = hold(s, { ...right, hit: true, down: crawl, up: canyon });
        if (s.room === 4 && s.x > LENGTH - 580) {
            const out = s.relics.includes(4);
            const deep = s.h <= -1778 || s.x > LENGTH - 480;
            const returning = out && s.x > LENGTH - 485;
            s = hold(s, { ...still, down: !out && !deep, dir: returning ? -1 : !out && deep ? 1 : 0 });
        }
        if (canyon && (s.standing !== null || (!s.airJump && s.vy < 160))) s = press(s, 'jump');
        if (!s.passage && s.room < 0 && i < 5 && Math.abs(s.x - s.doors[i]) <= 52) {
            // Place the runner on the entrance ledge. Climbing and ledge reach are checked separately.
            s = { ...s, h: s.doorHeights[i], standing: s.doorHeights[i], vy: 0 };
            const old = s;
            s = press(s, 'hit');
            check(s.passage?.to === old.relics.length, 'enter secret route');
        }
        s = tick(s, 1 / fps);
    }
    check(s.relics.length === 5 && new Set(s.relics).size === 5 && s.coins === 0 && s.gems > 100, 'five treasures and gems at ' + s.x + ' room ' + s.room + ' phase ' + s.phase);
    check(s.phase === 'won' && s.x >= COURSE.end - 18, `the gate at ${fps} fps: ${s.phase} at ${Math.round(s.x)}`);
}
for (const level of [2, 3, 4, 5]) {
    const stage = fresh(level);
    stage.x = stage.doors[1];
    stage.h = stage.standing = stage.doorHeights[1];
    const resumed = restore(save(tick(press(stage, 'hit'), .95)));
    check(resumed?.level === level && resumed.room === 1, 'resume secret route in level ' + level);
}
const forest = fresh();
forest.x = forest.doors[2];
forest.h = forest.standing = forest.doorHeights[2];
forest.items[0].taken = true;
forest.foes[0].beaten = true;
const opening = press(forest, 'hit');
check(opening.room === -1 && opening.passage?.to === 2, 'stay in forest until covered');
check(tick(pause(opening), 1).passage?.progress === 0, 'pause freezes light');
const branch = tick(opening, 0.95);
check(branch.room === 2 && branch.items.some(i => i.kind === 'feather'), 'take doors in any order');
check(restore(save(branch))?.room === 2 && branch.h === 0, 'entry checkpoint');
const collecting = tick({ ...branch, x: LENGTH - 65 }, 0.6);
check(collecting.room === 2 && collecting.relics[0] === 2 && collecting.passage!.progress < 0, 'fly before light');
const covered = tick(collecting, 0.54);
check(covered.room === -1 && covered.passage!.progress >= 0.5, 'switch under whiteout');
const returned = tick(covered, 0.5);
const storedAmmo = restore(save({ ...returned, ammo: { ...returned.ammo, sling: 0, bomb: 7 } }));
check(storedAmmo?.ammo.sling === 0 && storedAmmo.ammo.bomb === 7, 'keep depleted and replenished ammo');
const saved = restore(save(returned));
check(saved?.room === -1 && saved.h === returned.h && saved.relics[0] === 2 && saved.foes[0].beaten, 'exit checkpoint');
const legacy = { ...JSON.parse(save(returned)), coins: 7, gems: 2, ammo: undefined, charge: undefined, hearts: undefined };
const upgraded = restore(JSON.stringify(legacy));
check(upgraded?.ammo.sling === 12 && upgraded.gems === 9 && upgraded.hearts === 1 && upgraded.charge.swing === 10, 'older save upgrades');
const oldSun = JSON.parse(save({ ...branch, room: 4, scuba: false }));
oldSun.forest.taken.splice(-24 - forest.items.filter(i => i.kind === 'chest').length);
oldSun.charge.dive = 2;
const migrated = restore(JSON.stringify(oldSun));
check(migrated?.room === -1 && migrated.x === forest.doors[4] && migrated.charge.dive === 36, 'legacy fifth trail can still get scuba');
check(entranceLocked(), 'sun requires tank');
function entranceLocked() {
    const s = fresh();
    return !press({ ...s, x: s.doors[4], standing: s.doorHeights[4], h: s.doorHeights[4] }, 'hit').passage;
}
const tired = restore(save({ ...returned, hearts: 2, charge: { ...returned.charge, climb: -32 } }));
check(tired?.charge.climb === -32 && tired.hearts === 2, 'hearts and charge survive doors');
const tiredClimb = press({ ...alone(fresh()), x: 1950, charge: { ...fresh().charge, climb: -12 } }, 'jump');
check(!tiredClimb.climbing, 'locked ladder');
const released = tick({ ...vine, charge: { ...vine.charge, swing: 0.01 } }, 0.1);
check(!released.swing && released.charge.swing < 0, 'vine releases');
check(!restore('invalid'), 'bad save');
const final = tick({ ...returned, h: 0, standing: 0, x: COURSE.end, relics: [0, 1, 2, 3, 4] }, 0.4);
check(final.phase === 'playing' && final.passage?.to === 'finish' && tick(final, 0.6).phase === 'won', 'flash before victory');
check(returned.room === -1 && returned.x === forest.x && returned.relics[0] === 2, 'return to entrance');
check(returned.items[0].taken && returned.foes[0].beaten, 'forest progress survives');
check(press(returned, 'drop').room === -1, 'no repeat reward');
check(tick({ ...returned, x: COURSE.end, relics: [0, 1, 2, 3] }, 0.1).phase === 'playing', 'four is not enough');
check(restore(save(gear))?.scuba === true, 'keep tank on reload');
const game = new RabbitLogic();
game.start(undefined);
game.send({ type: 'hold', held: right });
game.send({ type: 'frame', dt: 0.5 });
check(game.snapshot!.context.x > COURSE.start + 100, 'the machine runs');
game.send({ type: 'restart' });
check(game.snapshot!.context.x === COURSE.start && game.snapshot!.context.items.every((i) => !i.taken), 'restart');
game.send({ type: 'next' });
check(game.snapshot!.context.level === 1, 'no skipping a level');
game.send({ type: 'restore', run: final });
game.send({ type: 'frame', dt: 0.6 });
game.send({ type: 'next' });
const next = game.snapshot!.context;
check(next.level === 2 && next.mapOpen && next.completed === 1 && next.room === -1 && next.relics.length === 0 && next.coins === 0 && next.forest === undefined, 'win unlocks second level');
check(tick(next, 5).time === 0 && !press(next, 'start').mapOpen, 'map waits for input');
game.destroy();
console.log('✓ doors, checkpoints, weapons, traversal, walk, jump, ledges, enemies, hearts, pause, every ledge in reach, the gate at three frame rates');
