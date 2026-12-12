/** „Дартс“: the board's scores, busts, checkouts, visits, and a bot playing whole games. Run with `node tools/check/logic.mjs darts`. */
import { DartsLogic } from '../../../src/game/darts/DartsLogic';
import { createContext, throwDart } from '../../../src/game/darts/moves';
import { LEVELS, RINGS, SECTORS, apply, checkout, scoreAt, targetOf } from '../../../src/game/darts/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    check('the bull is 50, the outer bull 25, off the board 0', scoreAt(0, 0).points === 50 && scoreAt(0, -0.06).points === 25 && scoreAt(0, -1.1).points === 0);
    check('the treble 20 at the top is 60, the double 20 is 40, the single 20 is 20', scoreAt(0, -0.6).label === 'T20' && scoreAt(0, -0.97).label === 'D20' && scoreAt(0, -0.4).label === '20');
    check('3 at the bottom, 6 on the right, 11 on the left', scoreAt(0, 0.4).value === 3 && scoreAt(0.4, 0).value === 6 && scoreAt(-0.4, 0).value === 11);
    const all = SECTORS.every((v) => {
        const t = targetOf(`T${v}`);
        const d = targetOf(`D${v}`);
        return scoreAt(t.x, t.y).label === `T${v}` && scoreAt(d.x, d.y).label === `D${v}`;
    });
    check('every treble and double target scores itself', all && scoreAt(targetOf('BULL').x, targetOf('BULL').y).label === 'BULL' && RINGS.doubleOut === 1);
    const double = (v: number) => ({ value: v, times: 2, points: v * 2, label: `D${v}` });
    const single = (v: number) => ({ value: v, times: 1, points: v, label: String(v) });
    check('below zero is a bust', apply(20, single(20 + 1), false).bust);
    check('with a double out: to 1 or to zero on a single is a bust, on a double it wins', apply(21, single(20), true).bust && apply(20, single(20), true).bust && apply(40, double(20), true).finished);
    check('straight out: zero on a single wins', apply(20, single(20), false).finished);
    check('checkouts: 170 = T20 T20 BULL, 100 = T20 D20, 40 = D20, 169 none', checkout(170, 3, true)?.join(' ') === 'T20 T20 BULL' && checkout(100, 3, true)?.join(' ') === 'T20 D20' && checkout(40, 3, true)?.join(' ') === 'D20' && checkout(169, 3, true) === null);
    check('a straight-out checkout may end on a single', checkout(57, 1, false)?.join() === 'T19');
}
{
    let c = createContext({ level: 'easy', remaining: 301, seed: 3 });
    const t20 = targetOf('T20');
    for (let k = 0; k < 3; k++) c = throwDart(c, t20.x, t20.y).context;
    check('three darts end a visit', c.visitDone && c.visit.length === 3 && c.thrown === 3);
    const before = c.remaining;
    c = throwDart(c, t20.x, t20.y).context;
    check('the next dart starts a new visit', c.visit.length === 1 && c.visitStart === before);
    const b = createContext({ level: 'medium', remaining: 30, seed: 5 });
    const bust = throwDart(b, t20.x, t20.y);
    check('a bust takes the visit back', bust.context.remaining === 30 && bust.context.visitDone && bust.events.some((e) => e.type === 'bust'));
}
/** Aims at T20 until a checkout is near, then at the checkout's first target. */
for (const level of Object.keys(LEVELS)) {
    let total = 0;
    let wins = 0;
    for (let game = 0; game < 10; game++) {
        const logic = new DartsLogic();
        logic.start({ level, seed: 101 + game * 13 });
        for (let k = 0; k < 400 && logic.snapshot!.hasTag('playing'); k++) {
            const ctx = logic.snapshot!.context;
            if (ctx.visitDone) logic.send({ type: 'NEXT' });
            const left = logic.snapshot!.context;
            const way = checkout(left.remaining, 3 - left.visit.length, LEVELS[level].doubleOut);
            const t = targetOf(way ? way[0] : left.remaining > 60 ? 'T20' : 'D20');
            // the shaking aim a person has (the level's wobble), as the field shows it
            const w = (LEVELS[level].wobble / 150) * Math.sqrt(Math.abs(Math.sin(k * 12.9898 + game) * 43758.5453) % 1);
            const a = (Math.abs(Math.sin(k * 78.233 + game * 3) * 12345.678) % 1) * Math.PI * 2;
            logic.send({ type: 'THROW', x: t.x + Math.cos(a) * w, y: t.y + Math.sin(a) * w });
        }
        if (logic.snapshot!.hasTag('won')) {
            wins++;
            total += logic.snapshot!.context.thrown;
        }
        logic.destroy();
    }
    check(`${level}: an aiming bot with a shaking hand finishes every game`, wins === 10, `${wins}/10, ${Math.round(total / Math.max(1, wins))} darts a game`);
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
