/** „Кено“: the pay tables (exact return), the draw, 100 000 tickets through the moves, the machine. Run with `node tools/check/logic.mjs keno`. */
import { KenoLogic } from '../../../src/game/keno/KenoLogic';
import { createContext, play, quick, settle, toggle } from '../../../src/game/keno/moves';
import { DRAWN, MAX_PICKS, NUMBERS, PAYS, drawNumbers, returnRate } from '../../../src/game/keno/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

for (let picks = 1; picks <= MAX_PICKS; picks++) {
    const r = returnRate(picks);
    check(`${picks} numbers: return 90–96 %`, PAYS[picks].length === picks + 1 && r >= 0.9 && r <= 0.96, `${(r * 100).toFixed(1)} %`);
}
{
    const random = seeded(3);
    const balls = drawNumbers(random);
    check('20 different balls of 1–80', balls.length === DRAWN && new Set(balls).size === DRAWN && balls.every((n) => n >= 1 && n <= NUMBERS));
    const picks = [3, 17, 25, 44, 61];
    let ctx = createContext({ balance: 1e9, bet: 10, picks });
    let paid = 0;
    const ROUNDS = 100_000;
    for (let i = 0; i < ROUNDS; i++) {
        ctx = play(ctx, drawNumbers(random)).context;
        ctx = settle(ctx).context;
        paid += ctx.lastWin ?? 0;
    }
    const measured = paid / (ROUNDS * 10);
    check('100 000 tickets of 5 numbers return close to the exact rate', Math.abs(measured - returnRate(5)) < 0.03, `${(measured * 100).toFixed(1)} % vs ${(returnRate(5) * 100).toFixed(1)} %`);
}
{
    let ctx = createContext({ balance: 100 });
    for (let n = 1; n <= 12; n++) ctx = toggle(ctx, n).context;
    check('at most 10 numbers', ctx.picks.length === MAX_PICKS);
    ctx = toggle(ctx, 3).context;
    check('a tap takes a number off', !ctx.picks.includes(3) && ctx.picks.length === 9);
    check('„Случайни“ replaces the ticket', quick(ctx, [70, 71, 72]).context.picks.join() === '70,71,72');
    const won = settle(play({ ...createContext({ balance: 100, bet: 10 }), picks: [1, 2] }, [1, 2, ...Array.from({ length: 18 }, (_, i) => 40 + i)]).context);
    check('2 of 2 pay ×9', won.context.balance === 90 + 90, `${won.context.balance}`);
    check('no ticket, no round', play(createContext({ balance: 100 }), [1]).events[0].type === 'denied');
}
{
    const logic = new KenoLogic();
    logic.start({ balance: 10 });
    logic.send({ type: 'PLAY', drawn: drawNumbers(Math.random) });
    check('no round without numbers', logic.snapshot?.hasTag('picking') === true);
    logic.send({ type: 'TOGGLE', number: 80 });
    logic.send({ type: 'PLAY', drawn: Array.from({ length: 20 }, (_, i) => i + 1) });
    check('the balls are drawn until DONE', logic.snapshot?.hasTag('drawing') === true);
    logic.send({ type: 'TOGGLE', number: 5 });
    check('the ticket is fixed while drawing', logic.snapshot?.context.picks.join() === '80');
    logic.send({ type: 'DONE' });
    check('no hit with the last chips → broke', logic.snapshot?.hasTag('broke') === true);
    logic.send({ type: 'REFILL' });
    check('… a refill plays on with the same ticket', logic.snapshot?.hasTag('picking') === true && logic.snapshot.context.picks.join() === '80');
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
