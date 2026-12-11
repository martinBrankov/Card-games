/** „Сик бо“ logic: the pay of every bet, triples, the bets staying on, the bank, the house edges over many rolls. Run with `node tools/check/logic.mjs sic-bo`. */
import { SicBoLogic } from '../../../src/game/sic-bo/SicBoLogic';
import { createContext, roll, toggle } from '../../../src/game/sic-bo/moves';
import { payout, type BetId } from '../../../src/game/sic-bo/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('small: 4 – 10 pays 1:1, not a triple', payout('small', [1, 2, 3], 10) === 20 && payout('small', [2, 2, 2], 10) === 0 && payout('small', [4, 4, 3], 10) === 0);
check('big: 11 – 17, not a triple', payout('big', [6, 5, 1], 10) === 20 && payout('big', [5, 5, 5], 10) === 0);
check('a number: 1:1 per die (two → 2:1, three → 3:1)', payout('n4', [4, 1, 2], 10) === 20 && payout('n4', [4, 4, 2], 10) === 30 && payout('n4', [4, 4, 4], 10) === 40 && payout('n4', [1, 2, 3], 10) === 0);
check('any triple: 30:1', payout('triple', [3, 3, 3], 10) === 310 && payout('triple', [3, 3, 2], 10) === 0);
{
    let ctx = createContext({ balance: 1000, unit: 50 });
    ctx = toggle(ctx, 'small').context;
    ctx = toggle(ctx, 'n3').context;
    const r = roll(ctx, [3, 3, 1]);
    check('two bets staked; small (7) and 3 twice win: −100 + 100 + 150', r.context.balance === 1000 - 100 + 100 + 150, `${r.context.balance}`);
    check('the bets stay on for the next roll', r.context.placed.length === 2);
    check('a roll without bets is refused', roll(createContext(), [1, 2, 3]).events[0].type === 'denied');
}
{
    let s = 13;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const die = () => 1 + Math.floor(random() * 6);
    const edges: Record<string, number> = { small: 0.0278, big: 0.0278, triple: 0.1389, n1: 0.0787 };
    for (const bet of Object.keys(edges) as BetId[]) {
        const logic = new SicBoLogic();
        logic.start({ balance: 100_000_000, unit: 10 });
        logic.send({ type: 'TOGGLE', bet });
        const start = logic.snapshot!.context.balance;
        const rolls = 80000;
        for (let i = 0; i < rolls; i++) logic.send({ type: 'ROLL', dice: [die(), die(), die()] });
        const edge = (start - logic.snapshot!.context.balance) / (rolls * 10);
        check(`${bet}: the house edge is about ${(edges[bet] * 100).toFixed(1)} %`, Math.abs(edge - edges[bet]) < (bet === 'triple' ? 0.06 : 0.015), `${(edge * 100).toFixed(2)} %`);
        logic.destroy();
    }
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
