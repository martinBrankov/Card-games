/** „Билярд“: eight-ball rules, the table's physics (rack, break, pockets) and whole bot-vs-bot games. Run with `node tools/check/logic.mjs billiards`. */
import { World } from '../../../src/game/physics';
import { chooseShot } from '../../../src/game/billiards/bot';
import { createContext, left, settle } from '../../../src/game/billiards/moves';
import { foulOf } from '../../../src/game/billiards/rules';
import { CLOTH, FOOT_SPOT, HEAD_SPOT, POCKETS, ShotTracker, TABLE, addBall, buildTable, freeSpot, numberOf, rack } from '../../../src/game/billiards/table';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

// ---- rules
check('foul: scratch, no hit, first hit of the other group, the 8 too early', foulOf({ pocketed: [], firstHit: 3, scratch: true }, 'solids', 7) === 'scratch' && foulOf({ pocketed: [], firstHit: null, scratch: false }, null, 7) === 'noHit' && foulOf({ pocketed: [], firstHit: 12, scratch: false }, 'solids', 7) === 'wrongFirst' && foulOf({ pocketed: [], firstHit: 8, scratch: false }, 'solids', 3) === 'wrongFirst');
check('… the 8 first is fine once the group is cleared', foulOf({ pocketed: [], firstHit: 8, scratch: false }, 'stripes', 0) === null);
{
    const start = createContext();
    let step = settle(start, { pocketed: [3, 12], firstHit: 1, scratch: false });
    check('a break that pots keeps the turn, the table stays open', step.context.turn === 'player' && step.context.groups.player === null && !step.context.breakShot);
    step = settle(step.context, { pocketed: [11], firstHit: 11, scratch: false });
    check('the first pot after the break gives the groups', step.context.groups.player === 'stripes' && step.context.groups.bot === 'solids' && step.context.turn === 'player' && step.events.some((e) => e.type === 'groups'));
    step = settle(step.context, { pocketed: [], firstHit: 2, scratch: false });
    check('hitting the other group first is a foul: the turn and the cue ball go to Георги', step.context.turn === 'bot' && step.context.ballInHand && step.context.lastFoul === 'wrongFirst');
    const early = settle({ ...step.context, turn: 'bot' }, { pocketed: [8], firstHit: 1, scratch: false });
    check('the 8 before the group is cleared loses', early.context.winner === 'player' && early.events.some((e) => e.type === 'over' && e.reason === 'eightEarly'));
    const cleared = { ...step.context, turn: 'player' as const, onTable: [1, 2, 8] };
    const win = settle(cleared, { pocketed: [8], firstHit: 8, scratch: false });
    check('the 8 after clearing the group wins', win.context.winner === 'player' && win.events.some((e) => e.type === 'over' && e.reason === 'eight'));
    const scratch8 = settle(cleared, { pocketed: [8], firstHit: 8, scratch: true });
    check('… but with the cue ball in a pocket it loses', scratch8.context.winner === 'bot');
    const breakEight = settle(start, { pocketed: [8], firstHit: 1, scratch: false });
    check('the 8 on the break comes back (no win, no loss)', breakEight.context.winner === null && breakEight.context.onTable.includes(8) && breakEight.events.some((e) => e.type === 'settled' && e.respot8));
}

