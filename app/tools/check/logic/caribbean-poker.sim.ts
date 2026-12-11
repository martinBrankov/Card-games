/** „Карибски покер“ logic: hand ranks and ties, the dealer's qualifying, the settlement of every outcome, the bank, the return of the hint strategy. Run with `node tools/check/logic.mjs caribbean-poker`. */
import type { CardData } from '../../../src/components';
import { CaribbeanLogic } from '../../../src/game/caribbean-poker/CaribbeanLogic';
import { createContext, deal, decide } from '../../../src/game/caribbean-poker/moves';
import { compare, evaluate, fullDeck, qualifies, settle, shouldRaise } from '../../../src/game/caribbean-poker/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
const cs = (codes: string) => codes.split(' ').map(c);

check('royal, straight flush, wheel straight', evaluate(cs('10H JH QH KH AH')).category === 'royalFlush' && evaluate(cs('5S 6S 7S 8S 9S')).category === 'straightFlush' && evaluate(cs('AC 2D 3H 4S 5C')).tiebreak[0] === 5);
check('a higher pair beats a lower; kickers decide equal pairs', compare(evaluate(cs('KC KD 2H 3S 4C')), evaluate(cs('QC QD AH KS JC'))) > 0 && compare(evaluate(cs('9C 9D AH 3S 2C')), evaluate(cs('9H 9S KH QS JC'))) > 0);
check('equal hands tie', compare(evaluate(cs('9C 9D AH 3S 2C')), evaluate(cs('9H 9S AD 3C 2D'))) === 0);
check('the dealer qualifies with A-K or better', qualifies(evaluate(cs('AC KD 5H 3S 2C'))) && !qualifies(evaluate(cs('AC QD 5H 3S 2C'))) && qualifies(evaluate(cs('2C 2D 5H 3S 7C'))));

// the settlement (ante 10, raise 20)
check('fold: everything lost', settle(cs('2C 5D 9H JS KC'), cs('AC KD 5H 3S 2D'), 10, false).returned === 0);
check('the dealer does not qualify: the ante 1:1, the raise back (10 + 10 + 20)', settle(cs('2C 2D 9H JS KC'), cs('AC QD 5H 3S 7D'), 10, true).returned === 40);
const flush = settle(cs('2H 5H 9H JH KH'), cs('AC KD 5S 3S 7D'), 10, true);
check('a win: the ante 1:1, the raise by the table (a flush 5:1 → 20 + 20 + 100)', flush.outcome === 'win' && flush.returned === 20 + 20 + 100, `${flush.returned}`);
check('a loss: nothing back', settle(cs('2C 3D 9H JS KC'), cs('AC KD 5H 3S 7D'), 10, true).outcome === 'lose');
check('a tie: the stakes back', settle(cs('9C 9D AH 3S 2C'), cs('9H 9S AD 3C 2D'), 10, true).returned === 30);

// the bank
{
    let ctx = createContext({ balance: 1000, ante: 50 });
    ctx = deal(ctx, fullDeck()).context;
    check('a deal: the ante leaves the bank, five cards each', ctx.balance === 950 && ctx.player.length === 5 && ctx.dealer.length === 5);
    const folded = decide(ctx, false).context;
    check('fold: the ante is gone', folded.balance === 950);
    check('a round needs three antes in the bank', deal(createContext({ balance: 100, ante: 50 }), fullDeck()).events[0].type === 'denied');
}

// many rounds with the hint
{
    let s = 11;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shuffled = () => {
        const deck = fullDeck();
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    };
    const logic = new CaribbeanLogic();
    logic.start({ balance: 10_000_000, ante: 10 });
    let staked = 0;
    let back = 0;
    for (let i = 0; i < 40000; i++) {
        logic.send({ type: 'DEAL', deck: shuffled() });
        const ctx = logic.snapshot!.context;
        const raise = shouldRaise(ctx.player);
        staked += ctx.ante * (raise ? 3 : 1);
        logic.send({ type: raise ? 'RAISE' : 'FOLD' });
        back += logic.snapshot!.context.last!.returned;
    }
    const rtp = back / staked;
    check('40 000 rounds with the hint: the return is a casino one (88 – 99 %)', rtp > 0.88 && rtp < 0.99, `${(rtp * 100).toFixed(1)} %`);
    logic.destroy();
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
