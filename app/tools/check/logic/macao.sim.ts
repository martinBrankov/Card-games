/** „Макао“ logic: matching, attacks (2, 3, K♥, K♠) adding up, fours, jacks' demands, aces' suits, drawing, whole rounds through the pure rules. Run with `node tools/check/logic.mjs macao`. */
import type { CardData } from '../../../src/components';
import { chooseFor } from '../../../src/game/macao/bot';
import { botStep, createContext, playCard, startRound } from '../../../src/game/macao/moves';
import { SEATS, canPlay, deal, draw, fullDeck, isSpecial, pass, play, type Seat, type Table } from '../../../src/game/macao/rules';
import type { MacaoContext } from '../../../src/game/macao/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const c = (code: string): CardData => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
const cs = (codes: string) => (codes ? codes.split(' ').map(c) : []);
const keep = (cards: CardData[]) => cards;
const table = (top: string, hands: Partial<Record<Seat, string>>, extra: Partial<Table> = {}): Table => ({
    hands: { south: cs(hands.south ?? ''), west: cs(hands.west ?? ''), north: cs(hands.north ?? ''), east: cs(hands.east ?? '') },
    stock: cs('2C 3C 4C 5C 6C 7C 8C 9C 10C'),
    pile: [c(top)],
    turn: 'south',
    empty: [false, false, false, false],
    attack: 0,
    skip: false,
    suit: null,
    demand: null,
    drawn: null,
    winner: null,
    ...extra,
});

// ---- the deal
{
    const t = deal(fullDeck(), 5);
    check('five each, the first card up is not special, 31 in the stock', SEATS.every((s) => t.hands[s].length === 5) && !isSpecial(t.pile[0]) && t.stock.length === 31);
}

// ---- matching and the specials
{
    const t = table('7H', { south: '9H 7S 9S AS QD', west: 'KH' });
    check('a card of the suit or the rank', canPlay(t, c('9H')) && canPlay(t, c('7S')) && !canPlay(t, c('9S')));
    const two = play(table('7H', { south: '2H 5D', west: '2S 9D', north: 'KH' }), c('2H'));
    check('a 2: the next player must draw 2…', two.attack === 2 && two.turn === 'west');
    check('…or answer with an attack card (2 on 2, K♥ on 2♥)', canPlay(two, c('2S')) && canPlay({ ...two, turn: 'north' }, c('KH')) && !canPlay(two, c('9D')));
    const both = play(two, c('2S'));
    check('the answers add up (2 + 2 = 4 for the next)', both.attack === 4 && both.turn === 'north');
    const drew = draw(both, keep);
    check('drawing takes them all and ends the turn', drew.cards.length === 4 && drew.table.attack === 0 && drew.table.turn === 'east');
    const kSpades = play(table('5S', { south: 'KS 3D', east: '9C' }), c('KS'));
    check('K♠: the player before (east) draws 5', kSpades.attack === 5 && kSpades.turn === 'east');
    const four = play(table('4C', { south: '4D 7D', west: '9C' }), c('4D'));
    check('a 4: the next stands unless it has a 4', four.skip && !canPlay(four, c('9C')) && draw(four, keep).stood && draw(four, keep).table.turn === 'north');
    const jack = play(table('7H', { south: 'JH 2D', west: '7S 8S', north: 'JC', east: '8D' }), c('JH'), { rank: '8' });
    check('a J asks for a rank: only that rank or a J', jack.demand?.rank === '8' && canPlay(jack, c('8S')) && !canPlay(jack, c('7S')));
    let round = jack;
    for (let i = 0; i < 4; i++) {
        const d = draw(round, keep).table;
        round = d.drawn ? pass(d) : d;
    }
    check('the demand ends after one round of the table', round.demand === null, JSON.stringify(round.demand));
    const ace = play(table('7H', { south: 'AH 3D', west: '9C 9H' }), c('AH'), { suit: 'C' });
    check('an A changes the suit', ace.suit === 'C' && canPlay(ace, c('9C')) && !canPlay(ace, c('9H')));
    const out = play(table('7H', { south: '9H' }), c('9H'));
    check('the last card wins', out.winner === 'south');
    const drawnOne = draw(table('7H', { south: '2C' }, { stock: cs('9H') }), keep);
    check('a drawn card that fits may be played (only that one)', drawnOne.table.drawn?.rank === '9' && drawnOne.table.turn === 'south' && !canPlay(drawnOne.table, c('2C')));
}

// ---- the bots' choices
check('an ace asks for the suit it holds most', chooseFor(cs('AH 9C 8C 2D'), c('AH')).suit === 'C');
check('a jack asks for a rank it holds (or none)', chooseFor(cs('JH 7C 7D 2D'), c('JH')).rank === '7' && chooseFor(cs('JH 2D'), c('JH')).rank === null);

// ---- whole rounds through the pure rules (you play like the bots)
function rounds(seed: number): { rounds: number; turns: number } {
    let s = seed;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shuffle = (cards: CardData[]) => {
        const deck = [...cards];
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    };
    let ctx: MacaoContext = createContext({ shuffle });
    let turns = 0;
    for (let r = 0; r < 5; r++) {
        ctx = startRound(ctx).context;
        for (let guard = 0; guard < 2000 && !ctx.table.winner; guard++, turns++) {
            const step = botStep(ctx);
            if (!step) {
                check(`seed ${seed}: a turn can always be played`, false, JSON.stringify(ctx.table.turn));
                return { rounds: r, turns };
            }
            ctx = step.context;
            const all = [...SEATS.flatMap((x) => ctx.table.hands[x]), ...ctx.table.stock, ...ctx.table.pile];
            if (all.length !== 52 || new Set(all.map((x) => x.rank + x.suit)).size !== 52) {
                check(`seed ${seed}: 52 cards kept`, false, `${all.length}`);
                return { rounds: r, turns };
            }
        }
        if (!ctx.table.winner) {
            check(`seed ${seed}: the round ends`, false);
            return { rounds: r, turns };
        }
    }
    return { rounds: 5, turns };
}
let done = 0;
let turns = 0;
for (let seed = 1; seed <= 20; seed++) {
    const r = rounds(seed * 6151);
    done += r.rounds;
    turns += r.turns;
}
check('100 whole rounds: 52 cards kept, every round has a winner', done === 100, `${done}, ${(turns / Math.max(1, done)).toFixed(0)} turns a round`);
check('a wrong card is refused', playCard(startRound(createContext()).context, 'south', c('2Z' as never) as CardData) === null);
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
