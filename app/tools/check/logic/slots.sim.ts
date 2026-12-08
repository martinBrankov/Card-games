/** „Слот“: the strips, the line wins, the exact return and 300 000 spins through the moves, the machine. Run with `node tools/check/logic.mjs slots`. */
import { SlotsLogic } from '../../../src/game/slots/SlotsLogic';
import { createContext, settle, spin } from '../../../src/game/slots/moves';
import { LINES, PAYS, REELS, STRIPS, STRIP_LENGTH, gridOf, lineReturn, lineWins } from '../../../src/game/slots/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

check('five strips of 36', STRIPS.length === REELS && STRIPS.every((s) => s.length === STRIP_LENGTH && STRIP_LENGTH === 36));
check('ten different paylines', new Set(LINES.map((l) => l.join())).size === 10);
const crowns = [[5, 5, 5], [5, 5, 5], [5, 5, 5], [5, 5, 5], [5, 5, 5]];
check('a window of crowns pays every line ×2000', lineWins(crowns, 10).length === 10 && lineWins(crowns, 10).every((w) => w.pay === PAYS[5][2]));
const three = [[0, 1, 2], [3, 1, 4], [5, 1, 0], [2, 3, 4], [1, 0, 5]];
const wins = lineWins(three, 10);
check('three lemons on the middle line pay ×10 (and nothing else)', wins.length === 1 && wins[0].line === 0 && wins[0].count === 3 && wins[0].pay === 10, JSON.stringify(wins));
check('only the lines in play pay', lineWins(crowns, 1).length === 1);
const rtp = lineReturn();
check('the exact return of a line is 95–97 %', rtp > 0.95 && rtp < 0.97, rtp.toFixed(4));
{
    const random = seeded(11);
    let ctx = createContext({ balance: 1e9, bet: 100 });
    let paid = 0;
    let hits = 0;
    const SPINS = 300_000;
    for (let i = 0; i < SPINS; i++) {
        ctx = spin(ctx, Array.from({ length: REELS }, () => Math.floor(random() * STRIP_LENGTH))).context;
        const step = settle(ctx);
        const win = step.context.lastWin ?? 0;
        paid += win;
        if (win > 0) hits++;
        ctx = step.context;
    }
    const measured = paid / (SPINS * 100);
    check('300 000 spins return close to the exact rate', Math.abs(measured - rtp) < 0.03, `${(measured * 100).toFixed(1)} % (hits ${((hits / SPINS) * 100).toFixed(1)} %)`);
}
check('a window comes from the strips', gridOf([0, 0, 0, 0, 0]).every((col, r) => col[1] === STRIPS[r][0] && col[0] === STRIPS[r][STRIP_LENGTH - 1]));
{
    const logic = new SlotsLogic();
    logic.start({ balance: 10, bet: 10, lines: 10 });
    // the first stops that win nothing on any line
    let stops = [0, 7, 13, 19, 29];
    for (let a = 1; a < 36 && lineWins(gridOf(stops), 10).length; a++) stops = [a, (a + 7) % 36, (a + 13) % 36, (a + 19) % 36, (a + 29) % 36];
    logic.send({ type: 'SPIN', stops });
    check('a spin waits for the reels', logic.snapshot?.hasTag('spinning') === true);
    logic.send({ type: 'SETTLED' });
    check('the last chips lost → broke', logic.snapshot?.hasTag('broke') === true, `balance ${logic.snapshot?.context.balance}`);
    logic.send({ type: 'REFILL' });
    check('… and a refill plays on', logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.balance === 1000);
    logic.send({ type: 'SET_LINES', lines: 5 });
    check('the lines change (5)', logic.snapshot?.context.lines === 5);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
