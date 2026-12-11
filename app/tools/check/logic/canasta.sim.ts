/** „Канаста“ logic: melds and wild cards, canastas, red threes, the minimum first meld, taking the pile, going out, points, whole games through the pure rules. Run with `node tools/check/logic.mjs canasta`. */
import { playTurn, wantsPile } from '../../../src/game/canasta/bot';
import { botDraw, botPlay, createContext, scoreHand, startHand } from '../../../src/game/canasta/moves';
import { DEFAULT_RULES, SEATS, addToMeld, cardValue, deal, discard, minimumMeld, newMeld, scoreSeat, takePile, twoDecks, validMeld, type CCard, type Table } from '../../../src/game/canasta/rules';
import type { CanastaContext } from '../../../src/game/canasta/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
let serial = 0;
const c = (code: string): CCard => ({ id: `t${serial++}`, rank: code.slice(0, -1) as CCard['rank'], suit: code.slice(-1) as CCard['suit'] });
const cs = (codes: string) => (codes ? codes.split(' ').map(c) : []);
const empty = (): Table => ({ hands: { you: [], georgi: [] }, stock: cs('4C 5C 6C 7C 8C 9C'), pile: cs('9S'), melds: { you: [], georgi: [] }, redThrees: { you: [], georgi: [] }, opened: { you: false, georgi: false }, turn: 'you', step: 'play', out: null, ended: false });

// ---- cards, melds
check('104 cards, two of each', twoDecks().length === 104 && new Set(twoDecks().map((x) => x.id)).size === 104);
check('values: 2 and A 20, K–8 10, 7–4 5', cardValue(c('2H')) === 20 && cardValue(c('AS')) === 20 && cardValue(c('8D')) === 10 && cardValue(c('7C')) === 5);
check('a meld: three of a rank; two naturals and a wild; not one natural and two wilds; no threes', validMeld(cs('7H 7S 7D')) && validMeld(cs('7H 7S 2D')) && !validMeld(cs('7H 2S 2D')) && !validMeld(cs('3S 3C 3S')));
check('never more than three wild cards', !validMeld(cs('9H 9S 9D 9C 2H 2S 2D 2C')) && validMeld(cs('9H 9S 9D 2H 2S 2D')));
{
    const t = deal(twoDecks(), 15, 'you');
    const all = [...t.hands.you, ...t.hands.georgi, ...t.stock, ...t.pile, ...t.redThrees.you, ...t.redThrees.georgi];
    check('the deal: 15 each with no red three in the hands, the up card neither wild nor a red three, 104 kept', t.hands.you.length === 15 && t.hands.georgi.length === 15 && !t.hands.you.some((x) => x.rank === '3' && 'HD'.includes(x.suit)) && t.pile[0].rank !== '2' && all.length === 104);
}
check('the minimum first meld: 15 below 0, 50, 90 from 1500', minimumMeld(-10) === 15 && minimumMeld(0) === 50 && minimumMeld(1600) === 90);

// ---- melding
{
    const t = empty();
    t.hands.you = cs('KH KS KD 5H 5S 5D 9C');
    const low = newMeld(t, t.hands.you.slice(3, 6).map((x) => x.id), 50);
    check('the first meld must reach the minimum (5 5 5 = 15 < 50)', low === null);
    const high = newMeld(t, t.hands.you.slice(0, 3).map((x) => x.id), 50)!;
    check('K K K = 30… still < 50: refused; with the minimum 15 it is laid', high === null && newMeld(t, t.hands.you.slice(0, 3).map((x) => x.id), 15) !== null);
    const opened = newMeld({ ...t, opened: { you: true, georgi: false } }, t.hands.you.slice(3, 6).map((x) => x.id), 50)!;
    check('after the first meld any valid meld goes down', opened !== null && opened.melds.you.length === 1);
    check('a second meld of the same rank is refused (add to it instead)', newMeld({ ...opened, hands: { ...opened.hands, you: [...opened.hands.you, ...cs('5C 5H 5S')] } }, cs('5C 5H 5S').map((x) => x.id), 50) === null);
}
{
    const t = empty();
    t.opened.you = true;
    t.melds.you = [{ rank: '9', cards: cs('9H 9S 9D 9C 9H 2S') }];
    t.hands.you = cs('9D 4C 4S');
    const r = addToMeld(t, '9', [t.hands.you[0].id])!;
    check('seven cards make a canasta', r.melds.you[0].cards.length === 7);
    check('no going out without a canasta: the last card cannot be thrown…', discard({ ...empty(), hands: { you: cs('4C'), georgi: [] } }, 'x') === null && discard({ ...t, hands: { ...t.hands, you: [t.hands.you[1]] } }, t.hands.you[1].id) === null);
    const out = discard({ ...r, hands: { ...r.hands, you: [r.hands.you[0]] } }, r.hands.you[0].id)!;
    check('…with one it goes out', out.out === 'you');
}

