/** „Боулинг“: scoring (strikes, spares, the tenth frame), the frame flow, and the lane's physics (a straight roll at the head pin, a gutter ball, kerbs). Run with `node tools/check/logic.mjs bowling`. */
import { BowlingLogic } from '../../../src/game/bowling/BowlingLogic';
import { createContext, rolled } from '../../../src/game/bowling/moves';
import { LANE, PIN_SPOTS, playOut } from '../../../src/game/bowling/lane';
import { FRAMES, PINS, frames, gameOver, marks, scoreOf } from '../../../src/game/bowling/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    check('a perfect game is 300', scoreOf(Array(12).fill(10)) === 300 && gameOver(Array(12).fill(10)));
    check('all 5 / 5 spares with a 5 is 150', scoreOf(Array(21).fill(5)) === 150 && gameOver(Array(21).fill(5)));
    check('a gutter game is 0 after 20 rolls', scoreOf(Array(20).fill(0)) === 0 && gameOver(Array(20).fill(0)) && !gameOver(Array(19).fill(0)));
    const r = [10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1];
    check('a known sheet adds up to 167', scoreOf(r) === 167 && gameOver(r), String(scoreOf(r)));
    check('a strike waits for its two bonus rolls', frames([10, 3]).map((f) => f.total).join() === ',' && frames([10, 3, 4]).map((f) => f.total).join() === '17,24');
    check('sheet marks: X, 7/, 9-, X in the tenth', marks({ rolls: [10], total: 0 }, false) === 'X' && marks({ rolls: [7, 3], total: 0 }, false) === '7/' && marks({ rolls: [9, 0], total: 0 }, false) === '9-' && marks({ rolls: [10, 7, 3], total: 0 }, true) === 'X7/');
}
{
    const up = (n: number) => Array.from({ length: PINS }, (_, i) => i < PINS - n);
    let c = createContext();
    let s = rolled(c, up(7).map((x) => !x));
    c = s.context;
    check('7 down, the second roll at the 3 left standing', c.ball === 1 && c.standing.filter(Boolean).length === 3 && c.rolls.join() === '7');
    s = rolled(c, Array(PINS).fill(true));
    c = s.context;
    check('…a spare: a new frame with all pins up', c.frame === 1 && c.ball === 0 && c.standing.every(Boolean) && s.events.some((e) => e.type === 'rolled' && e.spare));
    s = rolled(c, Array(PINS).fill(true));
    check('a strike ends the frame at once', s.context.frame === 2 && s.events.some((e) => e.type === 'rolled' && e.strike));
    // the tenth: strike, then 7, then 3 (all three rolls)
    let t = { ...createContext(), frame: FRAMES - 1, rolls: Array(18).fill(0) };
    t = rolled(t, Array(PINS).fill(true)).context;
    check('a strike in the tenth sets the pins up for a bonus roll', !t.over && t.ball === 1 && t.standing.every(Boolean));
    t = rolled(t, up(7).map((x) => !x)).context;
    t = rolled(t, Array(PINS).fill(true)).context;
    check('…and the third roll ends the game', t.over && t.rolls.slice(-3).join() === '10,7,3');
    let o = { ...createContext(), frame: FRAMES - 1, rolls: Array(18).fill(0) };
    o = rolled(rolled(o, up(4).map((x) => !x)).context, Array(PINS).fill(false)).context;
    check('no mark in the tenth: two rolls and over', o.over);
}
{
    const all = Array(PINS).fill(true);
    const mid = (LANE.left + LANE.right) / 2;
    const head = playOut(false, all, mid, 0, 700, 0, 0).filter(Boolean).length;
    check('a fast straight roll at the head pin knocks most down', head >= 6, `${head} down`);
    const pocket = playOut(false, all, mid + 10, -0.03, 720, 0, 0).filter(Boolean).length;
    check('a roll into the pocket knocks many down', pocket >= 6, `${pocket} down`);
    const gutter = playOut(false, all, LANE.left + 14, -0.12, 600, 0, 0).filter(Boolean).length;
    check('a roll into the gutter knocks none', gutter === 0, `${gutter} down`);
    const kerb = playOut(true, all, LANE.left + 14, -0.12, 600, 0, 0).filter(Boolean).length;
    check('the same roll with kerbs comes back and hits some', kerb > 0, `${kerb} down`);
    const hook = playOut(false, all, LANE.right - 22, 0, 650, -1, 0);
    check('a hook from the right edge curves in to the pins', hook.filter(Boolean).length > 0, `${hook.filter(Boolean).length} down`);
    const one = PIN_SPOTS.map((_, i) => i === 9);
    const spot = PIN_SPOTS[9];
    const ten = playOut(false, one, spot.x, 0, 600, 0, 0);
    check('a single pin left can be picked up', ten[9], `pin at ${Math.round(spot.x)}`);
}
{
    // whole games through the machine with a straight roller
    const logic = new BowlingLogic();
    logic.start({ level: 'medium' });
    const mid = (LANE.left + LANE.right) / 2;
    let rolls = 0;
    for (let k = 0; k < 30 && logic.snapshot!.hasTag('playing'); k++) {
        const ctx = logic.snapshot!.context;
        const target = PIN_SPOTS.findIndex((_, i) => ctx.standing[i]);
        const x = target >= 0 ? PIN_SPOTS[target].x : mid;
        logic.send({ type: 'ROLLED', down: playOut(false, ctx.standing, x + (k % 3) * 3, 0, 680, 0, 0) });
        rolls++;
    }
    const ctx = logic.snapshot!.context;
    check('a whole game through the machine ends after 10 frames', ctx.over && frames(ctx.rolls).length === FRAMES, `${rolls} rolls, score ${scoreOf(ctx.rolls)}: ${frames(ctx.rolls).map((f, i) => marks(f, i === 9)).join(' ')}`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
