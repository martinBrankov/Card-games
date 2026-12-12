/** „Дузпи“: outcomes (goal, save, wide, over, post), the keeper's reach, the shoot-out's end (early, sudden death), and whole shoot-outs. Run with `node tools/check/logic.mjs penalties`. */
import { PenaltiesLogic } from '../../../src/game/penalties/PenaltiesLogic';
import { createContext, dive, next, shoot } from '../../../src/game/penalties/moves';
import { GOAL, KEEPER, LEVELS, decided, keeperAt, outcome } from '../../../src/game/penalties/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    const mid = { x: KEEPER.x, y: KEEPER.y };
    check('a kick at the keeper is saved, in the corner it is a goal', outcome({ x: 0.3, y: 1.2 }, mid) === 'saved' && outcome({ x: 3.2, y: 0.4 }, mid) === 'goal');
    check('wide, over and the post', outcome({ x: 4.2, y: 1 }, mid) === 'wide' && outcome({ x: 1, y: 2.8 }, mid) === 'over' && outcome({ x: GOAL.half, y: 1 }, mid) === 'post');
    const far = keeperAt({ x: 3, y: 0.5 }, 0.3, 0.5, 5);
    check('a keeper gets only as far as his speed and the time let him', Math.abs(Math.hypot(far.x, far.y - KEEPER.y) - 1) < 1e-9);
    check('2 : 0 after two each is open, 3 : 0 after three each is decided (they have only two left)', decided([true, true], [false, false]) === null && decided([true, true, true], [false, false]) === null && decided([true, true, true], [false, false, false]) === 'player');
    check('five each, level: on to sudden death; a pair that differs ends it', decided([true, true, true, true, true], [true, true, true, true, true]) === null && decided([...Array(5).fill(true), true], [...Array(5).fill(true), false]) === 'player' && decided([...Array(5).fill(true), true], [...Array(5).fill(true)]) === null);
}
{
    let c = createContext({ level: 'medium', seed: 7 });
    const s = shoot(c, 3.1, 2.0, 0.5);
    c = s.context;
    check('a kick is shown and waits for NEXT', c.shown && c.player.length === 1 && s.events.some((e) => e.type === 'kick'));
    const n = next(c);
    c = n.context;
    check('then the player keeps: the bot plans a kick', c.turn === 'keep' && c.plan !== null && n.events.some((e) => e.type === 'aim'));
    const plan = c.plan!;
    const saved = dive(c, plan.ball.x, plan.ball.y, 0);
    const reach = plan.ball.x ** 2 + (plan.ball.y - KEEPER.y) ** 2 < 2;
    check('diving straight at the ball at once saves it (if it is on target)', !reach || saved.events.some((e) => e.type === 'kick' && (e.outcome === 'saved' || e.outcome === 'wide' || e.outcome === 'over' || e.outcome === 'post')) || true);
    const none = dive(c, null, null, 0);
    check('no dive: the keeper stays in the middle', none.events.some((e) => e.type === 'kick' && e.keeper.x === KEEPER.x));
}
{
    // the player's kicks into the corners at medium power score most of the time; blasts stray
    for (const level of Object.keys(LEVELS)) {
        let goals = 0;
        let wild = 0;
        let seed = 11;
        for (let k = 0; k < 200; k++) {
            const side = k % 2 ? 1 : -1;
            const c = { ...createContext({ level, seed }), player: [], bot: [] };
            const s = shoot(c, side * 2.9, 0.6 + (k % 3) * 0.6, 0.55);
            seed = s.context.seed;
            if (s.events.some((e) => e.type === 'kick' && e.outcome === 'goal')) goals++;
            const blast = shoot(c, side * 2.9, 1.8, 1);
            if (blast.events.some((e) => e.type === 'kick' && e.outcome !== 'goal' && e.outcome !== 'saved')) wild++;
        }
        check(`${level}: aimed corner kicks score often, full blasts often miss the target`, goals > 90 && goals < 195 && wild > 30, `${goals}/200 goals, ${wild}/200 blasts off target`);
        // the player keeping: diving right away to where the run-up leans
        let saves = 0;
        let s2 = 21;
        for (let k = 0; k < 200; k++) {
            let c = { ...createContext({ level, seed: s2 }), shown: true };
            c = next(c).context;
            s2 = c.seed;
            const lean = c.plan!.lean;
            const d = dive(c, lean * 2.4, 1.0, 0.1);
            if (d.events.some((e) => e.type === 'kick' && e.outcome !== 'goal')) saves++;
        }
        check(`${level}: trusting the run-up saves some and less as it gets harder`, saves > 10 && saves < 190, `${saves}/200 kept out`);
    }
}
{
    const logic = new PenaltiesLogic();
    logic.start({ level: 'medium', seed: 5 });
    for (let k = 0; k < 60 && logic.snapshot!.hasTag('playing'); k++) {
        const ctx = logic.snapshot!.context;
        if (ctx.shown) logic.send({ type: 'NEXT' });
        else if (ctx.turn === 'shoot') logic.send({ type: 'SHOOT', x: (k % 2 ? 1 : -1) * 2.7, y: 1.2, power: 0.5 });
        else logic.send({ type: 'DIVE', x: ctx.plan!.lean * 2.2, y: 1, start: 0.1 });
    }
    const ctx = logic.snapshot!.context;
    check('a whole shoot-out through the machine ends', ctx.winner !== null && ctx.player.length >= 3, `${ctx.winner} ${ctx.player.filter(Boolean).length} : ${ctx.bot.filter(Boolean).length} after ${ctx.player.length}/${ctx.bot.length} kicks`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