// ---- the pile
{
    const t = empty();
    t.step = 'draw';
    t.pile = cs('4D KC 8S 8D');
    t.hands.you = cs('8H 8C 5S');
    const r = takePile(t, 15)!;
    check('the pile is taken with two naturals of its top: they make a meld, the rest goes to the hand', r && r.melds.you[0].cards.length === 3 && r.hands.you.length === 4 && r.pile.length === 0 && r.opened.you);
    check('not with one natural, not when the top is a black three', takePile({ ...t, hands: { ...t.hands, you: cs('8H 5S') } }, 15) === null && takePile({ ...t, pile: cs('8S 3C') }, 15) === null);
    check('not when the first meld would stay under the minimum', takePile({ ...t, pile: cs('4D 4S'), hands: { ...t.hands, you: cs('4H 4C 9S') } }, 50) === null);
}

// ---- points
{
    const t = empty();
    t.melds.you = [{ rank: 'K', cards: cs('KH KS KD KC KH KS KD') }, { rank: '7', cards: cs('7H 7S 2D') }];
    t.redThrees.you = cs('3H');
    t.hands.you = cs('AS');
    t.out = null;
    const s = scoreSeat(t, 'you', DEFAULT_RULES);
    check('points: melds 70 + 30, a natural canasta 500, a red three 100, minus the ace in hand', s.total === 70 + 30 + 500 + 100 - 20, `${s.total}`);
    const lonely = scoreSeat({ ...empty(), redThrees: { you: cs('3D'), georgi: [] } }, 'you', DEFAULT_RULES);
    check('a red three counts against a seat with no meld', lonely.redThrees === -100);
}

// ---- whole games: both play like Георги
function game(seed: number): { hands: number; outs: number; over: boolean } {
    let s = seed;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shuffle = (cards: CCard[]) => {
        const deck = [...cards];
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    };
    let ctx: CanastaContext = createContext({ shuffle });
    let hands = 0;
    let outs = 0;
    while (!ctx.winner && hands < 30) {
        ctx = startHand(ctx).context;
        hands++;
        for (let guard = 0; guard < 400 && !ctx.table.out && !ctx.table.ended; guard++) {
            const turn = ctx.table.turn;
            const playing = ctx.table.step === 'play';
            ctx = (playing ? botPlay(ctx) : botDraw(ctx)).context;
            if (playing && ctx.table.turn === turn && !ctx.table.out && !ctx.table.ended) {
                check(`game ${seed}: a play step always ends with a throw (or going out)`, false);
                return { hands, outs, over: false };
            }
            const t = ctx.table;
            const all = [...SEATS.flatMap((x) => [...t.hands[x], ...t.redThrees[x], ...t.melds[x].flatMap((m) => m.cards)]), ...t.stock, ...t.pile];
            if (all.length !== 104 || new Set(all.map((x) => x.id)).size !== 104) {
                check(`game ${seed}: 104 cards kept`, false, `${all.length}`);
                return { hands, outs, over: false };
            }
            if (SEATS.some((x) => t.melds[x].some((m) => !validMeld(m.cards)))) {
                check(`game ${seed}: every meld valid`, false);
                return { hands, outs, over: false };
            }
        }
        if (ctx.table.out) outs++;
        ctx = scoreHand(ctx).context;
    }
    return { hands, outs, over: ctx.winner !== null };
}
let over = 0;
let hands = 0;
let outs = 0;
for (let seed = 1; seed <= 12; seed++) {
    const r = game(seed * 2741);
    if (r.over) over++;
    hands += r.hands;
    outs += r.outs;
}
check('12 whole games: 104 cards kept, melds valid, games reach 2500', over === 12, `${over}/12, ${hands} hands, ${outs} went out`);
check('Георги takes a pile worth it', wantsPile({ ...empty(), step: 'draw', pile: cs('4D 8S'), hands: { you: cs('8H 8C 5S'), georgi: [] } }, 15));
check('playTurn always ends with a throw (or out)', (() => {
    const t = { ...empty(), hands: { you: cs('KH KS KD 4C 9S'), georgi: [] }, opened: { you: true, georgi: false } };
    const r = playTurn(t, 50);
    return r.turn === 'georgi' || r.out === 'you';
})());
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
