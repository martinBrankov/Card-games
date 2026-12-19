/** „Снукър“: the rules (ball on, points, fouls, re-spots, the clearance, the re-spotted black), the table's physics and whole bot-vs-bot frames. Run with `node tools/check/logic.mjs snooker`. */
import { World } from '../../../src/game/physics';
import { SpinTracker, cast, cueAfterContact, pocketAt, type Spin } from '../../../src/game/cue-kit/spin';
import { chooseShot } from '../../../src/game/snooker/bot';
import { createContext, settle } from '../../../src/game/snooker/moves';
import { COLOUR_ID, judge, levelOf, remaining } from '../../../src/game/snooker/rules';
import { BAULK_Y, CLOTH, CUE_START, POCKETS, SPEC, SPOTS, ShotTracker, TABLE, addBall, buildTable, colourSpot, cueSpot, inD, numberOf, rack } from '../../../src/game/snooker/table';
import type { SnookerContext } from '../../../src/game/snooker/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const { yellow: Y, green: G, brown: BR, blue: BL, pink: P, black: K } = COLOUR_ID;
const shot = (pocketed: number[], firstHit: number | null, scratch = false) => ({ pocketed, firstHit, scratch });

// ---- judging one shot
check('a red potted with a red on: 1 point', judge('red', shot([3], 3)).points === 1 && judge('red', shot([3], 3)).foul === null);
check('two reds in one shot: 2 points', judge('red', shot([3, 7], 3)).points === 2);
check('a colour hit first with a red on: a foul worth at least 4 (the blue: 5)', judge('red', shot([], Y)).foul === 'wrongFirst' && judge('red', shot([], Y)).penalty === 4 && judge('red', shot([], BL)).penalty === 5);
check('a red on, a red hit and the pink potted: a foul worth 6', judge('red', shot([P], 2)).foul === 'wrongPot' && judge('red', shot([P], 2)).penalty === 6);
check('any colour on: the colour hit first is nominated and counts', judge('colour', shot([K], K)).points === 7 && judge('colour', shot([K], K)).nominated === 'black');
check('… another colour potted than the one hit first: a foul', judge('colour', shot([P], BL)).foul === 'wrongPot' && judge('colour', shot([P], BL)).penalty === 6);
check('… a red hit with a colour on: a foul', judge('colour', shot([], 4)).foul === 'wrongFirst');
check('in-off and no ball hit are fouls (at least 4)', judge('red', shot([2], 2, true)).foul === 'inOff' && judge('red', shot([2], 2, true)).penalty === 4 && judge('red', shot([], null)).foul === 'noHit');
check('the clearance: only the colour on counts', judge('green', shot([G], G)).points === 3 && judge('green', shot([], BR)).foul === 'wrongFirst' && judge('green', shot([], BR)).penalty === 4);

