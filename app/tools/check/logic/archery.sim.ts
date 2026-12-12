/** „Стрелба с лък“: ring scores, the drop of an under-drawn bow, the wind, ends and the round, and an archer with a shaky aim. Run with `node tools/check/logic.mjs archery`. */
import { ArcheryLogic } from '../../../src/game/archery/ArcheryLogic';
import { createContext, next, shoot } from '../../../src/game/archery/moves';
import { ARROWS, ENDS, FACE_RADIUS, LEVELS, RING, landing, scoreAt } from '../../../src/game/archery/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    check('the middle is an X ten, the edge a one, off the face nothing', scoreAt(0, 0).score === 10 && scoreAt(0, 0).x10 && scoreAt(RING * 0.9, 0).score === 10 && !scoreAt(RING * 0.9, 0).x10 && scoreAt(FACE_RADIUS - 1, 0).score === 1 && scoreAt(FACE_RADIUS + 1, 0).score === 0);
    check('ring by ring: 9 at 1.5 rings, 5 at 5.5 rings', scoreAt(0, RING * 1.5).score === 9 && scoreAt(RING * 5.5, 0).score === 5);
    const full = landing('easy', 0, 0, 1, 0, 0, 0);
    const half = landing('easy', 0, 0, 0.5, 0, 0, 0);
    check('a fully drawn bow on a calm day hits the aim; half drawn drops a lot', Math.abs(full.x) < 1e-9 && Math.abs(full.y) < 1e-9 && half.y < -30, `half: ${Math.round(half.y)} cm`);
    const windy = landing('hard', 0, 0, 1, 3, 0, 0);
    check('the wind carries the arrow to its side', windy.x === 3 * LEVELS.hard.drift && windy.y === 0);
}
{
    let c = createContext({ level: 'easy', seed: 3 });
    for (let k = 0; k < ARROWS; k++) c = shoot(c, -c.wind * LEVELS.easy.drift, 0, 1).context;
    check('three arrows end an end; the face keeps them until NEXT', c.endDone && c.arrows.length === 3 && c.ends.length === 1 && shoot(c, 0, 0, 1).context.arrows.length === 3);
    c = next(c).context;
    check('the next end starts empty', c.end === 1 && c.arrows.length === 0 && !c.endDone);
}
for (const level of Object.keys(LEVELS)) {
    // an archer who reads the wind, waits for the full draw and has a shaky hand (the sway)
    const logic = new ArcheryLogic();
    logic.start({ level, seed: 5 + level.length });
    let k = 0;
    while (logic.snapshot!.hasTag('playing') && k++ < 100) {
        const ctx = logic.snapshot!.context;
        if (ctx.endDone) {
            logic.send({ type: 'NEXT' });
            continue;
        }
        const sway = LEVELS[level].sway;
        const wobbleX = Math.sin(k * 1.7) * sway;
        const wobbleY = Math.cos(k * 2.3) * sway;
        logic.send({ type: 'SHOOT', x: -ctx.wind * LEVELS[level].drift * 0.9 + wobbleX, y: wobbleY, draw: 0.97 });
    }
    const ctx = logic.snapshot!.context;
    const total = ctx.ends.reduce((s, e) => s + e, 0);
    check(`${level}: a careful archer finishes the round with a good score`, ctx.over && ctx.ends.length === ENDS && total > 100 && total <= 180, `${total} / 180, ${ctx.tens} tens, ${ctx.xs} X`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
