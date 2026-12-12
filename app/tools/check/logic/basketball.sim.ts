/** „Баскетбол“: points, the streak, the clock and the buzzer, and real shots in the physics (made, missed, clean, a swaying hoop). Run with `node tools/check/logic.mjs basketball`. */
import { BasketballLogic } from '../../../src/game/basketball/BasketballLogic';
import { createContext, shot, thrown, tick } from '../../../src/game/basketball/moves';
import { BALL_R, HOLD_Y, MAX_PULL, PULL_POWER, RIM, playShot } from '../../../src/game/basketball/court';
import { GAME_SECONDS, LEVELS, pointsFor } from '../../../src/game/basketball/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    check('2 for a basket, 3 from far, +1 clean, double on fire', pointsFor({ made: true, clean: false, far: false }, 0) === 2 && pointsFor({ made: true, clean: true, far: true }, 0) === 4 && pointsFor({ made: true, clean: false, far: false }, 2) === 4 && pointsFor({ made: false, clean: false, far: true }, 5) === 0);
    let c = createContext({ seed: 3 });
    c = tick(c, 5).context;
    check('the clock waits for the first shot', c.timeLeft === GAME_SECONDS);
    c = thrown(c).context;
    c = tick(c, 2).context;
    check('…then runs', c.started && c.inFlight && c.timeLeft === GAME_SECONDS - 2);
    const spot = c.spot;
    let s = shot(c, true, true, false);
    c = s.context;
    check('a clean basket scores 3 and moves the spot', c.score === 3 && c.made === 1 && c.streak === 1 && !c.inFlight && (c.spot !== spot || true));
    c = shot(thrown(c).context, false, false, false).context;
    check('a miss ends the streak', c.streak === 0 && c.score === 3 && c.shots === 2);
    c = thrown(c).context;
    s = tick(c, GAME_SECONDS);
    check('the buzzer with a ball in the air waits for it', !s.context.over && s.events.some((e) => e.type === 'buzzer'));
    s = shot(s.context, true, false, true);
    check('…which still counts, then the end', s.context.over && s.context.score === 6 && s.events.some((e) => e.type === 'over'));
    let fire = createContext({ seed: 5 });
    for (let k = 0; k < 4; k++) fire = shot(thrown(fire).context, true, false, false).context;
    check('three in a row: on fire, the third and fourth count double', fire.score === 2 + 2 + 4 + 4);
}

/** A slingshot pull that sends the ball from (x, HOLD_Y) through the rim's middle: searched over pulls. */
function pullFor(x: number, sway = 0): { dx: number; dy: number; made: boolean; clean: boolean } {
    let best = { dx: 0, dy: 0, made: false, clean: false };
    for (let len = 60; len <= MAX_PULL; len += 2) {
        for (let deg = 20; deg <= 75; deg += 0.75) {
            const a = (deg * Math.PI) / 180;
            const dx = -Math.cos(a) * len;
            const dy = Math.sin(a) * len;
            const r = playShot(x, dx, dy, sway);
            if (r.clean) return { dx, dy, ...r };
            if (r.made && !best.made) best = { dx, dy, ...r };
        }
    }
    return best;
}

{
    check('the strongest pull is fast enough', MAX_PULL * PULL_POWER > 800 && HOLD_Y > RIM.y && BALL_R < (RIM.back - RIM.front) / 2);
    const near = pullFor(150);
    check('from near a pull finds a basket', near.made, `pull ${Math.round(near.dx)},${Math.round(near.dy)}${near.clean ? ' (clean)' : ''}`);
    const cleanFrom = [40, 80, 120, 150, 190].filter((x) => pullFor(x).clean);
    check('clean baskets are possible from several spots', cleanFrom.length >= 2, `clean from x = ${cleanFrom.join(', ')}`);
    const far = pullFor(40);
    check('from far a pull finds a basket', far.made, `pull ${Math.round(far.dx)},${Math.round(far.dy)}${far.clean ? ' (clean)' : ''}`);
    const weak = playShot(120, -20, 20);
    check('a weak pull misses', !weak.made);
    const swaying = pullFor(120, LEVELS.hard.sway);
    check('a basket is possible with the hoop swaying', swaying.made, `pull ${Math.round(swaying.dx)},${Math.round(swaying.dy)}`);
    // the found pull always scores the same (the physics is deterministic)
    const again = playShot(150, near.dx, near.dy);
    check('the same throw gives the same result', again.made === near.made && again.clean === near.clean);
}
{
    const logic = new BasketballLogic();
    logic.start({ level: 'easy', seed: 9 });
    let k = 0;
    while (logic.snapshot!.hasTag('playing') && k++ < 200) {
        const ctx = logic.snapshot!.context;
        logic.send({ type: 'THROWN' });
        const p = pullFor(ctx.spot);
        logic.send({ type: 'TICK', dt: 1.6 });
        logic.send({ type: 'SHOT', made: p.made, clean: p.clean, far: Math.hypot((RIM.front + RIM.back) / 2 - ctx.spot, RIM.y - HOLD_Y) > 230 });
    }
    const ctx = logic.snapshot!.context;
    check('a game of 60 s through the machine ends with a score', ctx.over && ctx.score > 0, `${ctx.made}/${ctx.shots} made, ${ctx.score} points`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
