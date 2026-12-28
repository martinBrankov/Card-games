/** „Бисерна змия“: the tracks' geometry, the snake (push, insert, pop, pull back, chains), the end, and whole games of a bot through the machine. Run with `node tools/check/logic.mjs pearl-snake`. */
import { PearlSnakeLogic } from '../../../src/game/pearl-snake/PearlSnakeLogic';
import { BALL_R, FIELD, GAP, GROOVE, TRACKS, pointAt, type Pt, type Track } from '../../../src/game/pearl-snake/track';
import { LEVELS, MATCH, POINTS, aimHit, newRun, partEnd, pearlCount, step, swap, type Pearl, type Run, type SnakeEvent, type SnakeMode } from '../../../src/game/pearl-snake/snake';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const MODES: SnakeMode[] = ['easy', 'medium', 'hard'];

// ---------------------------------------------------------------- the tracks

/** The shooter's size and the treasure's, as the game draws them, px. */
const SHOOTER_R = 24;
const TREASURE_R = 20;
for (const t of TRACKS) {
    const pts = t.points;
    const edge = Math.min(...pts.map((p) => Math.min(p.x, FIELD.width - p.x, p.y, FIELD.height - p.y)));
    let closest = Infinity;
    for (let i = 0; i < pts.length; i += 2)
        for (let j = i + 60; j < pts.length; j += 2) {
            const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
            if (d < closest) closest = d;
        }
    const shooter = Math.min(...pts.map((p) => Math.hypot(p.x - t.shooter.x, p.y - t.shooter.y)));
    const end = pts[pts.length - 1];
    const treasure = Math.min(...pts.slice(0, -80).map((p) => Math.hypot(p.x - end.x, p.y - end.y)));
    check(`${t.name}: inside the field, its rounds apart, the shooter and the treasure clear`, edge >= GROOVE / 2 && closest >= GROOVE + 8 && shooter >= GROOVE / 2 + SHOOTER_R && treasure >= GROOVE / 2 + TREASURE_R, `length ${t.length} px, edge ${edge.toFixed(0)}, rounds ${closest.toFixed(1)}, shooter ${shooter.toFixed(0)}, treasure ${treasure.toFixed(0)}`);
    const steps = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
    check(`${t.name}: a point every 2 px, no kinks`, Math.max(...steps) < 2.01 && Math.min(...steps) > 1.9 && turnsSmoothly(t), '');
}

/** The direction never jumps more than 8° from one point to the next (2 px on the tightest corner, 20 px round, is 5.7°). */
function turnsSmoothly(t: Track): boolean {
    for (let s = 2; s < t.length - 2; s += 2) {
        const a = pointAt(t, s - 2).angle;
        const b = pointAt(t, s).angle;
        const d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        if (d > (8 * Math.PI) / 180) return false;
    }
    return true;
}
const t0 = TRACKS[0];
const mid = pointAt(t0, 101);
check('pointAt: between the points, and straight on before the start and past the end', Math.hypot(mid.x - (t0.points[50].x + t0.points[51].x) / 2, mid.y - (t0.points[50].y + t0.points[51].y) / 2) < 1e-6 && Math.abs(pointAt(t0, -30).x - (t0.points[0].x - 30)) < 1e-6);

// ---------------------------------------------------------------- a new snake

const run0 = newRun('medium', 0, 42);
check('the same seed, the same snake', JSON.stringify(newRun('medium', 0, 42).pearls) === JSON.stringify(run0.pearls) && JSON.stringify(newRun('medium', 0, 43).pearls) !== JSON.stringify(run0.pearls));
const threes = MODES.flatMap((m) => [1, 2, 3, 4, 5].map((seed) => newRun(m, seed % 4, seed))).filter((r) => r.pearls.some((p, i) => i >= 2 && r.pearls[i - 1].colour === p.colour && r.pearls[i - 2].colour === p.colour));
check('no three of a colour in a row at the start', threes.length === 0);
const used = new Set(run0.pearls.map((p) => p.colour));
check('the colours of the level, all of them', used.size === LEVELS.medium.colours && Math.max(...used) < LEVELS.medium.colours);
check('the snake waits in the burrow, its head at the start, the pearls touching', run0.pearls[run0.pearls.length - 1].s === 0 && run0.pearls.every((p, i) => i === 0 || Math.abs(p.s - run0.pearls[i - 1].s - GAP) < 1e-9));
check('each next track: more pearls', pearlCount('medium', 4) > pearlCount('medium', 0), `${pearlCount('medium', 0)} → ${pearlCount('medium', 4)}`);
check('the shooter holds colours of the snake', run0.load.every((c) => used.has(c)));