// ---- the frame's steps
{
    const start = createContext({ level: 'medium' });
    check('a full frame: 15 reds and 6 colours, a red on, 147 points on the table', start.onTable.length === 21 && start.on === 'red' && remaining(start.onTable, 'red') === 147);
    let step = settle(start, shot([2], 2));
    check('a red potted: 1 point, the player stays, a colour on', step.context.scores.player === 1 && step.context.turn === 'player' && step.context.on === 'colour' && step.context.breakPoints === 1);
    step = settle(step.context, shot([K], K));
    check('then the black: 7 more, it goes back on its spot, a red on', step.context.scores.player === 8 && step.context.onTable.includes(K) && step.context.on === 'red' && step.events.some((e) => e.type === 'settled' && e.respot.includes(K)) && step.context.breakPoints === 8);
    step = settle(step.context, shot([], 4));
    check('a miss ends the visit: Георги comes to the table on a red, the break counts as the best', step.context.turn === 'bot' && step.context.on === 'red' && step.context.breakPoints === 0 && step.context.best.player === 8);
    step = settle(step.context, shot([], BL));
    check('Георги hits the blue first: the player gets 5 and comes back on a red', step.context.scores.player === 13 && step.context.turn === 'player' && step.context.lastFoul === 'wrongFirst');
    step = settle(step.context, shot([5], 5, true));
    check('a red with an in-off: no point, 4 to Георги, the red stays down, the cue ball in hand', step.context.scores.bot === 4 && !step.context.onTable.includes(5) && step.context.ballInHand && step.context.turn === 'bot');
    const foulColour = settle({ ...step.context, turn: 'player', on: 'red' }, shot([BL], 1));
    check('a colour potted in a foul goes back on its spot', foulColour.context.onTable.includes(BL) && foulColour.events.some((e) => e.type === 'settled' && e.respot.includes(BL)));
}
{
    // the last red, its colour, then the clearance in order
    const last: SnookerContext = { ...createContext({ level: 'medium' }), onTable: [6, Y, G, BR, BL, P, K] };
    let step = settle(last, shot([6], 6));
    check('the last red: a colour on next', step.context.on === 'colour' && step.context.onTable.length === 6);
    step = settle(step.context, shot([P], P));
    check('its colour comes back, then the clearance starts with the yellow', step.context.onTable.includes(P) && step.context.on === 'yellow');
    step = settle(step.context, shot([Y], Y));
    check('in the clearance a potted colour stays down, the next is the green', !step.context.onTable.includes(Y) && step.context.on === 'green');
    step = settle(step.context, shot([], G));
    check('a miss in the clearance: Георги on the green', step.context.turn === 'bot' && step.context.on === 'green');
}
{
    const blackOnly: SnookerContext = { ...createContext({ level: 'medium' }), onTable: [K], on: 'black', scores: { player: 40, bot: 36 } };
    const win = settle(blackOnly, shot([K], K));
    check('the black last: potted, the frame ends with the higher score', win.context.winner === 'player' && win.events.some((e) => e.type === 'over' && e.scores.player === 47));
    const foulEnd = settle({ ...blackOnly, scores: { player: 30, bot: 36 } }, shot([], null));
    check('… a foul on the last black ends it too (+7)', foulEnd.context.winner === 'bot' && foulEnd.context.scores.bot === 43);
    const tie = settle({ ...blackOnly, scores: { player: 33, bot: 40 } }, shot([K], K));
    check('… a tie after the black: it goes back, the other player plays from the D', tie.context.winner === null && tie.context.respottedBlack && tie.context.onTable.includes(K) && tie.context.turn === 'bot' && tie.context.ballInHand);
    const decider = settle(tie.context, shot([K], K));
    check('… the re-spotted black decides', decider.context.winner === 'bot');
}
check('all difficulties start with 15 reds', ['easy', 'medium', 'hard', 'full'].every(level => levelOf(level).reds === 15 && createContext({ level }).onTable.length === 21));

// ---- the table
{
    const world = new World({ hz: TABLE.hz });
    buildTable(world);
    const balls = rack(world, 15);
    let gap = Infinity;
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) gap = Math.min(gap, Math.hypot(balls[i].x - balls[j].x, balls[i].y - balls[j].y) - 2 * TABLE.ball);
    const cue = balls.find((b) => numberOf(b) === 0);
    check('the rack: 15 reds, 6 colours on their spots, the cue ball in the D, none overlapping', balls.length === 22 && gap >= 0 && !!cue && inD(cue) && balls.some((b) => numberOf(b) === K && b.x === SPOTS.black.x && b.y === SPOTS.black.y), `closest gap ${gap.toFixed(2)} px`);
    cue?.setVelocity(-80, -TABLE.maxSpeed * 0.9);
    const tracker = new ShotTracker();
    let t = 0;
    for (; t < 20 && !tracker.done; t += 1 / 60) tracker.read(world, world.step(1 / 60), 1 / 60);
    const onCloth = world.bodies.filter((b) => b.tag === 'ball').every((b) => b.x > CLOTH.left - 1 && b.x < CLOTH.right + 1 && b.y > CLOTH.top - 1 && b.y < CLOTH.bottom + 1);
    check('a hard break: the balls scatter, settle, none leave the cloth', tracker.done && onCloth && tracker.result.firstHit !== null, `${t.toFixed(1)} s, first ${tracker.result.firstHit}, potted [${tracker.result.pocketed.join(',')}]${tracker.result.scratch ? ' + in-off' : ''}`);
}
{
    let fell = 0;
    for (const pocket of POCKETS) for (const speed of [220, 600, 1500]) {
        const world = new World({ hz: TABLE.hz });
        buildTable(world);
        const start = { x: TABLE.width / 2 + (pocket.x < TABLE.width / 2 ? -40 : 40), y: TABLE.height / 2 + (pocket.y < TABLE.height / 2 - 10 ? -120 : pocket.y > TABLE.height / 2 + 10 ? 120 : 0) };
        const ball = addBall(world, 3, start.x, start.y);
        const a = Math.atan2(pocket.y - start.y, pocket.x - start.x);
        ball.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
        const tracker = new ShotTracker();
        for (let t = 0; t < 6 && !tracker.done; t += 1 / 60) tracker.read(world, world.step(1 / 60), 1 / 60);
        if (tracker.result.pocketed.includes(3)) fell++;
    }
    check('a ball rolled at each of the 6 pockets falls in at three speeds', fell === 18, `${fell}/18`);
}
{
    const world = new World({ hz: TABLE.hz });
    buildTable(world);
    addBall(world, BR, CUE_START.x, CUE_START.y);
    const spot = cueSpot(world);
    check('the cue ball in hand goes to a free place in the D', inD(spot) && Math.hypot(spot.x - CUE_START.x, spot.y - CUE_START.y) > 2 * TABLE.ball && spot.y >= BAULK_Y);
    addBall(world, 0, SPOTS.pink.x, SPOTS.pink.y);
    const pink = colourSpot(world, 'pink');
    check('a colour whose spot is taken goes as near it as is free', Math.hypot(pink.x - SPOTS.pink.x, pink.y - SPOTS.pink.y) > 2 * TABLE.ball && Math.hypot(pink.x - SPOTS.pink.x, pink.y - SPOTS.pink.y) < 30);
}

