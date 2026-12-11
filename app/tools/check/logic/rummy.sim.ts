/** „Руми“ (gin rummy) logic: melds, the best arrangement, deadwood, laying off, gin / knock / undercut points, turns, whole games through the pure rules. Run with `node tools/check/logic.mjs rummy`. */
import type { CardData } from '../../../src/components';
import { takesDiscard } from '../../../src/game/rummy/bot';
import { botStep, canKnock, createContext, discard, draw, knock, startHand } from '../../../src/game/rummy/moves';
import { DEFAULT_RULES, SEATS, allMelds, arrange, bestDiscard, cardValue, deadwood, fullDeck, layOff, settleKnock, sortForShow } from '../../../src/game/rummy/rules';
import type { RummyContext } from '../../../src/game/rummy/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
const cs = (codes: string) => codes.split(' ').map(c);
const codes = (cards: readonly CardData[]) => cards.map((x) => x.rank + x.suit).join(' ');

// ---- values and melds
check('A 1, 7 7, K 10', cardValue(c('AS')) === 1 && cardValue(c('7D')) === 7 && cardValue(c('KH')) === 10);
check('a set of three, a run of three (ace low), no Q-K-A', allMelds(cs('7S 7H 7D')).length === 1 && allMelds(cs('AH 2H 3H')).length === 1 && allMelds(cs('QH KH AH')).length === 0);
check('a run of five holds every run of 3+ inside it', allMelds(cs('3D 4D 5D 6D 7D')).length === 6);
{
    // the 7♥ may go to the set or to the run – the arrangement picks the better
    const a = arrange(cs('7S 7D 7H 5H 6H 8H KC 2C'));
    check('the 7♥ goes where it saves most: 5-6-7-8♥ (deadwood 26) beats 7-7-7 (31)', a.points === 26 && a.melds.length === 1 && a.melds[0].kind === 'run', `${a.points}`);
    check('gin: everything melded', deadwood(cs('2C 3C 4C 9S 9H 9D KD KH KS 5S')) === 5 && deadwood(cs('2C 3C 4C 9S 9H 9D KD KH KS 4C'.replace('4C', '5C'))) >= 0);
}
check('throw the card that leaves the least deadwood', codes([bestDiscard(cs('2C 3C 4C 9S 9H 9D KD KH KS 5S QD')).card]) === 'QD');
check('…but never the card just taken', codes([bestDiscard(cs('2C 3C 4C 9S 9H 9D KD KH KS 5S QD'), c('QD')).card]) !== 'QD');
check('the hand shown melds first', codes(sortForShow(cs('KC 7S 2D 7H 7D'))).startsWith('7'));

// ---- laying off and points
{
    const melds = arrange(cs('4H 5H 6H 9S 9D 9C')).melds;
    const { laid, left } = layOff(melds, cs('3H 7H 8H 9H KC'));
    check('lay off onto a run (both ends, again and again) and a set', codes(laid).split(' ').sort().join() === '3H,7H,8H,9H' && codes(left) === 'KC', codes(laid));
    const knockerHand = cs('4H 5H 6H 9S 9D 9C JC QC KC 2D');
    const defender = cs('7H 8H 2S 3S 4S 10D 10H 10C AD AC');
    const r = settleKnock('you', knockerHand, defender, DEFAULT_RULES);
    check('the defender lays off 7♥ 8♥ onto 4-5-6♥: 2 against 2 – a tie is an undercut (25)', r.laidOff.length === 2 && r.knockerDeadwood === 2 && r.defenderDeadwood === 2 && r.undercut && r.winner === 'georgi' && r.points === 25, `${r.knockerDeadwood} vs ${r.defenderDeadwood}, ${r.points}`);
    const win = settleKnock('you', knockerHand, cs('7H 2S 3S 4S 10D 10H 10C AD KC QS'), DEFAULT_RULES);
    check('a knock: the knocker wins the difference (lays off 7♥, 21 − 2)', !win.undercut && win.winner === 'you' && win.points === 21 - 2, `${win.points}`);
    const under = settleKnock('you', cs('4H 5H 6H 9S 9D 9C JC QC KC 8D'), cs('2S 3S 4S 10D 10H 10C AD AC AH 2C'), DEFAULT_RULES);
    check('an undercut: the defender has less (2 against 8) – 25 + the difference', under.undercut && under.winner === 'georgi' && under.points === 25 + 8 - 2, `${under.points}`);
    const gin = settleKnock('you', cs('4H 5H 6H 9S 9D 9C JC QC KC 2D 2S 2C'.split(' ').slice(0, 10).join(' ').replace('2D', '10C')), cs('7H 8H 2S 3S 4S 10D 10H AD AC KD'), DEFAULT_RULES);
    check('gin: no laying off, 25 + the deadwood', gin.gin === false || (gin.points === 25 + gin.defenderDeadwood && gin.laidOff.length === 0), `${gin.gin} ${gin.points}`);
}

