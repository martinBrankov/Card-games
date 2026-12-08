/** „Бинго“: cards, lines, the race to the first bingo, 150 000 rounds per card count (return), the machine. Run with `node tools/check/logic.mjs bingo`. */
import { BingoLogic } from '../../../src/game/bingo/BingoLogic';
import { createContext, play, settle } from '../../../src/game/bingo/moves';
import { LINES, MAX_BALLS, PRIZES, dealCard, drawBalls, firstBingo, fullLines, prize, waitingCells } from '../../../src/game/bingo/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const random = seeded(5);
const card = dealCard(random);
check('a card: 24 different numbers, each in its column, a free middle', card[12] === 0 && new Set(card.filter(Boolean)).size === 24 && card.every((n, i) => n === 0 || Math.floor((n - 1) / 15) === i % 5));
check('12 lines', LINES.length === 12);
const column = new Set([card[2], card[7], card[17], card[22]]);
check('the middle column is full with 4 numbers out (the free cell counts)', fullLines(card, column).length === 1);
check('… and one short of it, its last cell waits', waitingCells(card, new Set([card[2], card[7], card[17]])).includes(22));
const race = firstBingo([card], [99, card[0], card[1], card[2], card[3], card[4]]);
check('the first bingo is on the ball that finishes a line', race?.count === 6 && race.winners[0].card === 0);
check('prizes fall as balls go by, none after ball 36', prize(2, 12) === 150 && prize(2, 13) === 40 && prize(4, 36) > 0 && prize(4, MAX_BALLS + 1) === 0);
for (const cards of Object.keys(PRIZES).map(Number)) {
    const ROUNDS = 150_000;
    let ctx = createContext({ balance: 1e9, bet: 10, cards: [] });
    let paid = 0;
    for (let i = 0; i < ROUNDS; i++) {
        ctx = { ...ctx, cards: Array.from({ length: cards }, () => dealCard(random)) };
        ctx = play(ctx, drawBalls(random)).context;
        ctx = settle(ctx).context;
        paid += ctx.lastWin ?? 0;
    }
    const rtp = paid / (ROUNDS * 10 * cards);
    check(`${cards} cards return 91–100 %`, rtp > 0.91 && rtp < 1, `${(rtp * 100).toFixed(1)} %`);
}
{
    const logic = new BingoLogic();
    const cards = [dealCard(random), dealCard(random)];
    logic.start({ balance: 20, bet: 10, cards });
    const none = Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !cards.some((c) => c.includes(n))).slice(0, MAX_BALLS);
    logic.send({ type: 'PLAY', balls: none });
    check('both cards are paid for; the balls run until DONE', logic.snapshot?.hasTag('drawing') === true && logic.snapshot.context.balance === 0);
    logic.send({ type: 'DONE' });
    check('no bingo with the last chips → broke', logic.snapshot?.hasTag('broke') === true && logic.snapshot.context.bingo === null);
    logic.send({ type: 'REFILL' });
    logic.send({ type: 'DEAL', cards: [dealCard(random), dealCard(random), dealCard(random), dealCard(random)] });
    check('… a refill, then four new cards', logic.snapshot?.hasTag('ready') === true && logic.snapshot.context.cards.length === 4);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
