/** „Космически стрелец“: waiting for the first touch, the gun, hits, shield and safety, pickups, waves and the warden, and a dodging bot. Run with `node tools/check/logic.mjs space-shooter`. */
import { SpaceShooterLogic } from '../../../src/game/space-shooter/SpaceShooterLogic';
import { advance, buildWave, createContext, move, placeEnemy } from '../../../src/game/space-shooter/moves';
import { FIELD, GUN, KINDS, LEVELS, SECTORS, SHIP, touches } from '../../../src/game/space-shooter/rules';
import type { SpaceShooterContext } from '../../../src/game/space-shooter/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const DT = 1 / 60;
const run = (c: SpaceShooterContext, seconds: number) => {
    for (let k = 0; k < seconds * 60 && !c.over; k++) c = advance(c, DT).context;
    return c;
};
/** Starts a game with no enemies coming (an empty wave that never clears). */
const quiet = (seed = 5): SpaceShooterContext => {
    const c = move(createContext({ seed }), FIELD.width / 2).context;
    return { ...c, queue: [{ at: 1e9, kind: 'probe', x0: 0, amp: 0, phase: 0, vy: 0 }] };
};

{
    const c = run(createContext({ seed: 3 }), 3);
    check('before the first touch nothing comes and nothing fires', c.wave === 0 && c.enemies.length === 0 && c.shots.length === 0);
    const started = move(c, 300);
    check('the first touch starts wave 1', started.context.wave === 1 && started.events.some((e) => e.type === 'wave'));
    const flown = run(started.context, 0.5);
    check('the ship flies to the finger and fires by itself', Math.abs(flown.ship.x - 300) < 1 && flown.shots.some((s) => s.mine));
}
{
    let c = placeEnemy(quiet(), 'probe', FIELD.width / 2, 200);
    const step = advance(c, 1);
    check('a shot downs a probe for 10 points', step.context.score === KINDS.probe.points && step.context.enemies.length === 0 && step.events.some((e) => e.type === 'killed'));
    c = placeEnemy(quiet(), 'rock', FIELD.width / 2, 150);
    let hits = 0;
    let rock = c;
    for (let k = 0; k < 120 && rock.enemies.length; k++) {
        const s = advance(rock, DT);
        hits += s.events.filter((e) => e.type === 'struck').length;
        rock = s.context;
    }
    check('a meteor takes three hits', hits === 2 && rock.score === KINDS.rock.points);
}
{
    const c = quiet();
    const shot = { ...c, shots: [{ id: 999, x: c.ship.x, y: SHIP.y - 20, vx: 0, vy: 200, mine: false }] };
    const hit = run(shot, 0.3);
    check('an enemy shot costs a life and the ship is safe for a while', hit.ship.lives === SHIP.lives - 1 && hit.ship.safe > 1);
    const again = run({ ...hit, shots: [{ id: 998, x: hit.ship.x, y: SHIP.y - 20, vx: 0, vy: 200, mine: false }] }, 0.3);
    check('while safe, another shot does nothing', again.ship.lives === SHIP.lives - 1);
    const shielded = run({ ...c, ship: { ...c.ship, shield: true }, shots: [{ id: 997, x: c.ship.x, y: SHIP.y - 20, vx: 0, vy: 200, mine: false }] }, 0.3);
    check('a shield takes the hit instead of a life', shielded.ship.lives === SHIP.lives && !shielded.ship.shield);
    const last = run({ ...c, ship: { ...c.ship, lives: 1 }, shots: [{ id: 996, x: c.ship.x, y: SHIP.y - 20, vx: 0, vy: 200, mine: false }] }, 0.3);
    check('the last life lost ends the game', last.over);
}
{
    const c = quiet();
    const twin = run({ ...c, pickups: [{ id: 990, kind: 'twin', x: c.ship.x, y: SHIP.y - 30 }] }, 0.6);
    const pair = twin.shots.filter((s) => s.mine && Math.abs(s.y - twin.shots.filter((t) => t.mine).at(-1)!.y) < 1);
    check('a twin pickup fires two shots at once', twin.ship.twin > 0 && pair.length === 2);
    check('plasma aligns with the two cannon mounts', pair.some(s => s.x === twin.ship.x - 9) && pair.some(s => s.x === twin.ship.x + 9));
    const life = run({ ...c, pickups: [{ id: 991, kind: 'life', x: c.ship.x, y: SHIP.y - 30 }] }, 0.6);
    check('a life pickup gives a life', life.ship.lives === SHIP.lives + 1);
    const full = run({ ...c, ship: { ...c.ship, lives: 5 }, pickups: [{ id: 992, kind: 'life', x: c.ship.x, y: SHIP.y }] }, 0.1);
    check('the life display never needs more than five hearts', full.ship.lives === 5);
    check('the twin indicator expires with the weapon', run(twin, GUN.twinFor).ship.twin === 0);
}
{
    const c = createContext({ seed: 9 });
    const plain = buildWave({ ...c }, 1);
    const warden = buildWave({ ...c }, 5);
    check('a wave has its enemies; every fifth wave is a warden', plain.length === LEVELS.easy.waveSize && warden[0].kind === 'warden' && plain.every((s) => s.kind !== 'warden'));
    let cleared = { ...move(c, 180).context };
    cleared = { ...cleared, queue: [], enemies: [] };
    cleared = run(cleared, 2);
    check('a cleared wave brings the next after a pause', cleared.wave === 2);
}