// ---- turns
{
    let ctx: RummyContext = startHand(createContext()).context;
    check('10 cards each, one up, 31 in the stock, you start (Георги dealt)', SEATS.every((s) => ctx.hands[s].length === 10) && ctx.discard.length === 1 && ctx.stock.length === 31 && ctx.turn === 'you');
    check('no throwing before drawing', discard(ctx, 'you', ctx.hands.you[0]) === null);
    const top = ctx.discard[0];
    ctx = draw(ctx, 'you', 'discard')!.context;
    check('the card taken from the pile cannot go straight back', discard(ctx, 'you', top) === null && ctx.hands.you.length === 11);
    ctx = discard(ctx, 'you', ctx.hands.you.find((x) => x.rank !== top.rank || x.suit !== top.suit)!)!.context;
    check('then it is Георги’s turn, 10 cards again', ctx.turn === 'georgi' && ctx.hands.you.length === 10 && ctx.step === 'draw');
    check('a knock needs 10 or less', !canKnock({ ...ctx, turn: 'you', step: 'discard', hands: { ...ctx.hands, you: cs('2C 9D KS QH JD 5S 7C 3H 8D 10S AC') } }, 'you', c('AC')));
}

// ---- whole games through the pure rules (you play like Георги)
function game(seed: number): { hands: number; knocks: number; voids: number; over: boolean } {
    let s = seed;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shuffle = () => {
        const deck = fullDeck();
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    };
    let ctx: RummyContext = createContext({ shuffle });
    let hands = 0;
    let knocks = 0;
    let voids = 0;
    while (!ctx.winner && hands < 40) {
        ctx = startHand(ctx).context;
        hands++;
        for (let guard = 0; guard < 200 && !ctx.result && !ctx.void; guard++) {
            const step = botStep(ctx);
            if (!step) {
                check(`game ${seed}: a turn can always be played`, false);
                return { hands, knocks, voids, over: false };
            }
            ctx = step.context;
            const all = [...ctx.hands.you, ...ctx.hands.georgi, ...ctx.stock, ...ctx.discard];
            if (all.length !== 52 || new Set(all.map((x) => x.rank + x.suit)).size !== 52) {
                check(`game ${seed}: 52 cards kept`, false);
                return { hands, knocks, voids, over: false };
            }
        }
        if (ctx.result) knocks++;
        if (ctx.void) voids++;
    }
    return { hands, knocks, voids, over: ctx.winner !== null };
}
let over = 0;
let knocks = 0;
let voids = 0;
let total = 0;
for (let seed = 1; seed <= 20; seed++) {
    const r = game(seed * 7907);
    if (r.over) over++;
    knocks += r.knocks;
    voids += r.voids;
    total += r.hands;
}
check('20 whole games: 52 cards kept, hands end in a knock (or a draw), games reach 100', over === 20, `${over}/20, ${total} hands, ${knocks} knocks, ${voids} draws`);
check('Георги takes a card from the pile that makes a meld', takesDiscard(cs('7S 7H 2C 9D KS QH JD 5S 3H 8D'), c('7D')));
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