// ---------------------------------------------------------------- crawling

let r = run0;
for (let i = 0; i < 60; i++) r = step(r, 1 / 60).run;
check('it rushes in at first (≈ 260 px in a second), all together', Math.abs(r.pearls[r.pearls.length - 1].s - 260) < 3 && partEnd(r.pearls, 0) === r.pearls.length - 1, `head at ${r.pearls[r.pearls.length - 1].s.toFixed(1)}`);
for (let i = 0; i < 60 * 30; i++) r = step(r, 1 / 60).run;
const head = r.pearls[r.pearls.length - 1].s;
const r1 = step(r, 1).run;
check('then crawls at its speed', Math.abs(r1.pearls[r1.pearls.length - 1].s - head - LEVELS.medium.speed) < 0.5, `${(r1.pearls[r1.pearls.length - 1].s - head).toFixed(2)} px/s`);

// ---------------------------------------------------------------- shots, pops, pulling back

/** A run on the first track with these colours touching, standing still (no speed; past the rush at the start), the head at `headAt`. */
function scene(colours: number[], headAt = 1600, load: [number, number] = [0, 1]): Run {
    const run = newRun('medium', 0, 1);
    run.pearls = colours.map((colour, i) => ({ id: 100 + i, colour, s: headAt - (colours.length - 1 - i) * GAP, size: 1, from: null }));
    run.load = load;
    run.speed = 0;
    return run;
}
/** A shot of `colour` just behind / ahead of pearl `i` (its side along the track), flying at it. */
function shotAt(run: Run, i: number, colour: number, ahead: boolean): Run {
    const t = TRACKS[run.track];
    const q = pointAt(t, run.pearls[i].s);
    const side = ahead ? 1 : -1;
    // from across the track, a little to that side
    const nx = -Math.sin(q.angle);
    const ny = Math.cos(q.angle);
    const from: Pt = { x: q.x + nx * 40 + Math.cos(q.angle) * side * 6, y: q.y + ny * 40 + Math.sin(q.angle) * side * 6 };
    const len = Math.hypot(q.x - from.x, q.y - from.y);
    return { ...run, shots: [{ id: 999, colour, x: from.x, y: from.y, dx: (q.x - from.x) / len, dy: (q.y - from.y) / len }] };
}
/** Runs the scene for `seconds`; all its events. */
function play(run: Run, seconds: number): { run: Run; events: SnakeEvent[] } {
    const events: SnakeEvent[] = [];
    for (let i = 0; i < seconds * 60; i++) {
        const s = step(run, 1 / 60);
        run = s.run;
        events.push(...s.events);
    }
    return { run, events };
}
let s = play(shotAt((scene([2, 0, 3, 1])), 1, 0, true), 0.5);
check('a shot slides in ahead of the pearl it hit and makes room', s.events.some((e) => e.type === 'inserted') && s.run.pearls.map((p) => p.colour).join() === '2,0,0,3,1' && s.run.pearls.every((p, i) => i === 0 || Math.abs(p.s - s.run.pearls[i - 1].s - GAP) < 0.6), s.run.pearls.map((p) => p.colour).join());
s = play(shotAt((scene([2, 0, 3, 1])), 1, 0, false), 0.5);
check('…or behind it, from the other side', s.run.pearls.map((p) => p.colour).join() === '2,0,0,3,1' && s.run.pearls[1].id === 999);
s = play(shotAt((scene([2, 0, 0, 3, 1])), 2, 0, true), 0.5);
const pop = s.events.find((e) => e.type === 'popped');
check('three of a colour pop, 10 points each', !!pop && pop.type === 'popped' && pop.pearls.length === MATCH && pop.points === MATCH * POINTS.pearl && s.run.pearls.map((p) => p.colour).join() === '2,3,1', s.run.pearls.map((p) => p.colour).join());
check('different colours collide once and close the gap without a chain', s.events.filter(e => e.type === 'impact').length === 1 && partEnd(s.run.pearls, 0) === 2 && s.run.points === MATCH * POINTS.pearl);
for (let track = 0; track < TRACKS.length; track++) {
    const run = scene([2, 0, 0, 0, 3, 1]);
    run.track = track;
    run.checks.push({ id: run.pearls[2].id, joined: false });
    const moving = step(run, 0.1).run;
    const head = moving.pearls[2].s;
    const joined = play(moving, 0.4);
    check(TRACKS[track].name + ': head travels back before contact', head < 1600 && head > 1600 - 3 * GAP && !joined.run.over &&
        Math.abs(joined.run.pearls[2].s - (1600 - 3 * GAP)) < 0.01 && joined.events.filter(e => e.type === 'impact').length === 1);
}
s = play(shotAt((scene([1, 1, 0, 0, 1, 2])), 3, 0, true), 1.5);
const pops = s.events.filter((e) => e.type === 'popped');
check('same colours on both sides of the gap: the front is pulled back, they pop too – a chain ×2', pops.length === 2 && pops[1].type === 'popped' && pops[1].chain === 2 && pops[1].points === 3 * POINTS.pearl * 2 && s.run.pearls.map((p) => p.colour).join() === '2', s.run.pearls.map((p) => p.colour).join());
s = play(shotAt((scene([1, 1, 0, 0, 2, 1])), 3, 0, true), 1.5);
check('two of the colour on one side and the other colour there: pull back without a chain', s.events.filter((e) => e.type === 'popped').length === 1 && s.run.pearls.length === 4);
{
    // away from the three pearls: nothing else is on the track
    const run = scene([0, 1, 2]);
    const o = TRACKS[run.track].shooter;
    const q = pointAt(TRACKS[run.track], run.pearls[1].s);
    const len = Math.hypot(q.x - o.x, q.y - o.y);
    s = play({ ...run, shots: [{ id: 999, colour: 0, x: o.x, y: o.y, dx: (o.x - q.x) / len, dy: (o.y - q.y) / len }] }, 2);
}
check('a shot that meets nothing leaves the field', s.events.some((e) => e.type === 'missed') && s.run.shots.length === 0 && s.run.pearls.length === 3);
check('the shooter\'s pearls swap', swap(run0).run.load.join() === [...run0.load].reverse().join());
s = play(shotAt((scene([0, 0])), 0, 0, false), 0.5);
check('the last pearls gone: the track is cleared, with its bonus', s.run.over === 'won' && s.events.some((e) => e.type === 'cleared') && s.run.points === MATCH * POINTS.pearl + POINTS.clear);

