/** „Зарове“ logic: the come-out roll, the point, the field, the stakes on and off, the bank, the house edge over many rolls. Run with `node tools/check/logic.mjs craps`. */
import { CrapsLogic } from '../../../src/game/craps/CrapsLogic';
import { createContext, roll, toggle } from '../../../src/game/craps/moves';
import { fieldReturn, resolve } from '../../../src/game/craps/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const S = (pass: number, dontPass: number, field: number) => ({ pass, dontPass, field });

check('come-out 7: pass wins, don’t pass loses', resolve(null, S(10, 0, 0), 3, 4).results[0].returned === 20 && resolve(null, S(0, 10, 0), 5, 2).results[0].returned === 0);
check('come-out 2: pass loses, don’t pass wins; 12: don’t pass pushes', resolve(null, S(10, 0, 0), 1, 1).results[0].outcome === 'lose' && resolve(null, S(0, 10, 0), 1, 2).results[0].returned === 20 && resolve(null, S(0, 10, 0), 6, 6).results[0].outcome === 'push');
const set = resolve(null, S(10, 10, 0), 4, 2);
check('come-out 6: the point is 6, no bet decided', set.point === 6 && set.pointSet && set.results.length === 0);
check('the point again: pass wins', resolve(6, S(10, 0, 0), 5, 1).results[0].outcome === 'win' && resolve(6, S(10, 0, 0), 5, 1).point === null);
check('a 7 first: pass loses, don’t pass wins', resolve(6, S(10, 10, 0), 3, 4).results.find((r) => r.bet === 'dontPass')?.outcome === 'win' && resolve(6, S(10, 0, 0), 3, 4).results[0].outcome === 'lose');
check('other sums with a point: nothing', resolve(6, S(10, 0, 0), 4, 4).results.length === 0 && resolve(6, S(10, 0, 0), 4, 4).point === 6);
check('the field: 2 → 3×, 12 → 4×, 9 → 2×, 7 → 0', fieldReturn(2, 10) === 30 && fieldReturn(12, 10) === 40 && fieldReturn(9, 10) === 20 && fieldReturn(7, 10) === 0);
{
    let ctx = createContext({ balance: 1000, unit: 50 });
    ctx = toggle(ctx, 'pass').context;
    check('a line bet goes on (its stake leaves the bank)', ctx.stakes.pass === 50 && ctx.balance === 950);
    ctx = toggle(ctx, 'dontPass').context;
    check('the other line bet replaces it', ctx.stakes.pass === 0 && ctx.stakes.dontPass === 50 && ctx.balance === 950);
    ctx = roll(ctx, [4, 2]).context;
    check('a point locks the line bets', ctx.point === 6 && toggle(ctx, 'dontPass').events[0].type === 'denied');
    ctx = toggle(ctx, 'field').context;
    const r = roll(ctx, [5, 4]).context;
    check('the field is staked and paid on the roll (9: +50)', r.balance === 950 + 50 && r.point === 6);
    const seven = roll(ctx, [3, 4]).context;
    check('a 7: the don’t pass wins 100, the field loses 50', seven.balance === 950 - 50 + 100 && seven.point === null && seven.stakes.dontPass === 0);
    check('no bet: the roll is refused', roll(createContext(), [1, 2]).events[0].type === 'denied');
}
{
    let s = 9;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const die = () => 1 + Math.floor(random() * 6);
    for (const bet of ['pass', 'dontPass', 'field'] as const) {
        const logic = new CrapsLogic();
        logic.start({ balance: 100_000_000, unit: 10 });
        let staked = 0;
        const start = logic.snapshot!.context.balance;
        for (let i = 0; i < 60000; i++) {
            const ctx = logic.snapshot!.context;
            if (bet === 'field' && !ctx.fieldOn) logic.send({ type: 'TOGGLE', bet: 'field' });
            if (bet !== 'field' && ctx.point === null && !ctx.stakes[bet]) {
                logic.send({ type: 'TOGGLE', bet });
                staked += 10;
            }
            if (bet === 'field') staked += 10;
            logic.send({ type: 'ROLL', dice: [die(), die()] });
        }
        const ctx = logic.snapshot!.context;
        const end = ctx.balance + ctx.stakes.pass + ctx.stakes.dontPass;
        const edge = (start - end) / staked;
        const want = { pass: 0.0141, dontPass: 0.0136, field: 0.0278 }[bet];
        check(`${bet}: the house edge is about ${(want * 100).toFixed(1)} %`, Math.abs(edge - want) < 0.02, `${(edge * 100).toFixed(2)} %`);
        logic.destroy();
    }
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
