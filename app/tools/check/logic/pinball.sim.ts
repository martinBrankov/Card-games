/** „Пинбол“: points and balls, the launch, the flippers, the kicks, drains, and a robot flipper player. Run with `node tools/check/logic.mjs pinball`. */
import { World, type Body } from '../../../src/game/physics';
import { createContext, drain, hit } from '../../../src/game/pinball/moves';
import { BALLS, POINTS, TARGETS_BONUS } from '../../../src/game/pinball/rules';
import { PIN, buildTable, capBall, drained, driveFlipper, kick, launchBall, type FlipperSide } from '../../../src/game/pinball/table';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

{
    let ctx = createContext({ best: 500 });
    ctx = hit(ctx, 'bumper', 0).context;
    ctx = hit(ctx, 'target', 0).context;
    ctx = hit(ctx, 'target', 2).context;
    check('points for a bumper and two targets, the targets stay lit', ctx.score === POINTS.bumper + 2 * POINTS.target && ctx.lit.join() === 'true,false,true');
    const all = hit(ctx, 'target', 1);
    check('the third target: the bonus and the targets go dark', all.context.score === ctx.score + POINTS.target + TARGETS_BONUS && all.context.lit.every((l) => !l) && all.events[0].type === 'scored' && all.events[0].bonus);
    let balls = all.context;
    for (let i = 1; i < BALLS; i++) balls = drain(balls).context;
    const end = drain(balls);
    check(`after ${BALLS} drains: over with a record`, end.events.some((e) => e.type === 'over' && e.record && e.best === balls.score));
}

interface Run {
    world: World;
    ball: Body;
    flippers: Record<FlipperSide, Body>;
    up: Record<FlipperSide, boolean>;
    bumpers: Body[];
    kickers: Body[];
}

function setUp(seed: number): Run {
    const world = new World({ hz: PIN.hz, iterations: 8 });
    const table = buildTable(world);
    const run: Run = { world, ball: launchBall(world, seeded(seed)), flippers: table.flippers, up: { left: false, right: false }, bumpers: table.bumpers, kickers: table.kickers };
    world.beforeStep = (h) => {
        for (const side of ['left', 'right'] as const) driveFlipper(run.flippers[side], side, run.up[side], h);
        capBall(run.ball);
    };
    return run;
}

/** One frame (1/60 s) with the kicks the game adds. */
function frame(run: Run): void {
    const events = run.world.step(1 / 60);
    for (const c of events.began) {
        const other = c.a === run.ball ? c.b : c.b === run.ball ? c.a : null;
        if (other?.tag === 'bumper') kick(run.ball, other, PIN.bumperKick);
        if (other?.tag === 'kicker' && c.speed > 60) kick(run.ball, other, PIN.kickerKick);
    }
}

// Drop into both side lanes, including the former wedge between kicker and guide.
for (const right of [false, true]) {
    for (const x of [18, 21, 22]) {
        const run = setUp(1);
        run.ball.x = right ? PIN.laneX + 6 - x : x;
        run.ball.y = 373;
        run.ball.setVelocity(0, 0);
        for (let i = 0; i < 90 && run.ball.y < 445; i++) frame(run);
        check(`side lane clears: ${right ? 'right' : 'left'} at ${x}`, run.ball.y >= 445);
    }
}

const inside = (b: Body) => b.x > 0 && b.x < PIN.width && b.y > 0;
{
    const run = setUp(1);
    let entered = false;
    let t = 0;
    for (; t < 3 && !entered; t += 1 / 60) {
        frame(run);
        entered = run.ball.x < PIN.laneX - 10;
    }
    check('a launch goes up the lane, round the top and into the field', entered, `${t.toFixed(2)} s`);
}
{
    let drainedAll = true;
    let escaped = 0;
    for (let seed = 1; seed <= 6; seed++) {
        const run = setUp(seed);
        let t = 0;
        for (; t < 40 && !drained(run.ball); t += 1 / 60) {
            frame(run);
            if (!inside(run.ball) && !drained(run.ball)) escaped++;
        }
        if (!drained(run.ball)) drainedAll = false;
    }
    check('without flippers every ball drains in the end, none leaves the table', drainedAll && escaped === 0, `${escaped} frames outside`);
}
{
    const run = setUp(1);
    run.world.remove(run.ball);
    const flipper = run.flippers.left;
    run.ball = run.world.add({ shape: { type: 'circle', radius: PIN.ball }, x: PIN.pivots.left.x + 30, y: PIN.pivots.left.y - 2, restitution: 0.4, friction: 0.05, fixedRotation: true, tag: 'ball' });
    for (let i = 0; i < 12; i++) frame(run); // it settles on the lowered flipper
    run.up.left = true;
    let fastest = 0;
    for (let i = 0; i < 12; i++) {
        frame(run);
        fastest = Math.min(fastest, run.ball.vy);
    }
    check('raising a flipper throws the ball resting on it up', fastest < -600, `vy ${fastest.toFixed(0)} px/s, flipper at ${flipper.angle.toFixed(2)} rad`);
}
{
    const run = setUp(1);
    run.world.remove(run.ball);
    const b = run.bumpers[2];
    run.ball = run.world.add({ shape: { type: 'circle', radius: PIN.ball }, x: b.x, y: b.y - 40, vy: 200, restitution: 0.4, fixedRotation: true, tag: 'ball' });
    let fastest = 0;
    for (let i = 0; i < 30; i++) {
        frame(run);
        fastest = Math.max(fastest, run.ball.speed);
    }
    check('a pop bumper throws the ball away', fastest > 400, `up to ${fastest.toFixed(0)} px/s`);
}
/** Seconds a ball stays in play, with or without a robot flipping when the ball comes near a flipper. */
function life(seed: number, robot: boolean): number {
    const run = setUp(seed);
    let t = 0;
    for (; t < 60 && !drained(run.ball); t += 1 / 60) {
        if (robot) {
            const near = (side: FlipperSide) => {
                const p = PIN.pivots[side];
                const dx = side === 'left' ? run.ball.x - p.x : p.x - run.ball.x;
                return run.ball.vy > -50 && dx > -8 && dx < PIN.flipper.length + 4 && run.ball.y > p.y - 44 && run.ball.y < p.y + 14;
            };
            run.up.left = near('left');
            run.up.right = near('right');
        }
        frame(run);
    }
    return t;
}
const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
const idle = seeds.reduce((s, seed) => s + life(seed, false), 0) / seeds.length;
const played = seeds.reduce((s, seed) => s + life(seed, true), 0) / seeds.length;
check('a robot that flips keeps the ball much longer than no flipping', played > idle * 2, `idle ${idle.toFixed(1)} s, robot ${played.toFixed(1)} s`);
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
