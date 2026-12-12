/** „Летящо птиче“: gravity and flaps, waiting for the first tap, column hits, points and coins, and a bot that flies far. Run with `node tools/check/logic.mjs flappy`. */
import { FlappyLogic } from '../../../src/game/flappy/FlappyLogic';
import { advance, createContext, flap } from '../../../src/game/flappy/moves';
import { BIRD, COLUMN, GROUND, LEVELS, gapAt, hits } from '../../../src/game/flappy/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const DT = 1 / 60;

{
    let c = createContext({ seed: 3 });
    const y0 = c.y;
    for (let k = 0; k < 120; k++) c = advance(c, DT).context;
    check('before the first tap it only hovers', Math.abs(c.y - y0) < 10 && !c.over && c.columns[0].x > 300);
    c = flap(c).context;
    const up = c.y;
    c = advance(c, 0.1).context;
    check('a flap sends it up', c.y < up);
    let fall = c;
    for (let k = 0; k < 300 && !fall.over; k++) fall = advance(fall, DT).context;
    check('without flaps it falls to the ground and crashes', fall.over && fall.y >= GROUND - BIRD.r - 1);
    const col = { id: 1, x: BIRD.x - 10, gapY: 200, phase: 0, passed: false, coin: false };
    check('in the gap it passes; at the stone it hits', !hits(200, col, 140, 200) && hits(200 - 80, col, 140, 200) && hits(200 + 80, col, 140, 200));
}

/** Flaps whenever the bird is lower than the next gap's middle and falling. */
for (const level of Object.keys(LEVELS)) {
    const logic = new FlappyLogic();
    logic.start({ level, seed: 7 + level.length });
    logic.send({ type: 'FLAP' });
    let frames = 0;
    while (logic.snapshot!.hasTag('playing') && frames++ < 60 * 120) {
        const c = logic.snapshot!.context;
        const next = c.columns.find((col) => col.x + COLUMN.width > BIRD.x - BIRD.r);
        // where the gap will be when the column reaches the bird
        const ahead = next ? Math.max(0, (next.x - BIRD.x) / LEVELS[level].speed) : 0;
        const target = next ? gapAt(next, LEVELS[level].sway, c.time + Math.min(ahead, 0.35)) + 18 : GROUND / 2;
        if (c.y > target && c.vy > -60) logic.send({ type: 'FLAP' });
        logic.send({ type: 'TICK', dt: DT });
    }
    const c = logic.snapshot!.context;
    check(`${level}: a steady bot flies past many columns`, c.score >= 20, `${c.score} points (${c.coins} coins) in ${Math.round(frames / 60)} s${c.over ? ', crashed' : ''}`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