// ---------------------------------------------------------------- the end

const lostRun = { ...scene([0, 1, 2, 3], TRACKS[0].length - 40), speed: 60 };
s = play(lostRun, 3);
check('the head at the treasure: lost, the snake slides into it and is gone', s.events.some((e) => e.type === 'reached') && s.run.over === 'lost' && s.run.pearls.length === 0);

// ---------------------------------------------------------------- whole games through the machine

/** How long a run of `colour` a shot makes where it meets pearl `i` at `at`. */
function runIfShot(run: Run, i: number, at: Pt, colour: number): number {
    const t = TRACKS[run.track];
    const q = pointAt(t, run.pearls[i].s);
    const ahead = (at.x - q.x) * Math.cos(q.angle) + (at.y - q.y) * Math.sin(q.angle) > 0;
    const pearls: Pearl[] = run.pearls;
    const touch = (a: number) => a >= 0 && a + 1 < pearls.length && pearls[a + 1].s - pearls[a].s <= GAP + 0.5;
    // the new pearl comes between `left` and `right`; it touches the hit one, the other only if they touched
    const left = ahead ? i : i - 1;
    const right = ahead ? i + 1 : i;
    let n = 1;
    if (ahead || touch(i - 1))
        for (let k = left; k >= 0 && pearls[k].colour === colour; k--) {
            n++;
            if (!touch(k - 1)) break;
        }
    if (!ahead || touch(i))
        for (let k = right; k < pearls.length && pearls[k].colour === colour; k++) {
            n++;
            if (!touch(k)) break;
        }
    return n;
}

