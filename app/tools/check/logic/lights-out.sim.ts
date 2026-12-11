/** „Изгаси светлините“: presses, the exact fewest-presses solver, made puzzles, the moves, the machine. Run with `node tools/check/logic.mjs lights-out`. */
import { LightsOutLogic } from '../../../src/game/lights-out/LightsOutLogic';
import { createContext, hint, pressCell, reset } from '../../../src/game/lights-out/moves';
import { LEVELS, lit, makePuzzle, press, reach, solve } from '../../../src/game/lights-out/rules';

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
    check('a press toggles a light and its neighbours (3 in a corner, 5 inside)', reach(5, 0).length === 3 && reach(5, 12).length === 5);
    const one = press(new Array(25).fill(false), 5, 12);
    check('… twice is nothing', lit(press(one, 5, 12)) === 0 && lit(one) === 5);
    check('one press is solved by that press', solve(one, 5)?.join() === '12');
    // the classic 5 × 5: a single corner light cannot be put out
    const corner = new Array(25).fill(false);
    corner[0] = true;
    check('some 5 × 5 patterns have no way out', solve(corner, 5) === null);
}
for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 5);
    let ok = 0;
    for (let i = 0; i < 40; i++) {
        const p = makePuzzle(level, random);
        const way = solve(p.lights, p.size);
        let lights = p.lights;
        for (const c of way ?? []) lights = press(lights, p.size, c);
        if (way && lit(lights) === 0 && way.length === p.fewest && lit(p.lights) > 0 && p.fewest >= LEVELS[level].presses[0]) ok++;
    }
    check(`${level}: 40 puzzles, each solved in its fewest presses`, ok === 40, `${ok}/40`);
}
{
    const p = makePuzzle('medium', seeded(4));
    let ctx = createContext({ puzzle: p });
    for (let guard = 0; guard < 30 && !ctx.won; guard++) {
        const step = hint(ctx);
        const cell = step.events[0]?.type === 'hinted' ? step.events[0].cell : -1;
        ctx = pressCell(step.context, cell).context;
    }
    check('following the hints wins in the fewest presses', ctx.won && ctx.moves === p.fewest, `${ctx.moves} / ${p.fewest}`);
    const fresh = createContext({ puzzle: p });
    const moved = pressCell(fresh, 0).context;
    check('„Отначало“ brings the start back', reset(moved).context.lights.join() === p.lights.join() && reset(moved).context.moves === 0);
}
{
    const p = makePuzzle('easy', seeded(8));
    const logic = new LightsOutLogic();
    logic.start({ puzzle: p, level: 'easy' });
    for (const c of solve(p.lights, p.size) ?? []) logic.send({ type: 'PRESS', cell: c });
    check('the machine wins when all is dark', logic.snapshot?.hasTag('won') === true);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
