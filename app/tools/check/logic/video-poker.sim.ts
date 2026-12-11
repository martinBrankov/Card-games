/** „Видео покер“ logic: the hand kinds, the pay table, deals and draws, the bank, the hold hint's return over many hands. Run with `node tools/check/logic.mjs video-poker`. */
import type { CardData } from '../../../src/components';
import { VideoPokerLogic } from '../../../src/game/video-poker/VideoPokerLogic';
import { createContext, deal, draw } from '../../../src/game/video-poker/moves';
import { evaluate, fullDeck, payOf, suggestHold } from '../../../src/game/video-poker/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
const cs = (codes: string) => codes.split(' ').map(c);

for (const [hand, kind] of [
    ['10H JH QH KH AH', 'royalFlush'], ['5S 6S 7S 8S 9S', 'straightFlush'], ['AS 2S 3S 4S 5S', 'straightFlush'], ['9C 9D 9H 9S 2C', 'fourOfAKind'], ['3C 3D 3H KS KC', 'fullHouse'],
    ['2D 7D 9D JD KD', 'flush'], ['10C JD QH KS AC', 'straight'], ['AC 2D 3H 4S 5C', 'straight'], ['7C 7D 7H 2S 9C', 'threeOfAKind'], ['4C 4D 8H 8S KC', 'twoPair'],
    ['JC JD 3H 5S 9C', 'jacksOrBetter'], ['10C 10D 3H 5S 9C', 'nothing'], ['2C 5D 9H JS KC', 'nothing'], ['QC KD AH 2S 3C', 'nothing'],
] as const) check(`${hand}: ${kind}`, evaluate(cs(hand)) === kind, evaluate(cs(hand)));
check('the pay table: royal 250, a jacks pair 1, nothing 0', payOf('royalFlush') === 250 && payOf('jacksOrBetter') === 1 && payOf('nothing') === 0);

// deal and draw
{
    const deck = fullDeck();
    let ctx = createContext({ balance: 1000, bet: 50 });
    ctx = deal(ctx, deck).context;
    check('a deal takes the bet and five cards from the top', ctx.balance === 950 && ctx.hand.length === 5 && ctx.deck.length === 47);
    const held = ctx.hand.slice(0, 2).map((x) => x.rank + x.suit);
    const after = draw(ctx, [0, 1]).context;
    check('the held cards stay, the others are replaced from the deck', after.hand.slice(0, 2).map((x) => x.rank + x.suit).join() === held.join() && after.deck.length === 44);
    check('the win is the bet × the pay', after.lastWin === 50 * payOf(after.kind) && after.balance === 950 + after.lastWin!);
    check('a deal without the chips is refused', deal(createContext({ balance: 10, bet: 50 }), deck).events[0].type === 'denied');
}

// the hint
check('hold a paying hand whole', suggestHold(cs('3C 3D 3H KS KC')).length === 5);
check('hold four to a royal over a paying straight? no – a straight is kept; four to a royal over a jacks pair', suggestHold(cs('10H JH QH KH 2C')).join() === '0,1,2,3');
check('hold a pair', suggestHold(cs('7C 7D 2H 9S KC')).join() === '0,1');
check('hold high cards (two at most)', suggestHold(cs('2C 5D 8H JS KC')).join() === '3,4');

// many hands through the machine with the hint: the return stays sane
{
    let s = 7;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shuffled = () => {
        const deck = fullDeck();
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    };
    const logic = new VideoPokerLogic();
    logic.start({ balance: 1_000_000, bet: 10 });
    let bet = 0;
    let won = 0;
    for (let i = 0; i < 20000; i++) {
        logic.send({ type: 'DEAL', deck: shuffled() });
        const ctx = logic.snapshot!.context;
        bet += ctx.bet;
        logic.send({ type: 'DRAW', held: suggestHold(ctx.hand) });
        won += logic.snapshot!.context.lastWin ?? 0;
    }
    const rtp = won / bet;
    check('20 000 hands with the hint: the return is between 85 % and 100 %', rtp > 0.85 && rtp < 1.0, `${(rtp * 100).toFixed(1)} %`);
    logic.destroy();
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