// ---- spin
/** A straight shot up the table with `spin`: the cue ball's speed just after it hits a ball in its way (`ball`), or just after the top cushion. */
function spun(spin: Spin, ball: boolean): { vx: number; vy: number } {
    const world = new World({ hz: TABLE.hz });
    buildTable(world);
    // the hit ball is taken off the table at once (as if potted), so only the cue ball's own way is measured
    const hit = ball ? addBall(world, 3, TABLE.width / 2, 300) : null;
    const cue = addBall(world, 0, TABLE.width / 2, 420);
    cue.setVelocity(0, -900);
    const spinning = new SpinTracker(spin);
    for (let t = 0; t < 4; t += 1 / 60) {
        spinning.before(world);
        const events = world.step(1 / 60);
        spinning.after(world, events);
        const touched = hit ? events.began.some((c) => c.a === hit || c.b === hit) : cue.vy > 0;
        if (hit && touched) world.remove(hit);
        if (touched) return { vx: cue.vx, vy: cue.vy };
    }
    return { vx: 0, vy: 0 };
}
{
    const stun = spun({ x: 0, y: 0 }, true);
    const follow = spun({ x: 0, y: 1 }, true);
    const draw = spun({ x: 0, y: -1 }, true);
    check('top spin: the cue ball follows the ball it hit up the table', follow.vy < -400, `vy ${follow.vy.toFixed(0)} px/s`);
    check('back spin: it comes back towards the player', draw.vy > 400, `vy ${draw.vy.toFixed(0)} px/s`);
    check('no spin on a straight hit: it almost stops (a stun)', Math.abs(stun.vy) < 60, `vy ${stun.vy.toFixed(0)} px/s`);
    const right = spun({ x: 1, y: 0 }, false);
    const left = spun({ x: -1, y: 0 }, false);
    const none = spun({ x: 0, y: 0 }, false);
    check('side spin off a cushion: right side goes right, left goes left, none straight back', right.vx > 40 && left.vx < -40 && Math.abs(none.vx) < 5, `vx after the cushion ${right.vx.toFixed(0)} / ${left.vx.toFixed(0)} / ${none.vx.toFixed(0)}`);
    const up = { x: 0, y: -1 };
    const fol = cueAfterContact(up, up, { x: 0, y: 1 }, 100);
    const drw = cueAfterContact(up, up, { x: 0, y: -1 }, 100);
    check('the drawn way after the hit: follow goes on, draw comes back, a stun has none', !!fol && fol.y < 0 && !!drw && drw.y > 0 && cueAfterContact(up, up, { x: 0, y: 0 }, 100) === null);
}

