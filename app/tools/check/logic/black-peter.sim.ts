/** Black Peter: pure rules, fixed deals, draw / skip / end scenarios and seeded full games. Run with `node tools/check/logic.mjs black-peter`. */
import type { CardData, Rank } from '../../../src/components';
import { BlackPeterLogic, type BlackPeterEmitted } from '../../../src/game/black-peter/BlackPeterLogic';
import { botDraw, canDraw, createContext, deal, draw, totalCards } from '../../../src/game/black-peter/moves';
import { PETER, nextActive, dealHands, isPair, newDeck, removePairs, shuffledDeck, type Seat } from '../../../src/game/black-peter/rules';

const c = (rank: Rank, suit: CardData['suit']): CardData => ({ rank, suit });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const seeded = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const keyOf = (card: CardData) => `${card.rank}${card.suit}`;

// ---- rules
check('deck has 25 unique cards', newDeck().length === 25 && new Set(newDeck().map(keyOf)).size === 25);
check('pair = same value, same colour', isPair(c('9', 'H'), c('9', 'D')) && isPair(c('9', 'C'), c('9', 'S')));
check('no pair across colours / values / itself', !isPair(c('9', 'H'), c('9', 'S')) && !isPair(c('9', 'H'), c('10', 'H')) && !isPair(c('9', 'H'), c('9', 'H')));
check('Black Peter pairs with nothing', newDeck().every((x) => !isPair(PETER, x)));
check('deal sizes 7/6/6/6', dealHands(newDeck()).map((h) => h.length).join() === '7,6,6,6');
const stripped = removePairs([c('9', 'H'), c('K', 'S'), c('9', 'D'), PETER, c('K', 'C')]);
check('removePairs', stripped.pairs.length === 2 && stripped.hand.length === 1 && stripped.hand[0] === PETER);

// ---- a fixed deal: deck order = hands 7/6/6/6
const fixed = [
    // seat 0 (7): pair 9H 9D, KS KC pair, A♥ , 10♥, PETER
    c('9', 'H'), c('9', 'D'), c('K', 'S'), c('K', 'C'), c('A', 'H'), c('10', 'H'), PETER,
    // seat 1 (6): AD (pairs with AH), 10D (pairs with 10H), JH, QH, JS, QS
    c('A', 'D'), c('10', 'D'), c('J', 'H'), c('Q', 'H'), c('J', 'S'), c('Q', 'S'),
    // seat 2 (6): JD (with JH), QD (with QH), 9S, 9C(pair 9S), 10S, 10C(pair)
    c('J', 'D'), c('Q', 'D'), c('9', 'S'), c('9', 'C'), c('10', 'S'), c('10', 'C'),
    // seat 3 (6): KH, KD (pair), AS, AC (pair), JC (with JS), QC (with QS)
    c('K', 'H'), c('K', 'D'), c('A', 'S'), c('A', 'C'), c('J', 'C'), c('Q', 'C'),
];
check('fixed deck is 25 unique', fixed.length === 25 && new Set(fixed.map(keyOf)).size === 25);
const rnd = (values: number[]) => { let i = 0; return () => values[i++ % values.length]; };
const ctx0 = createContext({ shuffle: () => fixed, random: rnd([0]) });
const dealt = deal(ctx0);
check('start pairs removed', dealt.context.hands.map((h) => h.length).join() === '3,6,2,2', dealt.context.hands.map((h) => h.length).join());
check('cards are conserved after deal', totalCards(dealt.context) === 25);
check('human starts', dealt.context.turn === 0 && dealt.context.donor === 1);
// hand-made table: empty seats are skipped, also across the last → first seat
const table = { ...createContext({ random: rnd([0]) }), hands: [[c('9', 'H')], [c('9', 'D'), c('10', 'S')], [c('10', 'C'), PETER], []] as CardData[][], turn: 0 as Seat, donor: 1 as Seat };
const t1 = draw(table, 0);
check('human out after the pair: hand empty, turn to seat 1', t1.context.hands[0].length === 0 && t1.context.turn === 1 && t1.context.donor === 2);
const t2 = deal({ ...table, shuffle: () => fixed });
check('skip: after seat 2 comes seat 1 over empty seats 3 and 0', nextActive(t1.context.hands, 2) === 1 && t2.context.hands.length === 4);
const t3 = draw(t1.context, 0);
check('bot ends the game: seat 2 loses with Black Peter', t3.context.loser === 2 && t3.events.some((e) => e.type === 'gameOver'));

