/** „Сърца“ logic: passing, legal cards (2♣ first, follow suit, no points in the first trick, hearts broken), tricks, points, the moon, whole games through the pure rules. Run with `node tools/check/logic.mjs hearts`. */
import type { CardData } from '../../../src/components';
import { choosePass, choosePlay } from '../../../src/game/hearts/bot';
import { botPlay, createContext, legalFor, pass, play, scoreHand, startHand, takeTrick } from '../../../src/game/hearts/moves';
import { SEATS, cardPoints, directionOf, fullDeck, gameWinners, handPoints, legalCards, passTarget, trickWinner, type Seat } from '../../../src/game/hearts/rules';
import type { HeartsContext } from '../../../src/game/hearts/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
const cs = (codes: string) => codes.split(' ').map(c);
const codes = (cards: readonly CardData[]) => cards.map((x) => x.rank + x.suit).join(' ');

// ---- points, directions
check('a heart 1, the queen of spades 13, 26 in all', cardPoints(c('5H')) === 1 && cardPoints(c('QS')) === 13 && cardPoints(c('KS')) === 0 && fullDeck().reduce((s, x) => s + cardPoints(x), 0) === 26);
check('passing: left, right, across, none, again', ['left', 'right', 'across', 'none', 'left'].every((d, i) => directionOf(i + 1) === d));
check('left = the next seat clockwise (west), right = east, across = north', passTarget('south', 'left') === 'west' && passTarget('south', 'right') === 'east' && passTarget('south', 'across') === 'north');

// ---- legal cards
check('the 2♣ opens the hand', codes(legalCards({ hand: cs('2C 5C AH'), trick: [], firstTrick: true, heartsBroken: false })) === '2C');
check('follow the led suit', codes(legalCards({ hand: cs('3D 9D AH QS'), trick: [{ seat: 'west', card: c('5D') }], firstTrick: false, heartsBroken: false })) === '3D 9D');
check('void in the first trick: no hearts, no queen of spades', codes(legalCards({ hand: cs('3H 9H QS 4S'), trick: [{ seat: 'west', card: c('2C') }], firstTrick: true, heartsBroken: false })) === '4S');
check('…unless that is all it has', legalCards({ hand: cs('3H QS'), trick: [{ seat: 'west', card: c('2C') }], firstTrick: true, heartsBroken: false }).length === 2);
check('hearts are not led before they are broken', codes(legalCards({ hand: cs('3H 9D'), trick: [], firstTrick: false, heartsBroken: false })) === '9D');
check('…they are once broken, or when only hearts are left', legalCards({ hand: cs('3H 9D'), trick: [], firstTrick: false, heartsBroken: true }).length === 2 && codes(legalCards({ hand: cs('3H 9H'), trick: [], firstTrick: false, heartsBroken: false })) === '3H 9H');
check('the highest of the led suit takes the trick', trickWinner([{ seat: 'south', card: c('5D') }, { seat: 'west', card: c('AS') }, { seat: 'north', card: c('KD') }, { seat: 'east', card: c('9D') }]) === 'north');

// ---- the moon and the end
{
    const { points, moon } = handPoints({ south: 26, west: 0, north: 0, east: 0 });
    check('the moon: 0 for the shooter, 26 for each other', moon === 'south' && points.south === 0 && points.west === 26 && points.east === 26);
    check('the game ends at 100, the fewest win (ties share)', gameWinners({ south: 40, west: 101, north: 40, east: 70 }, 100)?.join() === 'south,north' && gameWinners({ south: 40, west: 99, north: 40, east: 70 }, 100) === null);
}

// ---- passing
{
    let ctx = startHand(createContext()).context;
    check('13 each, the bots chose three to pass', SEATS.every((s) => ctx.hands[s].length === 13) && SEATS.filter((s) => s !== 'south').every((s) => ctx.passing[s]?.length === 3));
    const mine = ctx.hands.south.slice(0, 3);
    const fromEast = ctx.passing.east!;
    const step = pass(ctx, mine)!;
    ctx = step.context;
    check('left: your three go to Георги, you get Иван’s', mine.every((m) => ctx.hands.west.some((x) => x.rank === m.rank && x.suit === m.suit)) && codes(step.events[0].type === 'passed' ? step.events[0].received : []) === codes(fromEast));
    check('still 13 each, the 2♣ holder leads', SEATS.every((s) => ctx.hands[s].length === 13) && ctx.hands[ctx.turn].some((x) => x.rank === '2' && x.suit === 'C'));
    check('passing two cards is refused', pass({ ...ctx, direction: 'left' }, ctx.hands.south.slice(0, 2)) === null);
}

// ---- the bots
check('a bot passes the queen, ace, king of spades first', codes(choosePass(cs('QS AS KS 2H 5D 9C'), 3)).split(' ').sort().join() === 'AS,KS,QS');
check('a bot throws the queen of spades when void', choosePlay([{ seat: 'west', card: c('5D') }], cs('QS 3C AH')).rank === 'Q');
check('a bot ducks under the trick', choosePlay([{ seat: 'west', card: c('9D') }], cs('3D 8D KD')).rank === '8');
check('a bot puts the queen on a king of spades', choosePlay([{ seat: 'west', card: c('KS') }], cs('2S QS')).rank === 'Q');

// ---- whole games through the pure rules
function game(seed: number): { hands: number; moons: number } {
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
    let ctx: HeartsContext = createContext({ shuffle });
    let hands = 0;
    let moons = 0;
    while (!ctx.winners && hands < 60) {
        ctx = startHand(ctx).context;
        hands++;
        if (ctx.direction !== 'none') ctx = pass(ctx, choosePass(ctx.hands.south, 3))!.context;
        for (let t = 0; t < 13; t++) {
            for (let i = 0; i < 4; i++) {
                const seat: Seat = ctx.turn;
                const legal = legalFor(ctx, seat);
                if (!legal.length) {
                    check(`game ${seed}: someone can always play`, false);
                    return { hands, moons };
                }
                ctx = seat === 'south' ? play(ctx, 'south', legal[Math.floor(random() * legal.length)])!.context : botPlay(ctx)!.context;
            }
            ctx = takeTrick(ctx).context;
        }
        const taken = SEATS.reduce((sum, seat) => sum + ctx.taken[seat], 0);
        if (taken !== 26 || SEATS.some((seat) => ctx.hands[seat].length)) check(`game ${seed} hand ${hands}: 26 points taken, hands empty`, false, `${taken}`);
        const scored = scoreHand(ctx);
        if (scored.events.some((e) => e.type === 'handScored' && e.moon)) moons++;
        ctx = scored.context;
    }
    if (!ctx.winners) check(`game ${seed}: ends`, false);
    return { hands, moons };
}
let total = 0;
let moons = 0;
for (let seed = 1; seed <= 30; seed++) {
    const r = game(seed * 7919);
    total += r.hands;
    moons += r.moons;
}
check('30 whole games: every hand gives out 26 points, every game ends at 100', true, `${(total / 30).toFixed(1)} hands a game, ${moons} moons`);
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