{
    // the green line: a ball's straight way ending in a pocket's mouth drops (checked against the physics):
    // balls rolled at every pocket from three places, a little off its middle each way
    let agree = 0;
    let total = 0;
    let pots = 0;
    for (const from of [{ x: 160, y: 300 }, { x: 100, y: 200 }, { x: 220, y: 430 }])
        for (const pocket of POCKETS)
            for (let off = -12; off <= 12; off += 3) {
                const world = new World({ hz: TABLE.hz });
                buildTable(world);
                const ball = addBall(world, 3, from.x, from.y);
                const to = { x: pocket.x - from.x, y: pocket.y - from.y };
                const length = Math.hypot(to.x, to.y);
                const aim = { x: pocket.x - (to.y / length) * off, y: pocket.y + (to.x / length) * off };
                const d = Math.hypot(aim.x - from.x, aim.y - from.y);
                const dir = { x: (aim.x - from.x) / d, y: (aim.y - from.y) / d };
                const way = cast(world, SPEC, ball, dir, [ball]);
                const end = { x: ball.x + dir.x * way.distance, y: ball.y + dir.y * way.distance };
                const predicted = pocketAt(SPEC, end, dir) !== null;
                ball.setVelocity(dir.x * 700, dir.y * 700);
                const tracker = new ShotTracker();
                for (let t = 0; t < 6 && !tracker.done && !tracker.result.pocketed.length; t += 1 / 60) tracker.read(world, world.step(1 / 60), 1 / 60);
                const fell = tracker.result.pocketed.includes(3);
                total++;
                if (fell) pots++;
                if (fell === predicted) agree++;
            }
    check('the struck ball\'s way: „into the pocket“ matches the physics', agree / total >= 0.88 && pots >= 20, `${agree}/${total} agree, ${pots} dropped`);
}

// ---- whole frames, Георги against Георги
function frame(seed: number, level: string): { shots: number; winner: string | null; fouls: number; pots: number; scores: string; best: number } {
    const random = seeded(seed);
    const world = new World({ hz: TABLE.hz });
    buildTable(world);
    rack(world, levelOf(level).reds);
    let ctx = createContext({ level });
    let fouls = 0;
    let pots = 0;
    while (ctx.winner === null && ctx.shots < 400) {
        const s = ctx.shots === 0 ? { angle: -Math.PI / 2 - 0.06 + (random() - 0.5) * 0.01, speed: TABLE.maxSpeed * 0.75 } : chooseShot(world, ctx.on, levelOf(level).bot, random);
        const cue = world.bodies.find((b) => numberOf(b) === 0);
        cue?.setVelocity(Math.cos(s.angle) * s.speed, Math.sin(s.angle) * s.speed);
        ctx = { ...ctx, shots: ctx.shots + 1 };
        const tracker = new ShotTracker();
        for (let t = 0; t < 20 && !tracker.done; t += 1 / 30) tracker.read(world, world.step(1 / 30), 1 / 30);
        const step = settle(ctx, tracker.result);
        ctx = step.context;
        if (ctx.lastFoul) fouls++;
        pots += tracker.result.pocketed.length;
        const settled = step.events.find((e) => e.type === 'settled');
        if (settled?.type === 'settled' && settled.respottedBlack) {
            for (const b of world.bodies.filter((body) => numberOf(body) === 0 || numberOf(body) === K)) world.remove(b);
            addBall(world, K, SPOTS.black.x, SPOTS.black.y);
        } else if (settled?.type === 'settled') {
            for (const ball of settled.respot) {
                const colour = (['yellow', 'green', 'brown', 'blue', 'pink', 'black'] as const)[ball - Y];
                const p = colourSpot(world, colour);
                addBall(world, ball, p.x, p.y);
            }
        }
        if (!world.bodies.some((b) => numberOf(b) === 0)) {
            const p = cueSpot(world);
            addBall(world, 0, p.x, p.y);
        }
        const onTable = world.bodies.filter((b) => numberOf(b) > 0).map(numberOf).sort((a, b) => a - b);
        if (ctx.winner === null && onTable.join() !== [...ctx.onTable].sort((a, b) => a - b).join()) {
            check(`frame ${seed}: the table and the rules agree on the balls`, false, `table [${onTable}] rules [${ctx.onTable}]`);
            break;
        }
    }
    return { shots: ctx.shots, winner: ctx.winner, fouls, pots, scores: `${ctx.scores.player}:${ctx.scores.bot}`, best: Math.max(ctx.best.player, ctx.best.bot) };
}
for (const [seed, level] of [[3, 'hard'], [8, 'medium'], [21, 'easy'], [5, 'full']] as const) {
    const g = frame(seed, level);
    check(`Георги vs Георги (${level}): the frame ends with a winner`, g.winner !== null, `${g.shots} shots, ${g.pots} balls potted, ${g.fouls} fouls, ${g.scores}, best break ${g.best}`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
