/** „Канонада“: the ground of a seed, craters, the flight under gravity and wind, the damage, Георги's aim, whole battles through the machine. Run with `node tools/check/logic.mjs cannons`. */
import { BEDROCK, BLAST, CANNON_X, COLUMN, CRATER, DAMAGE, DRIVE, FIELD, HEALTH, RECOIL, body, botShot, carve, damageOf, drive, groundAt, impactOf, launch, makeGround, reach, shaken, standing, type CannonState, type Ground, type Player } from '../../../src/game/cannons/battlefield';
import { seeded } from '../../../src/game/base/random';
import { CannonsLogic } from '../../../src/game/cannons/CannonsLogic';
import { isBot, windOf } from '../../../src/game/cannons/moves';
import type { CannonsMode } from '../../../src/game/cannons/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i * 7919);

// ---------------------------------------------------------------- the ground

const g = makeGround(42);
check('the same seed, the same ground', JSON.stringify(makeGround(42).top) === JSON.stringify(g.top) && JSON.stringify(makeGround(43).top) !== JSON.stringify(g.top));
check('the ground covers the field, every 4 px', g.top.length === FIELD.width / COLUMN + 1);
const flat = SEEDS.every((s) => {
    const ground = makeGround(s);
    return CANNON_X.every((x) => Math.abs(groundAt(ground, x - 16) - groundAt(ground, x + 16)) < 0.01);
});
check('each cannon stands on a flat place', flat);
const heights = SEEDS.flatMap((s) => makeGround(s).top);
check('the hills stay in the field (150 … bedrock − 40)', Math.min(...heights) >= 150 && Math.max(...heights) <= BEDROCK - 40, `${Math.min(...heights).toFixed(0)} … ${Math.max(...heights).toFixed(0)}`);
const blocked = SEEDS.filter((s) => {
    const ground = makeGround(s);
    const ends = Math.min(groundAt(ground, CANNON_X[0]), groundAt(ground, CANNON_X[1]));
    return Math.min(...ground.top.slice(20, 71)) < ends - 40;
}).length;
check('most battlefields have a hill between the cannons', blocked >= SEEDS.length * 0.6, `${blocked} of ${SEEDS.length}`);
check('between columns the ground is along the line', Math.abs(groundAt(g, 6) - (g.top[1] + g.top[2]) / 2) < 1e-9 && groundAt(g, -50) === g.top[0]);

// ---------------------------------------------------------------- craters

const plain: Ground = { top: g.top.map(() => 300), burnt: g.top.map(() => false) };
const hole = carve(plain, { x: 180, y: 300 });
check('a crater on a plain: as deep as its radius in the middle, nothing outside', Math.abs(hole.top[45] - (300 + CRATER)) < 0.01 && hole.top[39] === 300 && hole.top[51] === 300 && hole.top[44] > 300);
check('…and its columns are scorched, the others not', hole.burnt[45] && hole.burnt[41] && !hole.burnt[30]);
const under = carve(plain, { x: 180, y: 360 });
check('a blast under the surface: the earth above settles by what it took', Math.abs(under.top[45] - (300 + 2 * CRATER)) < 0.01);
check('a blast in the air takes nothing', JSON.stringify(carve(plain, { x: 180, y: 200 }).top) === JSON.stringify(plain.top));
let deep = plain;
for (let i = 0; i < 20; i++) deep = carve(deep, { x: 180, y: groundAt(deep, 180) });
check('never below the bedrock', Math.max(...deep.top) <= BEDROCK, `deepest ${Math.max(...deep.top)}`);
check('the old ground is kept as it was', plain.top[45] === 300 && !plain.burnt[45]);

// ---------------------------------------------------------------- the flight

