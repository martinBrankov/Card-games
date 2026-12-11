/** „Лото 6 от 49“: the prizes, the exact return, the draw, 300 000 tickets through the moves, the machine. Run with `node tools/check/logic.mjs lotto`. */
import { LottoLogic } from '../../../src/game/lotto/LottoLogic';
import { clearPicks, createContext, play, quick, settle, toggle } from '../../../src/game/lotto/moves';
import { DRAWN, NUMBERS, PAYS, PICKS, drawNumbers, hitChance, prizeOf, returnRate } from '../../../src/game/lotto/rules';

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
    const total = [0, 1, 2, 3, 4, 5, 6].reduce((sum, h) => sum + hitChance(h), 0);
    check('the hit chances add up to 1', Math.abs(total - 1) < 1e-12, total.toFixed(12));
    check('6 of 6 is 1 in 13 983 816', Math.abs(1 / hitChance(6) - 13_983_816) < 1, (1 / hitChance(6)).toFixed(0));
    const r = returnRate();
    check('the table returns 80–90 %', r > 0.8 && r < 0.9, `${(r * 100).toFixed(2)} %`);
    check('prizes', prizeOf(1, true) === null && prizeOf(2, false) === 'two' && prizeOf(5, false) === 'five' && prizeOf(5, true) === 'fiveBonus' && prizeOf(6, true) === 'six');
}
{
    const random = seeded(11);
    const balls = drawNumbers(random);
    check('6 balls and a bonus, all different, of 1–49', balls.length === DRAWN + 1 && new Set(balls).size === DRAWN + 1 && balls.every((n) => n >= 1 && n <= NUMBERS));
    const picks = [4, 11, 23, 30, 38, 49];
    let ctx = createContext({ balance: 1e12, bet: 10, picks });
    const ROUNDS = 300_000;
    const counts = [0, 0, 0, 0, 0, 0, 0];
    let paidSmall = 0;
    for (let i = 0; i < ROUNDS; i++) {
        ctx = play(ctx, drawNumbers(random)).context;
        const step = settle(ctx);
        ctx = step.context;
        const paid = step.events[0];
        if (paid.type === 'paid') {
            counts[paid.hits.length]++;
            if (paid.hits.length <= 4) paidSmall += paid.win;
        }
    }
    for (const h of [2, 3, 4]) {
        const measured = counts[h] / ROUNDS;
        check(`${h} hits as often as the odds say`, Math.abs(measured - hitChance(h)) < Math.max(0.002, hitChance(h) * 0.12), `${(measured * 100).toFixed(3)} % vs ${(hitChance(h) * 100).toFixed(3)} %`);
    }
    const small = (hitChance(2) * PAYS.two + hitChance(3) * PAYS.three + hitChance(4) * PAYS.four) / 1;
    const measured = paidSmall / (ROUNDS * 10);
    check('the 2–4 prizes return what the odds say', Math.abs(measured - small) < 0.05, `${(measured * 100).toFixed(1)} % vs ${(small * 100).toFixed(1)} %`);
}
{
    let ctx = createContext({ balance: 100 });
    for (let n = 1; n <= 9; n++) ctx = toggle(ctx, n).context;
    check('at most 6 numbers', ctx.picks.length === PICKS && toggle(ctx, 20).events[0].type === 'denied');
    ctx = toggle(ctx, 3).context;
    check('a tap takes a number off', !ctx.picks.includes(3) && ctx.picks.length === 5);
    check('no draw with 5 numbers', play(ctx, drawNumbers(Math.random)).events[0].type === 'denied');
    check('„Случайни“ fills the ticket up to 6', quick(ctx, [40, 41, 42]).context.picks.join() === '1,2,4,5,6,40');
    check('„Изчисти“ empties it', clearPicks(ctx).context.picks.length === 0);
    const base = { ...createContext({ balance: 100, bet: 10 }), picks: [1, 2, 3, 4, 5, 6] };
    const five = settle(play(base, [1, 2, 3, 4, 5, 40, 6]).context);
    check('5 + the bonus pays ×50 000', five.context.balance === 90 + 500_000 && five.events[0].type === 'paid' && five.events[0].prize === 'fiveBonus', `${five.context.balance}`);
    const two = settle(play(base, [1, 2, 30, 31, 32, 33, 34]).context);
    check('2 hits give the bet back', two.context.balance === 100, `${two.context.balance}`);
    const none = settle(play({ ...base, balance: 10 }, [10, 20, 30, 40, 41, 42, 43]).context);
    check('the last chips lost → broke', none.events.some((e) => e.type === 'broke'));
}
{
    const logic = new LottoLogic();
    logic.start({ balance: 10, picks: [1, 2, 3] });
    logic.send({ type: 'PLAY', drawn: drawNumbers(Math.random) });
    check('no draw with 3 numbers', logic.snapshot?.hasTag('picking') === true);
    logic.send({ type: 'QUICK', numbers: [44, 45, 46, 47] });
    logic.send({ type: 'PLAY', drawn: [10, 20, 30, 31, 32, 33, 34] });
    check('the balls are drawn until DONE', logic.snapshot?.hasTag('drawing') === true);
    logic.send({ type: 'TOGGLE', number: 5 });
    check('the ticket is fixed while drawing', logic.snapshot?.context.picks.join() === '1,2,3,44,45,46');
    logic.send({ type: 'DONE' });
    check('no prize with the last chips → broke', logic.snapshot?.hasTag('broke') === true);
    logic.send({ type: 'REFILL' });
    check('… a refill plays on with the same ticket', logic.snapshot?.hasTag('picking') === true && logic.snapshot.context.picks.length === PICKS);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
