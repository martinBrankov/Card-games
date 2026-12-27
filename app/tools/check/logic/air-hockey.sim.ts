/** „Аерохокей“: score rules, the rink's physics (goals, no escapes, the crossing prediction) and Георги's saves per level. Run with `node tools/check/logic.mjs air-hockey`. */
import { World } from '../../../src/game/physics';
import { createContext, goal } from '../../../src/game/air-hockey/moves';
import { BOT_LEVELS, HOME, ICE, MID_Y, RINK, TABLE_FRAME, botTarget, buildRink, capPuck, crossingX, driveMallet, goalOf } from '../../../src/game/air-hockey/rink';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const CX = RINK.width / 2;

check('full frame fits the 2x artwork', (RINK.width + 2 * TABLE_FRAME.x) * 2 === 648 && (RINK.height + 2 * TABLE_FRAME.y) * 2 === 1124);
check('ice rails align with the artwork', ICE.left + TABLE_FRAME.x === 31 && ICE.right + TABLE_FRAME.x === 293 && ICE.top + TABLE_FRAME.y === 35 && ICE.bottom + TABLE_FRAME.y === 527);

{
    let ctx = createContext();
    let step = goal(ctx, 'player');
    check('a goal counts and the one who conceded serves', step.context.score.player === 1 && step.context.serve === 'bot');
    ctx = { ...step.context, score: { player: 6, bot: 3 } };
    step = goal(ctx, 'player');
    check('the 7th goal wins', step.context.winner === 'player' && step.events.some((e) => e.type === 'over'));
    check('no goals after the end', goal(step.context, 'bot').context === step.context);
}
const rink = () => {
    const world = new World({ hz: RINK.hz, iterations: 8 });
    const bodies = buildRink(world);
    bodies.mallets.player.x = -500; // out of the way
    bodies.mallets.bot.x = -500;
    return { world, ...bodies };
};
{
    const { world, puck } = rink();
    puck.x = CX + 10;
    puck.y = MID_Y;
    puck.setVelocity(0, -900);
    let scored = null;
    for (let i = 0; i < RINK.hz * 2 && !scored; i++) {
        world.run(1);
        scored = goalOf(puck);
    }
    check('a puck straight into the top goal is a goal for the player', scored === 'player');
}
{
    const { world, puck } = rink();
    puck.x = CX + RINK.goal + 30;
    puck.y = MID_Y;
    puck.setVelocity(0, -900);
    let scored = null;
    let bounced = false;
    for (let i = 0; i < RINK.hz * 0.6 && !scored && !bounced; i++) {
        world.run(1);
        scored = goalOf(puck);
        bounced = puck.vy > 0;
    }
    check('a puck beside the mouth bounces off the end wall, no goal', scored === null && bounced);
}
{
    const { world, puck } = rink();
    const random = seeded(4);
    let out = 0;
    for (let shot = 0; shot < 40; shot++) {
        puck.x = ICE.left + 30 + random() * (ICE.right - ICE.left - 60);
        puck.y = MID_Y + (random() - 0.5) * 200;
        const a = random() * Math.PI * 2;
        puck.setVelocity(Math.cos(a) * RINK.puckMax, Math.sin(a) * RINK.puckMax);
        for (let i = 0; i < RINK.hz / 2; i++) {
            world.run(1);
            capPuck(puck);
            if (goalOf(puck)) break;
            if (puck.x < ICE.left - 1 || puck.x > ICE.right + 1 || puck.y < ICE.top - 40 || puck.y > ICE.bottom + 40) {
                out++;
                break;
            }
        }
    }
    check('40 hard shots in every direction: the puck never leaves the rink', out === 0, `${out} out`);
}
{
    const { world, puck } = rink();
    puck.x = CX - 60;
    puck.y = MID_Y + 50;
    puck.setVelocity(700, -900);
    puck.damping = 0;
    const predicted = crossingX(puck, HOME.bot.y);
    let actual: number | null = null;
    for (let i = 0; i < RINK.hz * 2 && actual === null; i++) {
        const before = puck.y;
        world.run(1);
        if (before > HOME.bot.y && puck.y <= HOME.bot.y) actual = puck.x;
    }
    check('the crossing prediction with a side-wall bounce is right', predicted !== null && actual !== null && Math.abs(predicted - actual) < 6, `predicted ${predicted?.toFixed(1)}, actual ${actual?.toFixed(1)}`);
}

/** Георги keeps 40 shots from the lower half at random points of his goal: how many he stops. */
function saves(level: string, seed: number): number {
    const random = seeded(seed);
    let stopped = 0;
    for (let shot = 0; shot < 40; shot++) {
        const { world, puck, mallets } = rink();
        mallets.bot.x = HOME.bot.x;
        mallets.bot.y = HOME.bot.y;
        const wobble = random();
        world.beforeStep = (h) => {
            driveMallet(mallets.bot, botTarget(puck, mallets.bot, level, wobble), BOT_LEVELS[level].speed, h);
            capPuck(puck);
        };
        puck.x = ICE.left + 40 + random() * (ICE.right - ICE.left - 80);
        puck.y = MID_Y + 60 + random() * 120;
        const aimX = CX + (random() - 0.5) * 2 * (RINK.goal - 14);
        const a = Math.atan2(ICE.top - 10 - puck.y, aimX - puck.x) + (random() - 0.5) * 0.1;
        const speed = 750 + random() * 350;
        puck.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
        let scored = false;
        for (let i = 0; i < RINK.hz * 2.5 && !scored; i++) {
            world.run(1);
            scored = goalOf(puck) === 'player';
        }
        if (!scored) stopped++;
    }
    return stopped;
}
const easy = saves('easy', 9);
const medium = saves('medium', 9);
const hard = saves('hard', 9);
check('Георги: easy lets many in, hard stops most, medium between', easy <= 28 && hard >= 30 && easy < medium && medium < hard, `easy ${easy}/40, medium ${medium}/40, hard ${hard}/40`);
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