/** Looks ahead 0.7 s for each place the ship could go and picks the safest, then the one under an enemy or a pickup. */
function botTarget(c: SpaceShooterContext): number {
    let best = c.ship.x;
    let bestCost = Infinity;
    for (let x = 24; x <= FIELD.width - 24; x += 12) {
        let danger = 0;
        for (let t = 0; t <= 0.7; t += 0.05) {
            const shipX = c.ship.x + Math.sign(x - c.ship.x) * Math.min(Math.abs(x - c.ship.x), SHIP.speed * t);
            for (const s of c.shots) if (!s.mine && touches(s.x + s.vx * t, s.y + s.vy * t, 4 + 6, shipX, SHIP.y, SHIP.r * 0.6)) danger += 1 / (0.2 + t);
            for (const e of c.enemies) if (touches(e.x + e.vx * t, e.y + e.vy * t, KINDS[e.kind].r + 8, shipX, SHIP.y, SHIP.r)) danger += 1 / (0.2 + t);
        }
        const aim = c.enemies.length ? Math.min(...c.enemies.map((e) => Math.abs(e.x - x) + (FIELD.height - e.y) * 0.05)) : Math.abs(x - FIELD.width / 2);
        const pick = c.pickups.length ? Math.min(...c.pickups.map((p) => Math.abs(p.x - x))) * 0.5 : 0;
        const cost = danger * 1000 + aim * 0.3 + pick + Math.abs(x - c.ship.x) * 0.05;
        if (cost < bestCost) {
            bestCost = cost;
            best = x;
        }
    }
    return best;
}

const play = (level: string, seed: number, bot: boolean, limit = 360) => {
    const logic = new SpaceShooterLogic();
    logic.start({ level, seed });
    logic.send({ type: 'MOVE', x: FIELD.width / 2 });
    let frames = 0;
    while (logic.snapshot!.hasTag('playing') && frames++ < 60 * limit) {
        if (bot && frames % 3 === 0) logic.send({ type: 'MOVE', x: botTarget(logic.snapshot!.context) });
        logic.send({ type: 'TICK', dt: DT });
    }
    const c = logic.snapshot!.context;
    logic.destroy();
    return { wave: c.wave, score: c.score, over: c.over, lives: c.ship.lives, seconds: Math.round(frames / 60) };
};

for (const level of Object.keys(LEVELS)) {
    const still = play(level, 11, false);
    check(`${level}: a ship that never moves is shot down`, still.over, `at wave ${still.wave}, ${still.score} points, ${still.seconds} s`);
    const runs = [1, 2, 3].map((k) => play(level, 20 + k * 7, true));
    const waves = runs.map((r) => r.wave);
    check(`${level}: a dodging bot gets past the first warden`, Math.min(...waves) > 5, runs.map((r) => `wave ${r.wave} ${r.score} p ${r.over ? 'down' : `alive ${r.lives}♥`} ${r.seconds} s`).join(' · '));
}
for (const x of [-500, 900]) {
    const c = quiet();
    c.ship.shield = true;
    const edge = run(move(c, x).context, .5).ship.x;
    check('shield inside field at ' + x, edge >= 28 && edge <= FIELD.width - 28);
}
for (const kind of ['probe', 'rock', 'warden'] as const) {
    const c = placeEnemy(quiet(1), kind, 180, 260);
    c.seed = 1;
    c.enemies[0].hp = 1;
    const loot = run(c, .4).pickups[0];
    check(kind + ' reward', loot?.kind === ({ probe: 'twin', rock: 'shield', warden: 'life' })[kind]);
}
for (const { id } of SECTORS) {
    const c = createContext({ level: id, seed: 33 });
    check(id + ' has four formations and a warden', [1,2,3,4,5].every(n => {
        const wave = buildWave(c, n);
        return wave.length > 0 && wave.some(e => e.kind === 'warden') === (n === 5);
    }));
    const win = advance({ ...c, waiting: false, wave: 5 }, 2);
    check(id + ' ends after the warden', win.context.over && win.events.some(e => e.type === 'over' && e.won));
}
void GUN;
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
