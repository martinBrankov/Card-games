/** „Пика“ logic: bids, legal cards, trumps, tricks, team scoring (nil, bags), the end, whole games through the pure rules. Run with `node tools/check/logic.mjs spades`. */
import type { CardData } from '../../../src/components';
import { choosePlay, estimateBid } from '../../../src/game/spades/bot';
import { bid, botBid, botPlay, createContext, legalFor, play, scoreHand, startHand, takeTrick } from '../../../src/game/spades/moves';
import { DEFAULT_RULES, SEATS, beats, fullDeck, gameWinner, legalCards, scoreTeam, trickWinner, type Seat } from '../../../src/game/spades/rules';
import type { SpadesContext } from '../../../src/game/spades/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
const cs = (codes: string) => codes.split(' ').map(c);
const codes = (cards: readonly CardData[]) => cards.map((x) => x.rank + x.suit).join(' ');
const bids = (s: number, w: number, n: number, e: number): Record<Seat, number> => ({ south: s, west: w, north: n, east: e });

// ---- cards and tricks
check('follow suit when you can', codes(legalCards({ hand: cs('3D 9D 2S'), trick: [{ seat: 'west', card: c('5D') }], spadesBroken: false })) === '3D 9D');
check('void: anything, trumps too', legalCards({ hand: cs('2S 9H'), trick: [{ seat: 'west', card: c('5D') }], spadesBroken: false }).length === 2);
check('spades are not led before they are broken', codes(legalCards({ hand: cs('2S 9H'), trick: [], spadesBroken: false })) === '9H' && legalCards({ hand: cs('2S 3S'), trick: [], spadesBroken: false }).length === 2);
check('a trump beats the led suit; the led suit beats another', beats(c('2S'), c('AD'), 'D') && beats(c('3D'), c('AH'), 'D') && !beats(c('AH'), c('3D'), 'D'));
check('the highest trump takes the trick', trickWinner([{ seat: 'south', card: c('AD') }, { seat: 'west', card: c('3S') }, { seat: 'north', card: c('KD') }, { seat: 'east', card: c('9S') }]) === 'east');

// ---- scoring
const R = DEFAULT_RULES;
const tricks = (s: number, w: number, n: number, e: number): Record<Seat, number> => ({ south: s, west: w, north: n, east: e });
{
    const made = scoreTeam('us', bids(3, 4, 2, 3), tricks(4, 3, 2, 4), 0, R);
    check('made: 10 a bid trick + 1 a bag (bid 5, took 6 → 51)', made.made && made.points === 51 && made.bags === 1);
    const lost = scoreTeam('them', bids(3, 4, 2, 3), tricks(4, 2, 4, 3), 0, R);
    check('missed: −10 a bid trick (bid 7, took 5 → −70)', !lost.made && lost.points === -70);
    const nil = scoreTeam('us', bids(0, 4, 4, 3), tricks(0, 4, 5, 4), 0, R);
    check('a nil made: +100, the partner counts alone (bid 4, took 5 → 41 + 100)', nil.points === 141 && nil.nils[0].made);
    const nilLost = scoreTeam('us', bids(0, 4, 4, 3), tricks(1, 4, 4, 4), 0, R);
    check('a nil lost: −100 (its trick counts for the partner: bid 4 took 5 → 41 − 100)', nilLost.points === -59 && !nilLost.nils[0].made);
    const bags = scoreTeam('us', bids(2, 4, 2, 3), tricks(4, 3, 3, 3), 8, R);
    check('ten bags: −100 and the count starts again (8 + 3 → 1)', bags.bagPenalty && bags.bagsAfter === 1 && bags.points === 43 - 100);
}
check('the game: 300 wins (the higher), −200 loses, a tie plays on', gameWinner({ us: 310, them: 250 }, R) === 'us' && gameWinner({ us: 310, them: 320 }, R) === 'them' && gameWinner({ us: -210, them: 40 }, R) === 'them' && gameWinner({ us: 300, them: 300 }, R) === null && gameWinner({ us: 200, them: 100 }, R) === null);

// ---- bids, the bots
check('a bot bids its aces, guarded kings and long spades', estimateBid(cs('AS KS QS JS 10S 9S AH 3H 4D 5D 6C 7C 8C')) >= 5 && estimateBid(cs('2S 3H 4H 5H 6D 7D 8D 9C 10C JC 2C 3C 4C')) === 1);
check('a bot takes the trick with its lowest winner', choosePlay('west', cs('KD 9D 5D'), [{ seat: 'south', card: c('8D') }], cs('KD 9D 5D')).rank === '9');
check('a bot leaves the trick to its partner’s ace', choosePlay('west', cs('KD 3D'), [{ seat: 'east', card: c('AD') }, { seat: 'south', card: c('5D') }], cs('KD 3D')).rank === '3');
check('a bot trumps low when void', choosePlay('west', cs('2S 9S 4H'), [{ seat: 'south', card: c('8D') }], cs('2S 9S 4H')).rank === '2');
{
    let ctx = startHand(createContext()).context;
    check('the first bid is yours (east dealt), 13 cards each', ctx.dealer === 'east' && ctx.turn === 'south' && SEATS.every((s) => ctx.hands[s].length === 13), ctx.turn);
    check('a bid out of turn is refused', bid(ctx, 'north', 3) === null && bid(ctx, 'south', 14) === null);
    ctx = bid(ctx, 'south', 0)!.context;
    for (let i = 0; i < 3; i++) ctx = botBid(ctx)!.context;
    check('after four bids, the seat after the dealer leads', SEATS.every((s) => ctx.bids[s] !== null) && ctx.turn === 'south' && legalFor(ctx, 'south').length > 0);
}

// ---- whole games through the pure rules
function game(seed: number): { hands: number; winner: string | null } {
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
    let ctx: SpadesContext = createContext({ shuffle });
    let hands = 0;
    while (!ctx.winner && hands < 60) {
        ctx = startHand(ctx).context;
        hands++;
        for (let i = 0; i < 4; i++) ctx = (ctx.turn === 'south' ? bid(ctx, 'south', estimateBid(ctx.hands.south)) : botBid(ctx))!.context;
        for (let t = 0; t < 13; t++) {
            for (let i = 0; i < 4; i++) {
                const seat = ctx.turn;
                const legal = legalFor(ctx, seat);
                if (!legal.length) {
                    check(`game ${seed}: someone can always play`, false);
                    return { hands, winner: null };
                }
                ctx = seat === 'south' ? play(ctx, 'south', choosePlay('south', ctx.hands.south, ctx.trick, legal))!.context : botPlay(ctx)!.context;
            }
            ctx = takeTrick(ctx).context;
        }
        if (SEATS.reduce((sum, seat) => sum + ctx.tricks[seat], 0) !== 13) check(`game ${seed}: 13 tricks`, false);
        ctx = scoreHand(ctx).context;
    }
    return { hands, winner: ctx.winner };
}
let ended = 0;
let total = 0;
for (let seed = 1; seed <= 30; seed++) {
    const r = game(seed * 104729);
    if (r.winner) ended++;
    total += r.hands;
}
check('30 whole games: 13 tricks a hand, games end', ended === 30, `${ended}/30, ${(total / 30).toFixed(1)} hands a game`);
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