/** The bot's move: the best angle for the shooter's pearl (or the next one after a swap); null = nothing worth it. */
function botMove(run: Run, careful: boolean): { angle: number; swap: boolean } | null {
    const t = TRACKS[run.track];
    const o = t.shooter;
    let best: { angle: number; swap: boolean; score: number } | null = null;
    for (const [k, colour] of run.load.entries()) {
        for (const p of run.pearls) {
            if (p.s < 0 || p.s > t.length) continue;
            for (const nudge of [-0.6, 0, 0.6]) {
                const q = pointAt(t, p.s + nudge * GAP);
                const angle = Math.atan2(q.y - o.y, q.x - o.x);
                const hit = aimHit(run, angle);
                if (!hit) continue;
                const n = runIfShot(run, hit.i, hit.at, colour);
                const danger = run.pearls[hit.i].s / t.length;
                const score = (n >= MATCH ? 100 + n * 10 : n === 2 ? 10 : 0) + danger * 20 - k * 5;
                if (!best || score > best.score) best = { angle, swap: k === 1, score };
            }
        }
    }
    if (!best) return null;
    if (best.score < 10 && careful) return null;
    return best;
}

/** An angle where a shot meets nothing (to get rid of a useless pearl). */
function emptyAngle(run: Run): number | null {
    for (let a = 0; a < 64; a++) {
        const angle = (a / 64) * Math.PI * 2;
        if (!aimHit(run, angle)) return angle;
    }
    return null;
}

interface Outcome {
    won: boolean;
    seconds: number;
    shots: number;
    score: number;
}

/** How the bot plays like a person on a phone: a shot every this many s, its aim off by up to this much, rad. */
const HUMAN = { every: Number(process.env.SNAKE_EVERY ?? 1.5), error: Number(process.env.SNAKE_ERROR ?? 0.03) };

/** A whole track through the machine: the bot shooting every `every` s with its aim off by up to `error` (`random` = at any pearl in sight). */
function game(mode: SnakeMode, stage: number, seed: number, bot: 'good' | 'random' | 'idle', every = HUMAN.every, error = HUMAN.error): Outcome {
    const logic = new PearlSnakeLogic();
    let won = false;
    let lost = false;
    let score = 0;
    logic.on$('cleared').subscribe((e) => ((won = true), (score = e.score)));
    logic.on$('lost').subscribe((e) => ((lost = true), (score = e.score)));
    logic.start({ mode, seed });
    toStage(logic, stage);
    won = false;
    let time = 0;
    let wait = 1.2;
    let shots = 0;
    let rng = seed;
    const rnd = () => ((rng = (rng * 1103515245 + 12345) >>> 0) / 4294967296);
    while (!won && !lost && time < 900) {
        logic.send({ type: 'TICK', dt: 1 / 60 });
        time += 1 / 60;
        wait -= 1 / 60;
        const ctx = logic.snapshot.context;
        if (wait > 0 || bot === 'idle' || !logic.snapshot.hasTag('playing') || ctx.run.shots.length) continue;
        wait = every;
        if (bot === 'random') {
            const inSight = ctx.run.pearls.filter((p) => p.s >= 0);
            if (!inSight.length) continue;
            const q = pointAt(TRACKS[ctx.run.track], inSight[Math.floor(rnd() * inSight.length)].s);
            const o = TRACKS[ctx.run.track].shooter;
            logic.send({ type: 'SHOOT', angle: Math.atan2(q.y - o.y, q.x - o.x) });
            shots++;
            continue;
        }
        const move = botMove(ctx.run, true);
        if (move) {
            if (move.swap) logic.send({ type: 'SWAP' });
            logic.send({ type: 'SHOOT', angle: move.angle + (rnd() * 2 - 1) * error });
            shots++;
            continue;
        }
        const away = emptyAngle(ctx.run);
        logic.send(away === null ? { type: 'SHOOT', angle: botMove(ctx.run, false)?.angle ?? 0 } : { type: 'SHOOT', angle: away });
        shots++;
    }
    logic.stop();
    return { won, seconds: time, shots, score };
}