// human draws AD (index 0) from seat 1: pairs with A♥
const s1 = draw(dealt.context, 0);
check('draw with a new pair', s1.events.map((e) => e.type).join() === 'drew,pairsOut' && s1.context.hands[0].length === 2 && s1.context.hands[1].length === 5, s1.context.hands.map((h) => h.length).join());
check('turn passes to seat 1', s1.context.turn === 1 && s1.context.donor === 2);
// draw without a pair: take QH? seat 1 hands now [10D, JH, QH, JS, QS]; seat 0 has 10H + PETER -> take 10D pairs; take JH no pair
const s2 = draw({ ...dealt.context }, 2);
check('draw without a pair (JH)', s2.events.length === 1 && s2.context.hands[0].length === 4);
check('invalid index is ignored', draw(dealt.context, 9).context === dealt.context && draw(dealt.context, -1).events.length === 0 && !canDraw(dealt.context, 1.5));
check('conserved after draws', totalCards(s1.context) === 25 && totalCards(s2.context) === 25);

// ---- invariants over seeded full games with the pure steps
for (let seed = 1; seed <= 200; seed++) {
    const rand = seeded(seed);
    let ctx = deal(createContext({ shuffle: () => shuffledDeck(rand), random: rand })).context;
    let turns = 0, ok = true;
    while (ctx.loser === null && turns++ < 200) {
        ctx = botDraw(ctx).context;
        if (totalCards(ctx) !== 25) ok = false;
        if (ctx.hands.flat().filter((x) => x.rank === PETER.rank && x.suit === PETER.suit).length + ctx.discarded.filter((x) => x === PETER).length !== 1) ok = false;
    }
    if (!ok || ctx.loser === null || ctx.hands[ctx.loser].length !== 1 || ctx.hands[ctx.loser][0] !== PETER || ctx.hands.flat().length !== 1 || ctx.discarded.length !== 24) { check(`seed ${seed} full game`, false, `turns ${turns}`); break; }
    if (seed === 200) check('200 seeded games: conserved, one loser holding Black Peter alone, 24 laid down', true);
}

// ---- the machine
async function machine() {
    const logic = new BlackPeterLogic();
    const ev: BlackPeterEmitted[] = [];
    for (const t of ['dealt', 'drew', 'pairsOut', 'gameOver'] as const) logic.on$(t).subscribe((e) => ev.push(e));
    logic.start({ shuffle: () => fixed, random: rnd([0]), botDelay: 20, settleDelay: 20 });
    check('human turn first', logic.snapshot!.hasTag('humanTurn'));
    logic.send({ type: 'PICK', index: 9 });
    check('index outside the row ignored', logic.snapshot!.hasTag('humanTurn'));
    logic.send({ type: 'PICK', index: 0 });
    check('pick moves one card', logic.snapshot!.context.hands[1].length === 5 && logic.snapshot!.hasTag('settling'));
    const before = JSON.stringify(logic.snapshot!.context.hands);
    logic.send({ type: 'PICK', index: 0 });
    check('repeated pick changes nothing', JSON.stringify(logic.snapshot!.context.hands) === before);
    await sleep(5);
    logic.send({ type: 'PICK', index: 0 });
    check('pick during the pause ignored', JSON.stringify(logic.snapshot!.context.hands) === before);
    const until = Date.now() + 2000;
    while (!logic.snapshot!.hasTag('botTurn') && Date.now() < until) await sleep(2);
    check('bot turn: pick ignored', logic.snapshot!.hasTag('botTurn') && !logic.can({ type: 'PICK', index: 0 }));
    // restart while a bot waits: clean deal, old timer cancelled
    logic.send({ type: 'NEW_GAME' });
    check('restart: fresh deal', logic.snapshot!.context.hands.map((h) => h.length).join() === '3,6,2,2' && logic.snapshot!.hasTag('humanTurn'));
    await sleep(60);
    check('restart: no late bot move', logic.snapshot!.hasTag('humanTurn') && logic.snapshot!.context.hands.map((h) => h.length).join() === '3,6,2,2');
    logic.destroy();

    // whole game played by the machine, human picks the first card each time
    const full = new BlackPeterLogic();
    const r = seeded(7);
    full.start({ shuffle: () => shuffledDeck(r), random: r, botDelay: 2, settleDelay: 2 });
    for (let i = 0; i < 400 && !full.snapshot!.hasTag('gameOver'); i++) {
        if (full.snapshot!.hasTag('humanTurn')) full.send({ type: 'PICK', index: 0 });
        await sleep(6);
    }
    const end = full.snapshot!.context;
    check('machine plays a game to the end', full.snapshot!.hasTag('gameOver') && end.loser !== null && end.hands[end.loser][0] === PETER && totalCards(end) === 25);
    full.send({ type: 'NEW_GAME' });
    check('new game after the end', full.snapshot!.context.loser === null && totalCards(full.snapshot!.context) === 25);
    full.destroy();

}

machine().then(() => { console.log(failures ? `${failures} FAILED` : 'all passed'); process.exit(failures ? 1 : 0); });