const cannonsOn = (ground: Ground): [CannonState, CannonState] => CANNON_X.map((x) => standing(ground, x, HEALTH)) as [CannonState, CannonState];
const pc = cannonsOn(plain);
const shot45 = impactOf(plain, pc, 0, { angle: Math.PI / 4, power: 0.5 }, 0);
const l45 = launch(pc[0], { angle: Math.PI / 4, power: 0.5 });
const fall = -l45.v.y / FIELD.gravity + Math.sqrt((l45.v.y / FIELD.gravity) ** 2 + (2 * (300 - l45.at.y)) / FIELD.gravity);
const landsAt = l45.at.x + l45.v.x * fall;
check('no wind: a 45° shot lands where the parabola from the muzzle says', !shot45.out && Math.abs(shot45.at.x - landsAt) < 3, `at ${shot45.at.x.toFixed(1)}, parabola ${landsAt.toFixed(1)}`);
const withWind = impactOf(plain, pc, 0, { angle: Math.PI / 4, power: 0.5 }, FIELD.wind);
const against = impactOf(plain, pc, 0, { angle: Math.PI / 4, power: 0.5 }, -FIELD.wind);
check('the wind carries it on, against it shorter', withWind.at.x > shot45.at.x + 20 && against.at.x < shot45.at.x - 20, `${against.at.x.toFixed(0)} < ${shot45.at.x.toFixed(0)} < ${withWind.at.x.toFixed(0)}`);
check('a shot straight up comes down on its own cannon', impactOf(plain, pc, 0, { angle: Math.PI / 2, power: 0.6 }, 0).hit === 0);
check('a full shot to the left leaves the field', impactOf(plain, pc, 0, { angle: Math.PI * 0.8, power: 1 }, 0).out);
check('full power carries across the field', impactOf(plain, pc, 0, { angle: Math.PI / 4, power: 1 }, 0).at.x > CANNON_X[1] - 10);

// ---------------------------------------------------------------- damage

const at = (p: Player) => ({ at: body(pc[p]), out: false, hit: p, time: 1 });
check('a direct hit takes the most', damageOf(at(1), pc)[1] === DAMAGE && damageOf(at(1), pc)[0] === 0);
const near = damageOf({ at: { x: body(pc[1]).x - BLAST / 2, y: body(pc[1]).y }, out: false, hit: null, time: 1 }, pc)[1];
check('half the blast away: about half of it', Math.abs(near - DAMAGE / 2) <= 1, `${near}`);
check(`${BLAST} px away and out of the field: nothing`, damageOf({ at: { x: body(pc[1]).x - BLAST - 1, y: body(pc[1]).y }, out: false, hit: null, time: 1 }, pc)[1] === 0 && damageOf({ ...at(1), out: true }, pc)[1] === 0);

// ---------------------------------------------------------------- driving and the recoil

const onPlain = cannonsOn(plain);
const stepped = drive(plain, onPlain[0], 0, DRIVE.step);
check('a cannon drives along the ground', !!stepped && stepped.x === onPlain[0].x + DRIVE.step && stepped.y === 300);
check('…never past its side of the field', drive(plain, { ...onPlain[0], x: DRIVE.zones[0][1] }, 0, DRIVE.step) === null && drive(plain, { ...onPlain[1], x: DRIVE.zones[1][0] }, 1, -DRIVE.step) === null && drive(plain, onPlain[0], 0, -100)!.x === DRIVE.zones[0][0]);
const wall: Ground = { top: plain.top.map((y, i) => (i * COLUMN >= 60 ? 240 : y)), burnt: plain.burnt };
check('…and not up a wall, but down into a hole', drive(wall, standing(wall, 52, HEALTH), 0, DRIVE.step) === null && !!drive(carve(plain, { x: 54, y: 300 }), onPlain[0], 0, DRIVE.step));
const [low, high] = reach(plain, onPlain[0], 0, DRIVE.turn);
check('how far it can still go this turn: the turn’s drive each way, cut at its side', high === onPlain[0].x + DRIVE.turn && low === DRIVE.zones[0][0], `${low} … ${high}`);
const rnd = seeded(3);
const shakes = Array.from({ length: 200 }, () => shaken({ angle: 0.8, power: 0.6 }, rnd));
check('the recoil knocks the aim off, by up to its limit', shakes.every((s) => Math.abs(s.angle - 0.8) <= RECOIL.angle + 1e-9 && Math.abs(s.power - 0.6) <= RECOIL.power + 1e-9) && shakes.some((s) => Math.abs(s.angle - 0.8) > RECOIL.angle * 0.7) && shakes.some((s) => Math.abs(s.power - 0.6) > RECOIL.power * 0.7));
check('…never below the horizon or past full power', shaken({ angle: 0.02, power: 1 }, () => 0.99).power <= 1 && shaken({ angle: 0.02, power: 1 }, () => 0).angle >= 0.05);