// ---- the table
{
    const world = new World({ hz: TABLE.hz });
    buildTable(world);
    const balls = rack(world, seeded(1));
    let gap = Infinity;
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) gap = Math.min(gap, Math.hypot(balls[i].x - balls[j].x, balls[i].y - balls[j].y) - 2 * TABLE.ball);
    check('the rack: 15 balls, none overlapping, the 8 in the middle', balls.length === 15 && gap >= 0 && numberOf(balls[4]) === 8, `closest gap ${gap.toFixed(2)} px`);
    const cue = addBall(world, 0, HEAD_SPOT.x, HEAD_SPOT.y);
    cue.setVelocity(0, -TABLE.maxSpeed);
    const tracker = new ShotTracker();
    let t = 0;
    for (; t < 15 && !tracker.done; t += 1 / 60) tracker.read(world, world.step(1 / 60), 1 / 60);
    const onCloth = world.bodies.filter((b) => b.tag === 'ball').every((b) => b.x > CLOTH.left - 1 && b.x < CLOTH.right + 1 && b.y > CLOTH.top - 1 && b.y < CLOTH.bottom + 1);
    check('a full break: the balls scatter, settle, none leave the cloth', tracker.done && onCloth && tracker.result.firstHit !== null, `${t.toFixed(1)} s, potted [${tracker.result.pocketed.join(',')}]${tracker.result.scratch ? ' + scratch' : ''}`);
}
{
    let fell = 0;
    for (const pocket of POCKETS) {
        const world = new World({ hz: TABLE.hz });
        buildTable(world);
        const start = { x: TABLE.width / 2 + (pocket.x < TABLE.width / 2 ? -40 : 40), y: TABLE.height / 2 + (pocket.y < TABLE.height / 2 - 10 ? -120 : pocket.y > TABLE.height / 2 + 10 ? 120 : 0) };
        const ball = addBall(world, 5, start.x, start.y);
        const a = Math.atan2(pocket.y - start.y, pocket.x - start.x);
        ball.setVelocity(Math.cos(a) * 700, Math.sin(a) * 700);
        const tracker = new ShotTracker();
        for (let t = 0; t < 6 && !tracker.done; t += 1 / 60) tracker.read(world, world.step(1 / 60), 1 / 60);
        if (tracker.result.pocketed.includes(5)) fell++;
    }
    check('a ball rolled at each of the 6 pockets falls in', fell === 6, `${fell}/6`);
}
{
    const world = new World({ hz: TABLE.hz });
    buildTable(world);
    addBall(world, 3, HEAD_SPOT.x, HEAD_SPOT.y);
    const spot = freeSpot(world, HEAD_SPOT);
    check('the cue ball after a foul goes to a free place near the head spot', Math.hypot(spot.x - HEAD_SPOT.x, spot.y - HEAD_SPOT.y) > 2 * TABLE.ball && Math.hypot(spot.x - HEAD_SPOT.x, spot.y - HEAD_SPOT.y) < 40);
}

// ---- whole games, Георги against Георги
function game(seed: number, level: string): { shots: number; winner: string | null; fouls: number; pots: number } {
    const random = seeded(seed);
    const world = new World({ hz: TABLE.hz });
    buildTable(world);
    rack(world, random);
    addBall(world, 0, HEAD_SPOT.x, HEAD_SPOT.y);
    let ctx = createContext({ level });
    let fouls = 0;
    let pots = 0;
    while (ctx.winner === null && ctx.shots < 150) {
        const group = ctx.groups[ctx.turn];
        const shot = ctx.breakShot ? { angle: -Math.PI / 2 + (random() - 0.5) * 0.02, speed: TABLE.maxSpeed } : chooseShot(world, group, left(ctx, group), level, random);
        const cue = world.bodies.find((b) => numberOf(b) === 0);
        cue?.setVelocity(Math.cos(shot.angle) * shot.speed, Math.sin(shot.angle) * shot.speed);
        ctx = { ...ctx, shots: ctx.shots + 1 };
        const tracker = new ShotTracker();
        for (let t = 0; t < 20 && !tracker.done; t += 1 / 30) tracker.read(world, world.step(1 / 30), 1 / 30);
        const step = settle(ctx, tracker.result);
        ctx = step.context;
        if (ctx.lastFoul) fouls++;
        pots += tracker.result.pocketed.length;
        if (!world.bodies.some((b) => numberOf(b) === 0)) {
            const p = freeSpot(world, HEAD_SPOT);
            addBall(world, 0, p.x, p.y);
        }
        if (step.events.some((e) => e.type === 'settled' && e.respot8)) {
            const p = freeSpot(world, FOOT_SPOT);
            addBall(world, 8, p.x, p.y);
        }
    }
    return { shots: ctx.shots, winner: ctx.winner, fouls, pots };
}
for (const [seed, level] of [[3, 'hard'], [8, 'medium'], [21, 'easy']] as const) {
    const g = game(seed, level);
    check(`Георги vs Георги (${level}): the game ends with a winner`, g.winner !== null, `${g.shots} shots, ${g.pots} balls potted, ${g.fouls} fouls, winner ${g.winner}`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
