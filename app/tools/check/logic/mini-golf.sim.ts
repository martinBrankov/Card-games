/** „Мини голф“: the holes' data, the rules, and a robot golfer playing all nine holes with the physics (each must be finishable). Run with `node tools/check/logic.mjs mini-golf`. */
import { World, type Body } from '../../../src/game/physics';
import { BallWatch, COURSE, buildHole, placeBall, type BallState } from '../../../src/game/mini-golf/course';
import { HOLES, MAX_STROKES, TOTAL_PAR, inside, resultName, type Hole, type Point } from '../../../src/game/mini-golf/holes';
import { MiniGolfLogic } from '../../../src/game/mini-golf/MiniGolfLogic';
import { createContext, holeDone, next, shot, water } from '../../../src/game/mini-golf/moves';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('9 holes, par 27–30', HOLES.length === 9 && TOTAL_PAR >= 27 && TOTAL_PAR <= 30, `par ${TOTAL_PAR}`);
const clear = (p: Point, hole: Hole) =>
    inside(p, hole.green) &&
    !(hole.water ?? []).some((a) => inside(p, a)) &&
    !(hole.sand ?? []).some((a) => inside(p, a)) &&
    !(hole.bumpers ?? []).some((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.r + 10) &&
    !(hole.blocks ?? []).some((b) => Math.abs(b.x - p.x) < b.w / 2 + 8 && Math.abs(b.y - p.y) < b.h / 2 + 8);
check('every tee and cup lies on clear green', HOLES.every((h) => clear(h.tee, h) && clear(h.cup, h)));
check('result names', resultName(1, 3) === 'Хоул-ин-уан!' && resultName(2, 3) === 'Бърди' && resultName(3, 3) === 'Пар' && resultName(5, 3) === 'Двоен боуги');
{
    let ctx = createContext({ best: 40 });
    ctx = shot(ctx).context;
    ctx = water(ctx).context;
    check('a shot and a splash: two strokes', ctx.strokes === 2);
    const done = holeDone({ ...ctx, strokes: 9 }, false);
    check('a hole counts at most 8 strokes', done.context.cards[0] === MAX_STROKES);
    let end = { ...createContext({ best: 40 }), hole: 8, cards: [2, 3, 3, 3, 3, 3, 3, 4, 4] };
    const over = next(end);
    check('after the 9th hole: total, par and a new record', over.events[0].type === 'over' && over.events[0].total === 28 && over.events[0].record && over.context.best === 28);
    end = { ...end, best: 20 };
    check('… no record above the best', next(end).events[0].type === 'over' && !(next(end).events[0] as { record: boolean }).record);
}
{
    const logic = new MiniGolfLogic();
    const holes: number[] = [];
    logic.on$('hole').subscribe((e) => holes.push(e.hole));
    logic.start({});
    logic.send({ type: 'SHOT' });
    logic.send({ type: 'SUNK' });
    logic.send({ type: 'NEXT' });
    check('the machine: shot, sunk, next hole', holes.join() === '0,1' && logic.snapshot?.hasTag('aiming') === true && logic.snapshot.context.cards[0] === 1);
    for (let i = 0; i < 8; i++) {
        logic.send({ type: 'SHOT' });
        logic.send({ type: 'STOPPED' });
    }
    check('… after 8 strokes the hole ends by itself', logic.snapshot?.hasTag('holeDone') === true && logic.snapshot.context.cards[1] === 8);
    logic.destroy();
}

/** A world of `hole` with the ball at `at` and the windmill turned as in `from`. */
function setUp(hole: Hole, at: Point, millAngle = 0): { world: World; ball: Body } {
    const world = new World({ hz: 120, iterations: 6 });
    const bodies = buildHole(world, hole);
    bodies.windmill.forEach((s, i) => (s.angle = millAngle + (i * Math.PI) / 2));
    return { world, ball: placeBall(world, at) };
}

/** Rolls a shot to its end: where the ball stops (or the cup / water). */
function roll(hole: Hole, at: Point, vx: number, vy: number, millAngle: number): { state: BallState; at: Point; mill: number; time: number } {
    const { world, ball } = setUp(hole, at, millAngle);
    ball.setVelocity(vx, vy);
    const watch = new BallWatch();
    let t = 0;
    for (; t < 8; t += 1 / 60) {
        world.step(1 / 60);
        const state = watch.read(ball, hole, 1 / 60);
        if (state !== 'rolling') return { state, at: { x: ball.x, y: ball.y }, mill: millAngle + (hole.windmill?.spin ?? 0) * (t + 1 / 60), time: t };
    }
    return { state: 'stopped', at: { x: ball.x, y: ball.y }, mill: millAngle + (hole.windmill?.spin ?? 0) * t, time: t };
}

/** The robot golfer: tries 24 directions × 3 strengths each stroke, keeps the one ending nearest the cup (straight-line distance, a penalty through water). */
function playHole(hole: Hole): { strokes: number; sunk: boolean } {
    let at = hole.tee;
    let mill = 0;
    for (let strokes = 1; strokes <= MAX_STROKES; strokes++) {
        let best: { score: number; result: ReturnType<typeof roll> } | null = null;
        for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            for (const power of [0.35, 0.6, 0.9]) {
                const result = roll(hole, at, Math.cos(a) * power * COURSE.maxSpeed, Math.sin(a) * power * COURSE.maxSpeed, mill);
                const score = result.state === 'cup' ? -1000 : result.state === 'water' ? 1e6 : Math.hypot(result.at.x - hole.cup.x, result.at.y - hole.cup.y);
                if (!best || score < best.score) best = { score, result };
            }
        }
        if (!best) break;
        if (best.result.state === 'cup') return { strokes, sunk: true };
        at = best.result.at;
        mill = best.result.mill;
    }
    return { strokes: MAX_STROKES, sunk: false };
}

const card = HOLES.map((h) => ({ name: h.name, par: h.par, ...playHole(h) }));
const unfinished = card.filter((c) => !c.sunk).map((c) => c.name);
check('the robot golfer finishes every hole', unfinished.length === 0, card.map((c) => `${c.name} ${c.strokes}/${c.par}`).join(' · '));
check('… within par + 3 on each', card.every((c) => c.strokes <= c.par + 3));
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
