/** „Тухлички“: stages, the push-out, bounces off walls and the paddle, bricks cracking and breaking, capsules, lives, clearing, and a bot that follows the ball. Run with `node tools/check/logic.mjs bricks`. */
import { BricksLogic } from '../../../src/game/bricks/BricksLogic';
import { advance, aimAt, createContext, launch, paddleWidth } from '../../../src/game/bricks/moves';
import { BALL_R, BRICK, FIELD, LEVELS, PADDLE, STAGES, bricksLeft, overlap, stageBricks } from '../../../src/game/bricks/rules';
import type { BricksContext } from '../../../src/game/bricks/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    check('every stage row has 10 places and the bricks fit the field', STAGES.every((s) => s.rows.every((r) => r.length === BRICK.cols)) && STAGES.every((_, i) => stageBricks(i, true).every((b) => b.x >= 0 && b.x + BRICK.width <= FIELD.width && b.y + BRICK.height < PADDLE.y - 120)));
    check('steel only on hard (else 2-hit bricks)', stageBricks(4, true).some((b) => b.hits < 0) && stageBricks(4, false).every((b) => b.hits > 0));
    const o = overlap(100 - 5, 50, 7, 100, 40, 33, 15);
    check('a ball touching a brick from the left is pushed out to the left', o !== null && o.nx === -1 && o.ny === 0 && Math.abs(o.depth - 2) < 1e-9);
    const u = overlap(110, 40 + 15 + 5, 7, 100, 40, 33, 15);
    check('…from below, pushed down', u !== null && u.ny === 1 && u.nx === 0);
}
{
    let c = createContext({ level: 'easy', seed: 3 });
    c = aimAt(c, 40).context;
    c = advance(c, 0.2).context;
    check('the paddle follows the finger, the resting ball with it', Math.abs(c.paddle - 40) < 1 && Math.abs(c.ball.x - 40) < 1 && c.ball.stuck);
    c = launch(c).context;
    check('a launch sends the ball up', !c.ball.stuck && c.ball.vy < 0);
    let walls = 0;
    let s = advance(c, 0.6);
    walls += s.events.filter((e) => e.type === 'bounced' && e.on === 'wall').length;
    check('it bounces off a wall', walls > 0 || s.context.ball.x > 40);
    // the paddle bounce: a ball falling onto the right edge goes out to the right
    const fall: BricksContext = { ...createContext({ level: 'easy', seed: 3 }), ball: { x: FIELD.width / 2 + 30, y: PADDLE.y - 20, vx: 0, vy: 300, stuck: false } };
    s = advance(fall, 0.05);
    check('the paddle edge sends the ball out at an angle', s.events.some((e) => e.type === 'bounced' && e.on === 'paddle') && s.context.ball.vx > 100 && s.context.ball.vy < 0);
    // a brick right above the ball cracks / breaks
    const b = createContext({ level: 'easy', seed: 3 });
    const brick = b.bricks[0];
    // alone with one more brick far away (the row below would be hit first)
    const up: BricksContext = { ...b, bricks: [brick, { ...brick, x: brick.x + 200 }], ball: { x: brick.x + BRICK.width / 2, y: brick.y + BRICK.height + BALL_R + 3, vx: 0, vy: -300, stuck: false } };
    s = advance(up, 0.03);
    check('a 1-hit brick breaks and the ball turns down', s.context.bricks[0].hits === 0 && s.context.ball.vy > 0 && s.events.some((e) => e.type === 'hit' && e.broken) && s.context.score === 10);
    const miss: BricksContext = { ...b, ball: { x: 20, y: FIELD.height - 5, vx: 0, vy: 300, stuck: false }, paddle: 300, target: 300 };
    s = advance(miss, 0.1);
    check('a ball below the paddle costs a life and rests on the paddle again', s.context.lives === b.lives - 1 && s.context.ball.stuck && s.events.some((e) => e.type === 'lost'));
    const wide: BricksContext = { ...b, capsules: [{ id: 1, x: b.paddle, y: PADDLE.y - 20, kind: 'wide' }] };
    s = advance(wide, 0.2);
    check('a caught capsule widens the paddle', s.context.wide > 0 && paddleWidth(s.context) === PADDLE.wide && s.events.some((e) => e.type === 'caught'));
    const last: BricksContext = { ...b, bricks: [{ ...brick, hits: 1 }], ball: up.ball };
    s = advance(last, 0.03);
    check('breaking the last brick clears the stage with a bonus', s.context.cleared && s.events.some((e) => e.type === 'cleared') && s.context.score === 10 + 200);
}

/** Keeps the paddle under the ball (a little to one side, to aim), launches at once, goes on to the next stage. */
for (const level of Object.keys(LEVELS)) {
    const logic = new BricksLogic();
    logic.start({ level, seed: 7 + level.length });
    let stages = 0;
    let frames = 0;
    logic.on$('cleared').subscribe(() => stages++);
    while (!logic.snapshot!.hasTag('over') && stages < 3 && frames++ < 60 * 60 * 15) {
        const s = logic.snapshot!;
        if (s.hasTag('cleared')) {
            logic.send({ type: 'NEXT' });
            continue;
        }
        const ctx = s.context;
        const offset = ((frames >> 7) % 5 - 2) * 9;
        logic.send({ type: 'AIM', x: ctx.ball.x + offset });
        if (ctx.ball.stuck) logic.send({ type: 'LAUNCH' });
        logic.send({ type: 'TICK', dt: 1 / 60 });
    }
    const ctx = logic.snapshot!.context;
    check(`${level}: a bot following the ball clears 3 stages through the machine`, stages >= 3, `${stages} stages, ${Math.round(frames / 60)} s, lives ${ctx.lives}, score ${ctx.score}, bricks left ${bricksLeft(ctx.bricks)}`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