// ---------------------------------------------------------------- Георги's aim

/** Георги's first shot on each level lands within `BLAST` of you this often – not less (he is a fair opponent), not more (Martin: „a bit less accurate“). */
const levels: { level: 'easy' | 'medium' | 'hard'; near: [number, number] }[] = [
    { level: 'hard', near: [0.25, 0.6] },
    { level: 'medium', near: [0.12, 0.45] },
    { level: 'easy', near: [0.05, 0.35] },
];
for (const { level, near } of levels) {
    let close = 0;
    let self = 0;
    for (const seed of SEEDS) {
        const ground = makeGround(seed);
        const cannons = cannonsOn(ground);
        const wind = windOf(seed, 1);
        const shot = botShot(ground, cannons, 1, wind, level, 0, seeded(seed));
        const hit = impactOf(ground, cannons, 1, shot, wind);
        const target = body(cannons[0]);
        if (!hit.out && Math.hypot(hit.at.x - target.x, hit.at.y - target.y) < BLAST) close++;
        if (!hit.out && Math.hypot(hit.at.x - body(cannons[1]).x, hit.at.y - body(cannons[1]).y) < BLAST / 2) self++;
    }
    check(`Георги (${level}): his first shot lands near you sometimes, not always`, close >= SEEDS.length * near[0] && close <= SEEDS.length * near[1], `${close} of ${SEEDS.length} within ${BLAST} px (${near[0] * 100}–${near[1] * 100} %)`);
    check(`…and hardly ever at his own feet`, self <= 1, `${self}`);
}
const perfect = SEEDS.filter((seed) => {
    const ground = makeGround(seed);
    const cannons = cannonsOn(ground);
    const wind = windOf(seed, 1);
    const shot = botShot(ground, cannons, 1, wind, 'hard', 40, () => 0.5);
    const hit = impactOf(ground, cannons, 1, shot, wind);
    return !hit.out && Math.hypot(hit.at.x - body(cannons[0]).x, hit.at.y - body(cannons[0]).y) < BLAST / 2;
}).length;
check('without the hand\'s miss his aim finds you (the hills and the wind included)', perfect >= SEEDS.length * 0.9, `${perfect} of ${SEEDS.length}`);

// ---------------------------------------------------------------- whole battles through the machine

/** Plays a battle with both sides aiming like Георги (the left one at `left`), through the machine. */
function battle(mode: CannonsMode, seed: number, left: 'easy' | 'medium' | 'hard'): { winner: unknown; shots: number; craters: number; ok: boolean } {
    const logic = new CannonsLogic();
    let ok = true;
    logic.start({ mode, seed });
    for (let k = 0; k < 120 && !logic.snapshot!.hasTag('over'); k++) {
        const ctx = logic.snapshot!.context;
        if (!logic.snapshot!.hasTag('aiming')) {
            ok = false;
            break;
        }
        const level = isBot(ctx) ? (ctx.mode as 'easy' | 'medium' | 'hard') : left;
        const tries = isBot(ctx) ? ctx.botShots : ctx.shots - ctx.botShots;
        const shot = botShot(ctx.ground, ctx.cannons, ctx.turn, ctx.wind, level, tries, seeded(seed + k));
        logic.send({ type: 'AIM', shot });
        logic.send({ type: 'FIRE' });
        ok &&= logic.snapshot!.hasTag('flying');
        logic.send({ type: 'LANDED', impact: impactOf(ctx.ground, ctx.cannons, ctx.turn, shot, ctx.wind) });
        ok &&= logic.snapshot!.hasTag('settling') || logic.snapshot!.hasTag('over');
        const after = logic.snapshot!.context;
        ok &&= after.cannons.every((c) => c.y <= BEDROCK + 0.01 && Math.abs(c.y - groundAt(after.ground, c.x)) < 0.01);
        if (!logic.snapshot!.hasTag('over')) logic.send({ type: 'READY' });
    }
    const ctx = logic.snapshot!.context;
    const result = { winner: ctx.winner, shots: ctx.shots, craters: ctx.ground.burnt.filter(Boolean).length, ok };
    logic.destroy();
    return result;
}

