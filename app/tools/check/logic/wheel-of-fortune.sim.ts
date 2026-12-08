/** „Колело на късмета“: the wheels' returns, the rolls, the machine. Run with `node tools/check/logic.mjs wheel-of-fortune`. */
import { WheelLogic } from '../../../src/game/wheel-of-fortune/WheelLogic';
import { createContext, settle, spin } from '../../../src/game/wheel-of-fortune/moves';
import { RISKS, SECTORS, returnRate, sectorOf } from '../../../src/game/wheel-of-fortune/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

for (const risk of RISKS) {
    const r = returnRate(risk);
    check(`${risk}: 20 sectors, return 94–97 %`, SECTORS[risk].length === 20 && r >= 0.94 && r <= 0.97, `${(r * 100).toFixed(1)} %`);
}
check('higher risk = more ×0', RISKS.map((r) => SECTORS[r].filter((m) => m === 0).length).every((n, i, a) => i === 0 || n > a[i - 1]));
check('a roll lands on every sector equally', new Set(Array.from({ length: 2000 }, (_, i) => sectorOf('low', i / 2000))).size === 20 && sectorOf('low', 0.999999) === 19);
{
    let ctx = createContext({ balance: 100, bet: 50, risk: 'high' });
    ctx = spin(ctx, 0).context;
    check('a spin takes the bet and keeps the sector', ctx.balance === 50 && ctx.sector === 0);
    const paid = settle(ctx);
    check('sector 0 of the high wheel pays ×10', paid.context.balance === 50 + 500, `${paid.context.balance}`);
}
{
    const logic = new WheelLogic();
    logic.start({ balance: 10, bet: 10, risk: 'high' });
    logic.send({ type: 'SPIN', roll: 0.06 });
    check('the wheel turns until it stops', logic.snapshot?.hasTag('spinning') === true);
    logic.send({ type: 'SPIN', roll: 0.5 });
    check('no second spin while it turns', logic.snapshot?.context.spins === 1);
    logic.send({ type: 'SETTLED' });
    check('×0 with the last chips → broke', logic.snapshot?.hasTag('broke') === true);
    logic.send({ type: 'REFILL' });
    check('… a refill plays on', logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.balance === 1000);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
