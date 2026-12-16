/** „Рулетка“: the wheel, what every spot covers and pays (exact return), chips, the machine. Run with `node tools/check/logic.mjs roulette`. */
import { RouletteLogic } from '../../../src/game/roulette/RouletteLogic';
import { clear, createContext, place, rebet, settle, spin, staked } from '../../../src/game/roulette/moves';
import { CHIPS, RED, SPOTS, SPOT_LIMIT, WHEEL_ORDER, covers, numberOf, odds, settleBets } from '../../../src/game/roulette/rules';
import { TABLE, tableSpots } from '../../../src/game/roulette/table';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('37 numbers on the wheel, each once', WHEEL_ORDER.length === 37 && new Set(WHEEL_ORDER).size === 37);
check('18 red numbers', RED.size === 18);
check('red and black alternate round the wheel', WHEEL_ORDER.slice(1).every((n, i, a) => i === 0 || RED.has(n) !== RED.has(a[i - 1])));
for (const spot of SPOTS) {
    const count = Array.from({ length: 37 }, (_, n) => n).filter((n) => covers(spot, n)).length;
    const expected = spot.startsWith('corner') ? 4 : /^(zero|vertical|horizontal)/.test(spot) ? 2 : spot.startsWith('n') ? 1 : spot.startsWith('col') || spot.startsWith('doz') ? 12 : 18;
    const rtp = (count * (odds(spot) + 1)) / 37;
    if (count !== expected || Math.abs(rtp - 36 / 37) > 1e-9) check(`${spot} covers ${expected} and returns 36/37`, false, `${count} · ${rtp}`);
}
check('every spot returns 36/37 = 97,3 %', true);
check('the zero loses every outside bet', SPOTS.filter((s) => !s.startsWith('n') && !s.startsWith('zero')).every((s) => !covers(s, 0)));
check('a roll of 0…1 gives every number', new Set(Array.from({ length: 3700 }, (_, i) => numberOf(i / 3700))).size === 37);
const spots = tableSpots({ dozens: ['a', 'b', 'c'], low: '', high: '', even: '', odd: '', red: '', black: '', column: '' });
check('the table has a box for every spot, inside its size', SPOTS.every((s) => spots.some((b) => b.id === s)) && spots.every((b) => b.x >= 0 && b.y >= 0 && b.x + b.width <= TABLE.width && b.y + b.height <= TABLE.height));
{
    let ctx = createContext({ balance: 100, chip: 25 });
    ctx = place(ctx, 'n17').context;
    ctx = place(ctx, 'black').context;
    check('chips leave the bank', ctx.balance === 50 && staked(ctx.bets) === 50);
    const back = clear(ctx).context;
    check('„Изчисти“ gives them back', back.balance === 100 && staked(back.bets) === 0);
    ctx = spin(ctx, (17 + 0.5) / 37).context;
    check('the roll picks 17', ctx.result === 17);
    const paid = settle(ctx);
    check('17 black: the number 35:1 and black 1:1', paid.context.balance === 50 + 25 * 36 + 25 * 2, `${paid.context.balance}`);
    const again = rebet(paid.context);
    check('„Повтори“ puts the same bets down', again.context.bets.n17 === 25 && again.context.bets.black === 25);
    let full = createContext({ balance: 100000, chip: 500 });
    for (let i = 0; i < 5; i++) full = place(full, 'n1').context;
    check(`at most ${SPOT_LIMIT} on a spot`, full.bets.n1 === SPOT_LIMIT);
    check('a win includes the stake', settleBets({ black: 10 }, 2).win === 20 && settleBets({ black: 10 }, 0).win === 0);
    check('chips are 5 … 500', CHIPS[0] === 5 && CHIPS[CHIPS.length - 1] === 500);
}
{
    const logic = new RouletteLogic();
    logic.start({ balance: 5, chip: 5 });
    logic.send({ type: 'SPIN', roll: 0.5 });
    check('no spin without chips on the table', logic.snapshot?.hasTag('betting') === true);
    logic.send({ type: 'PLACE', spot: 'n0' });
    logic.send({ type: 'SPIN', roll: 0.5 });
    check('a spin waits for the ball', logic.snapshot?.hasTag('spinning') === true);
    logic.send({ type: 'PLACE', spot: 'n1' });
    logic.send({ type: 'SETTLED' });
    check('losing the last chip → broke', logic.snapshot?.hasTag('broke') === true);
    logic.send({ type: 'REFILL' });
    check('… a refill plays on', logic.snapshot?.hasTag('betting') === true && logic.snapshot.context.balance === 1000);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
