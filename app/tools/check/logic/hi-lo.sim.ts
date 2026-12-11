/** „По-висока / по-ниска“ logic: the multipliers, right / equal / wrong guesses, taking the pot, the bank, the return over many runs. Run with `node tools/check/logic.mjs hi-lo`. */
import type { CardData } from '../../../src/components';
import { deckCards } from '../../../src/components';
import { HiLoLogic } from '../../../src/game/hi-lo/HiLoLogic';
import { cash, createContext, guess, start } from '../../../src/game/hi-lo/moves';
import { judge, multiplier, winningRanks } from '../../../src/game/hi-lo/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });

check('nothing is higher than an ace, nothing lower than a two', multiplier(c('AS'), 'higher') === 0 && multiplier(c('2S'), 'lower') === 0);
check('a 7: 7 ranks higher, 5 lower', winningRanks(c('7H'), 'higher') === 7 && winningRanks(c('7H'), 'lower') === 5);
check('the multiplier is the odds × 0,96 (7: higher ×1,65, lower ×2,3)', multiplier(c('7H'), 'higher') === 1.65 && multiplier(c('7H'), 'lower') === 2.3, `${multiplier(c('7H'), 'higher')} ${multiplier(c('7H'), 'lower')}`);
check('higher than K: only an ace (×11,52)', multiplier(c('KD'), 'higher') === 11.52);
check('judging: right, wrong, equal', judge(c('7H'), c('9S'), 'higher') === 'right' && judge(c('7H'), c('5S'), 'higher') === 'wrong' && judge(c('7H'), c('7S'), 'lower') === 'equal');
{
    let ctx = start(createContext({ balance: 1000, bet: 100 }), c('7H')).context;
    check('a run: the bet leaves the bank and becomes the pot', ctx.balance === 900 && ctx.pot === 100);
    ctx = guess(ctx, 'higher', c('9S')).context;
    check('a right guess multiplies the pot (100 × 1,65)', ctx.pot === 165 && ctx.streak === 1);
    const same = guess(ctx, 'lower', c('9H')).context;
    check('an equal card keeps the pot', same.pot === 165 && same.streak === 1);
    const lost = guess(ctx, 'higher', c('3C')).context;
    check('a wrong guess loses the pot', lost.pot === 0);
    const banked = cash(ctx).context;
    check('taking the pot banks it', banked.balance === 900 + 165 && banked.pot === 0);
}
{
    // many runs through the machine: take the pot after two right guesses, always guess the likelier way
    const deck = deckCards('full');
    let s = 5;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const draw = () => deck[Math.floor(random() * deck.length)];
    const logic = new HiLoLogic();
    logic.start({ balance: 10_000_000, bet: 10 });
    let staked = 0;
    let back = 0;
    for (let run = 0; run < 30000; run++) {
        logic.send({ type: 'START', card: draw() });
        staked += 10;
        for (let i = 0; i < 20 && logic.snapshot!.hasTag('playing'); i++) {
            const ctx = logic.snapshot!.context;
            if (ctx.streak >= 2) {
                back += ctx.pot;
                logic.send({ type: 'CASH' });
                break;
            }
            const up = multiplier(ctx.card!, 'higher');
            const down = multiplier(ctx.card!, 'lower');
            logic.send({ type: 'GUESS', dir: up && (!down || up <= down) ? 'higher' : 'lower', next: draw() });
        }
    }
    const rtp = back / staked;
    check('30 000 runs: the return is about 0,96² (88 – 96 %)', rtp > 0.88 && rtp < 0.96, `${(rtp * 100).toFixed(1)} %`);
    logic.destroy();
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