/** Puts the machine on the `stage`-th track: the tracks before it emptied by hand and cleared, then NEXT. */
function toStage(logic: PearlSnakeLogic, stage: number): void {
    for (let k = 0; k < stage; k++) {
        logic.snapshot.context.run.pearls = [];
        logic.send({ type: 'TICK', dt: 1 / 60 });
        logic.send({ type: 'NEXT' });
    }
}

const SEEDS = [11, 23, 37];
for (const mode of MODES) {
    const results: string[] = [];
    let wins = 0;
    let all = 0;
    let idleTimes: number[] = [];
    for (let stage = 0; stage < TRACKS.length; stage++) {
        for (const seed of SEEDS) {
            const o = game(mode, stage, seed, 'good');
            all++;
            if (o.won) wins++;
            results.push(`${TRACKS[stage].id[0]}${o.won ? '✓' : '✗'}${Math.round(o.seconds)}`);
        }
        idleTimes.push(game(mode, stage, 5, 'idle').seconds);
    }
    const rate = wins / all;
    const need = { easy: 0.9, medium: 0.75, hard: 0.5 }[mode];
    check(`${mode}: the bot (a shot every ${HUMAN.every} s, aim ±${HUMAN.error} rad) clears most tracks`, rate >= need, `${wins}/${all} · ${results.join(' ')}`);
    check(`${mode}: without shooting the snake reaches the treasure in 1–4 minutes`, idleTimes.every((t) => t > 50 && t < 260), idleTimes.map((t) => `${Math.round(t)} s`).join(', '));
    idleTimes = [];
}
const slow = TRACKS.flatMap((_, stage) => SEEDS.map((seed) => game('hard', stage, seed, 'good', 2.5, 0.06).won));
check('hard: a slow player (a shot every 2.5 s, aim ±0.06 rad) loses some tracks', slow.filter(Boolean).length <= slow.length * 0.75, `wins ${slow.filter(Boolean).length}/${slow.length}`);
const randomWins = SEEDS.filter((seed) => game('medium', 0, seed, 'random').won).length;
check('shooting at random pearls loses', randomWins === 0, `${randomWins}/${SEEDS.length}`);

// the score and the next track through the machine
{
    const logic = new PearlSnakeLogic();
    const stages: number[] = [];
    logic.on$('stage').subscribe((e) => stages.push(e.stage));
    logic.start({ mode: 'easy', seed: 7 });
    logic.snapshot.context.run.pearls = [];
    logic.send({ type: 'TICK', dt: 1 / 60 });
    const wonNow = logic.snapshot.hasTag('won');
    logic.send({ type: 'NEXT' });
    const ctx = logic.snapshot.context;
    check('a cleared track → won; NEXT: the next track, its bonus kept', wonNow && logic.snapshot.hasTag('playing') && ctx.stage === 1 && ctx.total === POINTS.clear && stages.join() === '0,1');
    logic.send({ type: 'PLAY', mode: 'hard', seed: 9 });
    check('PLAY: a new game from the first track', logic.snapshot.context.stage === 0 && logic.snapshot.context.total === 0 && logic.snapshot.context.mode === 'hard');
    logic.stop();
}

console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
process.exit(failures ? 1 : 0);