const battles = SEEDS.slice(0, 12).map((seed, i) => battle((['easy', 'medium', 'hard'] as const)[i % 3], seed, 'hard'));
check('every battle ends with a winner (or both gone)', battles.every((b) => b.winner !== null), battles.map((b) => b.shots).join(' '));
check('…through the machine’s phases, the cannons on the ground', battles.every((b) => b.ok));
check('…and leaves craters in the ground', battles.every((b) => b.craters > 5), battles.map((b) => b.craters).join(' '));
const vsEasy = battles.filter((b, i) => i % 3 === 0 && b.winner === 0).length;
check('a sure hand beats easy Георги', vsEasy >= 3, `${vsEasy} of 4`);
const two = battle('two', 5, 'medium');
check('two players: both sides aimed by people, the battle ends', two.winner !== null && two.ok);

const logic = new CannonsLogic();
logic.start({ mode: 'medium', seed: 9 });
for (let i = 0; i < 8; i++) logic.send({ type: 'MOVE', dir: -1 });
const drove = logic.snapshot!.context;
check('MOVE: the cannon drives, at most the turn’s drive, on its side', drove.moved <= DRIVE.turn && drove.cannons[0].x >= DRIVE.zones[0][0] && drove.cannons[0].x < CANNON_X[0], `moved ${drove.moved}, at ${drove.cannons[0].x}`);
for (let i = 0; i < 8; i++) logic.send({ type: 'MOVE', dir: 1 });
const used = logic.snapshot!.context;
check('…and no further once it is used up', used.moved === DRIVE.turn && used.cannons[0].x === drove.cannons[0].x + (DRIVE.turn - drove.moved), `moved ${used.moved}, at ${used.cannons[0].x}`);
const before = logic.snapshot!.context;
const aimed = before.aims[0];
logic.send({ type: 'FIRE' });
const kicked = logic.snapshot!.context.aims[0];
check('FIRE: the recoil knocks the aim off', (kicked.angle !== aimed.angle || kicked.power !== aimed.power) && Math.abs(kicked.angle - aimed.angle) <= RECOIL.angle);
logic.send({ type: 'MOVE', dir: 1 });
check('no driving while the shell flies', logic.snapshot!.context.cannons[0].x === used.cannons[0].x);
logic.send({ type: 'FIRE' });
check('FIRE while a shell flies does nothing', logic.snapshot!.context.shots === 1);
logic.send({ type: 'LANDED', impact: { at: { x: -100, y: 0 }, out: true, hit: null, time: 3 } });
check('a shell out of the field: no crater, no damage', logic.snapshot!.context.ground === before.ground && logic.snapshot!.context.cannons.every((c) => c.health === HEALTH));
logic.send({ type: 'READY' });
check('then Георги is on turn with a new wind and the whole drive', logic.snapshot!.context.turn === 1 && logic.snapshot!.context.wind === windOf(9, 1) && logic.snapshot!.context.moved === 0);
logic.send({ type: 'PLAY', mode: 'two', seed: 10 });
check('PLAY: a new battlefield, the left cannon first', logic.snapshot!.context.turn === 0 && logic.snapshot!.context.seed === 10 && logic.snapshot!.hasTag('aiming'));
logic.destroy();

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
