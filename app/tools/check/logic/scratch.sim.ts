/** „Скратч“: 200 000 printed tickets (at most one triple, the chances, the return), the moves, the machine. Run with `node tools/check/logic.mjs scratch`. */
import { ScratchLogic } from '../../../src/game/scratch/ScratchLogic';
import { buy, createContext, settle } from '../../../src/game/scratch/moves';
import { CELLS, CHANCES, PRIZES, SYMBOLS, printTicket, winnerOf, winningCells } from '../../../src/game/scratch/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const exact = CHANCES.reduce((sum, c, i) => sum + c * PRIZES[i], 0);
check('the tickets return 95–97 %', exact >= 0.95 && exact <= 0.97, `${(exact * 100).toFixed(1)} %`);
{
    const random = seeded(9);
    const TICKETS = 200_000;
    const wins = new Array(SYMBOLS.length).fill(0);
    let bad = 0;
    for (let i = 0; i < TICKETS; i++) {
        const t = printTicket(random);
        const counts = SYMBOLS.map((_, s) => t.filter((c) => c === s).length);
        if (t.length !== CELLS || counts.filter((c) => c >= 3).length > 1 || counts.some((c) => c > 3)) bad++;
        const w = winnerOf(t);
        if (w !== null) wins[w]++;
    }
    check('every ticket: six cells, at most one triple', bad === 0, `${bad} bad`);
    const ok = wins.every((n, s) => Math.abs(n / TICKETS - CHANCES[s]) < CHANCES[s] * 0.12 + 0.001);
    check('wins come as often as planned', ok, wins.map((n) => ((n / TICKETS) * 100).toFixed(2) + ' %').join(' · '));
}
{
    const ticket = [3, 0, 3, 1, 3, 2];
    let ctx = buy(createContext({ balance: 100, bet: 20 }), ticket).context;
    check('a ticket costs its price', ctx.balance === 80 && ctx.ticket?.join() === ticket.join());
    const paid = settle(ctx);
    check('three coins pay ×50', paid.context.balance === 80 + 1000 && winningCells(ticket).join() === '0,2,4');
    ctx = settle(buy(createContext({ balance: 100, bet: 20 }), [0, 1, 2, 3, 0, 1]).context).context;
    check('no triple, no win', ctx.lastWin === 0 && ctx.balance === 80);
}
{
    const logic = new ScratchLogic();
    logic.start({ balance: 10, bet: 10 });
    logic.send({ type: 'BUY', ticket: [0, 1, 2, 3, 0, 1] });
    check('a bought ticket is scratched until DONE', logic.snapshot?.hasTag('scratching') === true);
    logic.send({ type: 'BUY', ticket: [0, 0, 0, 1, 1, 2] });
    check('no second ticket meanwhile', logic.snapshot?.context.tickets === 1);
    logic.send({ type: 'DONE' });
    check('a losing last ticket → broke', logic.snapshot?.hasTag('broke') === true);
    logic.send({ type: 'REFILL' });
    check('… a refill plays on', logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.balance === 1000);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
