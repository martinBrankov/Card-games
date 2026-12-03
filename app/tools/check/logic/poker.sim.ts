/** Poker logic: the nine categories, kickers, ties, pots, scripted hands (bet / fold / draw / drop-out) and whole games bot against bot. Run with `node tools/check/logic.mjs`. */
import { PokerLogic } from '../../../src/game/poker/PokerLogic';
import { botBet, botDiscard } from '../../../src/game/poker/bot';
import { legalBets } from '../../../src/game/poker/moves';
import { CATEGORIES, compareScores, evaluateHand, splitPot, type Seat } from '../../../src/game/poker/rules';
import type { PokerEmitted } from '../../../src/game/poker/types';
import type { CardData, Rank, Suit } from '../../../src/components';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "AS KH 10D" → cards */
const H = (text: string): CardData[] => text.split(' ').map((t) => ({ rank: t.slice(0, -1) as Rank, suit: t.slice(-1) as Suit }));
const cat = (text: string) => evaluateHand(H(text)).category;
const cmp = (a: string, b: string) => Math.sign(compareScores(evaluateHand(H(a)), evaluateHand(H(b))));

// ---- the nine categories
check('high card', cat('2S 5H 9D JC KS') === 'highCard');
check('pair', cat('2S 2H 9D JC KS') === 'pair');
check('two pair', cat('2S 2H 9D 9C KS') === 'twoPair');
check('three of a kind', cat('2S 2H 2D 9C KS') === 'threeOfAKind');
check('straight', cat('5S 6H 7D 8C 9S') === 'straight');
check('flush', cat('2S 5S 9S JS KS') === 'flush');
check('full house', cat('2S 2H 2D 9C 9S') === 'fullHouse');
check('four of a kind', cat('2S 2H 2D 2C 9S') === 'fourOfAKind');
check('straight flush', cat('5S 6S 7S 8S 9S') === 'straightFlush');
check('royal is a straight flush', cat('10H JH QH KH AH') === 'straightFlush');
check('order of categories', CATEGORIES.join() === 'highCard,pair,twoPair,threeOfAKind,straight,flush,fullHouse,fourOfAKind,straightFlush');

// ---- low ace, kickers, ties
check('A-2-3-4-5 is a straight', cat('AS 2H 3D 4C 5S') === 'straight');
check('A-2-3-4-5 is a straight flush when suited', cat('AS 2S 3S 4S 5S') === 'straightFlush');
check('wheel loses to 6-high straight', cmp('AS 2H 3D 4C 5S', '2S 3H 4D 5C 6S') === -1);
check('ace-high straight beats king-high', cmp('10S JH QD KC AS', '9S 10H JD QC KS') === 1);
check('no wrap-around (Q-K-A-2-3)', cat('QS KH AD 2C 3S') === 'highCard');
check('pair kicker decides', cmp('9S 9H AD 5C 3S', '9D 9C KD 5H 3H') === 1);
check('higher pair beats lower with better kickers', cmp('10S 10H 2D 3C 4S', '9S 9H AD KC QS') === 1);
check('two pair: second pair then kicker', cmp('KS KH 5D 5C 2S', 'KD KC 4D 4H AS') === 1 && cmp('KS KH 5D 5C 9S', 'KD KC 5H 5S 2D') === 1);
check('full house: trips rank first', cmp('3S 3H 3D 2C 2S', '2D 2H 2C AS AH') === 1);
check('flush compared card by card', cmp('AS 9S 7S 5S 3S', 'AH 9H 7H 5H 2H') === 1);
check('equal ranks in other suits tie', cmp('AS KH 9D 5C 3S', 'AD KC 9H 5S 3D') === 0);
check('stronger category beats better kickers', cmp('2S 2H 3D 4C 6S', 'AS KH QD JC 9S') === 1);

// ---- splitting a pot
check('even split', JSON.stringify(splitPot(30, ['georgi', 'elena'])) === '{"georgi":15,"elena":15}');
check('odd chips go one each in order', JSON.stringify(splitPot(20, ['georgi', 'elena', 'you'])) === '{"georgi":7,"elena":7,"you":6}');
check('odd pot, two winners', JSON.stringify(splitPot(15, ['georgi', 'elena'])) === '{"georgi":8,"elena":7}');

// ---- the bots
check('bot keeps a straight', botDiscard(H('5S 6H 7D 8C 9S')).length === 0);
check('bot keeps trips, swaps 2', botDiscard(H('5S 5H 5D 8C 9S')).join() === '3,4');
check('bot keeps two pair, swaps 1', botDiscard(H('5S 5H 8D 8C 9S')).join() === '4');
check('bot keeps a pair, swaps 3', botDiscard(H('5S 5H 2D 8C 9S')).join() === '2,3,4');
check('bot draws to a flush', botDiscard(H('5S 7S 2S 8S 9H')).join() === '4');
check('bot draws to an open straight', botDiscard(H('5S 6H 7D 8C KS')).join() === '4');
check('bot draws to the wheel', botDiscard(H('AS 2H 3D 4C KS')).join() === '4');
check('bot keeps two high cards otherwise', botDiscard(H('2S 9H 4D KC AS')).length === 3 && !botDiscard(H('2S 9H 4D KC AS')).includes(3) && !botDiscard(H('2S 9H 4D KC AS')).includes(4));
check('bot folds a weak hand to a bet (calm luck)', botBet(H('2S 9H 4D KC 7S'), [{ kind: 'call', amount: 10, to: 10 }, { kind: 'fold', amount: 0, to: 0 }], () => 0.99) === 'fold');

// ---- scripted hands
const FAST = { dealDelay: 0, botDelay: 0, resultDelay: 5 };
const CALM = () => 0.99; // bots never gamble: strong hands check / call, weak ones fold
const BOLD = () => 0.1; // bots bet and raise with strong hands

/** Deals in table order georgi, elena, you (the player deals the first hand); `extra` are drawn afterwards in order. */
function stack(hands: { georgi: string; elena: string; you: string }, extra = ''): () => CardData[] {
    const dealt: Record<Seat, CardData[]> = { georgi: H(hands.georgi), elena: H(hands.elena), you: H(hands.you) };
    const order: CardData[] = [];
    for (let i = 0; i < 5; i++) for (const seat of ['georgi', 'elena', 'you'] as const) order.push(dealt[seat][i]);
    if (extra) order.push(...H(extra));
    const used = new Set(order.map((c) => c.rank + c.suit));
    const rest: CardData[] = [];
    for (const suit of ['S', 'H', 'D', 'C'] as Suit[]) for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as Rank[]) if (!used.has(rank + suit)) rest.push({ rank, suit });
    return () => [...rest, ...[...order].reverse()];
}

const STRAIGHT_9 = '5S 6H 7D 8C 9S';
const STRAIGHT_8 = '4S 5H 6D 7C 8S';
const WEAK_A = '2C 5D 8H JS KC';
const WEAK_B = '3C 6D 9H QS AC';

async function scenario(name: string, opts: { shuffle: () => CardData[]; random?: () => number; rules?: object }, play: (l: PokerLogic, ev: PokerEmitted[]) => Promise<void>) {
    const logic = new PokerLogic();
    const events: PokerEmitted[] = [];
    for (const t of ['handStarted', 'stage', 'acted', 'drawn', 'handSettled', 'dropped', 'gameOver', 'newGame'] as const) logic.on$(t).subscribe((e) => events.push(e));
    const total = (l: PokerLogic) => { const c = l.snapshot!.context; return c.balances.you + c.balances.georgi + c.balances.elena + c.pot; };
    logic.start({ rules: { ...FAST, ...opts.rules }, shuffle: opts.shuffle, random: opts.random ?? CALM });
    await sleep(40);
    console.log(`— ${name}`);
    await play(logic, events);
    const expected = 3 * ((opts.rules as { startingChips?: number } | undefined)?.startingChips ?? 200);
    check(`${name}: chips stay at ${expected}`, total(logic) === expected, String(total(logic)));
    logic.destroy();
}
const settled = (ev: PokerEmitted[]) => (ev.find((e) => e.type === 'handSettled') as Extract<PokerEmitted, { type: 'handSettled' }> | undefined)?.result;

(async () => {
    await scenario('start of a hand', { shuffle: stack({ georgi: STRAIGHT_9, elena: STRAIGHT_8, you: '2H 4H 9H JH KH' }) }, async (l) => {
        const c = l.snapshot!.context;
        check('ante paid, pot 30', c.pot === 30 && c.balances.you === 190 && c.balances.georgi === 190);
        check('five cards each', (['you', 'georgi', 'elena'] as const).every((s) => c.hands[s].length === 5));
        check('15 unique cards + 37 in the deck', new Set([...c.hands.you, ...c.hands.georgi, ...c.hands.elena].map((x) => x.rank + x.suit)).size === 15 && c.deck.length === 37);
        check('player deals first, georgi acts first', c.dealer === 'you' && c.stage === 'bet1');
        check('player waits for the bots', l.snapshot!.matches('playerBets'), JSON.stringify(l.snapshot!.value));
        check('only pass / bet offered', legalBets(c, 'you').map((o) => o.kind).join() === 'check,bet');
        check('DRAW refused during betting', !l.can({ type: 'DRAW', discard: [] }));
    });

    await scenario('check, keep, check, flush wins', { shuffle: stack({ georgi: STRAIGHT_9, elena: STRAIGHT_8, you: '2H 4H 9H JH KH' }) }, async (l, ev) => {
        l.send({ type: 'BET', kind: 'check' }); await sleep(30);
        check('draw stage', l.snapshot!.context.stage === 'draw' && l.snapshot!.matches('playerDraws'), JSON.stringify(l.snapshot!.value));
        l.send({ type: 'BET', kind: 'check' }); check('betting refused during the draw', l.snapshot!.matches('playerDraws'));
        l.send({ type: 'DRAW', discard: [] }); await sleep(30);
        check('second betting round', l.snapshot!.context.stage === 'bet2' && l.snapshot!.matches('playerBets'));
        l.send({ type: 'BET', kind: 'check' }); await sleep(30);
        const r = settled(ev)!;
        check('showdown, player wins the pot', r && !r.byFold && r.winners.join() === 'you' && r.shares.you === 30, JSON.stringify(r?.shares));
        check('shown hands of all three', r.shown.length === 3 && r.shown.find((h) => h.seat === 'you')!.score.category === 'flush');
        check('balances 220 / 190 / 190, pot 0', l.snapshot!.context.balances.you === 220 && l.snapshot!.context.balances.georgi === 190 && l.snapshot!.context.pot === 0);
        check('hand over, next hand allowed', l.snapshot!.hasTag('handOver') && l.can({ type: 'NEXT_HAND' }));
        l.send({ type: 'NEXT_HAND' }); await sleep(30);
        check('dealer moved to georgi, 2nd hand', l.snapshot!.context.dealer === 'georgi' && l.snapshot!.context.handNumber === 2);
    });

    await scenario('swapping cards', { shuffle: stack({ georgi: STRAIGHT_9, elena: STRAIGHT_8, you: '2H 3C 9D JS KH' }, 'AS AD AC') }, async (l, ev) => {
        l.send({ type: 'BET', kind: 'check' }); await sleep(30);
        l.send({ type: 'DRAW', discard: [0, 1, 2, 3] }); check('4 cards refused', l.snapshot!.matches('playerDraws'));
        l.send({ type: 'DRAW', discard: [1, 1] }); check('same card twice refused', l.snapshot!.matches('playerDraws'));
        l.send({ type: 'DRAW', discard: [7] }); check('card out of range refused', l.snapshot!.matches('playerDraws'));
        l.send({ type: 'DRAW', discard: [0, 1, 2] });
        l.send({ type: 'DRAW', discard: [3, 4] }); // a second confirm
        await sleep(30);
        const c = l.snapshot!.context;
        const drawn = ev.filter((e) => e.type === 'drawn' && e.seat === 'you');
        check('only one swap', drawn.length === 1 && c.swapped.you === 3);
        check('still five cards, kept ones stay', c.hands.you.length === 5 && c.hands.you.slice(0, 2).map((x) => x.rank + x.suit).join() === '9D,JS' || c.hands.you.slice(0, 2).map((x) => x.rank + x.suit).join() === 'JS,KH');
        check('new cards come from the deck', c.hands.you.filter((x) => x.rank === 'A').length === 3, JSON.stringify(c.hands.you));
        const everything = [...c.hands.you, ...c.hands.georgi, ...c.hands.elena, ...c.deck, ...c.discards].map((x) => x.rank + x.suit);
        check('52 unique cards in play', new Set(everything).size === 52 && everything.length === 52);
        check('discards stay out of the deck', c.discards.length === 3 && c.discards.every((d) => !c.deck.some((x) => x.rank === d.rank && x.suit === d.suit)));
        check('swaps counted for the bots (kept)', c.swapped.georgi === 0 && c.swapped.elena === 0);
    });

    await scenario('bet, raise once, call', { shuffle: stack({ georgi: STRAIGHT_9, elena: STRAIGHT_8, you: '2H 4H 9H JH KH' }), random: BOLD }, async (l, ev) => {
        const c0 = l.snapshot!.context;
        check('georgi bet 10, elena raised to 20', ev.some((e) => e.type === 'acted' && e.seat === 'georgi' && e.kind === 'bet' && e.amount === 10) && ev.some((e) => e.type === 'acted' && e.seat === 'elena' && e.kind === 'raise' && e.amount === 20), JSON.stringify(ev.filter((e) => e.type === 'acted')));
        check('player must call 20 or fold', legalBets(c0, 'you').map((o) => `${o.kind}:${o.amount}`).join() === 'call:20,fold:0');
        l.send({ type: 'BET', kind: 'raise' }); check('second raise refused', l.snapshot!.matches('playerBets'));
        l.send({ type: 'BET', kind: 'check' }); check('pass refused while facing a bet', l.snapshot!.matches('playerBets'));
        l.send({ type: 'BET', kind: 'call' }); await sleep(30);
        const c = l.snapshot!.context;
        check('georgi answers the raise, round closes', c.stage === 'draw' && c.pot === 30 + 60 && c.balances.you === 170 && c.balances.georgi === 170, JSON.stringify([c.stage, c.pot, c.balances]));
    });

    await scenario('player folds', { shuffle: stack({ georgi: STRAIGHT_9, elena: STRAIGHT_8, you: WEAK_A }), random: BOLD }, async (l, ev) => {
        l.send({ type: 'BET', kind: 'fold' }); await sleep(60);
        check('folded player is out of the hand', !l.snapshot!.context.active.includes('you'));
        // the bots play on: keep the hands and check / call until the end
        for (let i = 0; i < 40 && !settled(ev); i++) await sleep(10);
        const r = settled(ev)!;
        check('folded player cannot win', r && !r.winners.includes('you') && !r.shown.some((h) => h.seat === 'you'));
        check('the fold cost only the ante', l.snapshot!.context.balances.you === 190);
    });

    await scenario('everyone else folds: win without showdown', { shuffle: stack({ georgi: WEAK_A, elena: WEAK_B, you: STRAIGHT_9 }) }, async (l, ev) => {
        l.send({ type: 'BET', kind: 'bet' }); await sleep(40);
        const r = settled(ev)!;
        check('won by fold, immediately', r && r.byFold && r.winners.join() === 'you' && r.shown.length === 0 && r.pot === 40, JSON.stringify(r));
        check('220 chips, bots 190', l.snapshot!.context.balances.you === 220 && l.snapshot!.context.balances.georgi === 190 && l.snapshot!.context.balances.elena === 190);
        check('no draw happened', !ev.some((e) => e.type === 'drawn'));
    });

    await scenario('tie with an odd pot', { shuffle: stack({ georgi: '5S 6H 7D 8C 9S', elena: '5H 6D 7C 8S 9H', you: WEAK_A }), rules: { ante: 5 } }, async (l, ev) => {
        l.send({ type: 'BET', kind: 'check' }); await sleep(30);
        l.send({ type: 'DRAW', discard: [0, 1, 2] }); await sleep(30);
        l.send({ type: 'BET', kind: 'check' }); await sleep(40);
        const r = settled(ev)!;
        check('equal straights split, player loses', r && r.winners.join() === 'georgi,elena' && !r.winners.includes('you'), JSON.stringify(r?.winners));
        check('first seat after the dealer gets the odd chip', r.shares.georgi === 8 && r.shares.elena === 7, JSON.stringify(r?.shares));
    });

    await scenario('small balance: no betting, drop-out, new game', { shuffle: stack({ georgi: STRAIGHT_9, elena: STRAIGHT_8, you: '2H 4H 9H JH KH' }), rules: { startingChips: 15 } }, async (l, ev) => {
        const c = l.snapshot!.context;
        check('cap below 10: betting skipped, player draws', c.stage === 'draw' && l.snapshot!.matches('playerDraws') && c.betting.cap === 0, JSON.stringify([c.stage, l.snapshot!.value]));
        l.send({ type: 'DRAW', discard: [] }); await sleep(60);
        const r = settled(ev)!;
        check('showdown with no bets', r && r.winners.join() === 'you' && r.pot === 30);
        check('seats under 10 chips drop out', ev.some((e) => e.type === 'dropped' && e.seats.join() === 'georgi,elena'));
        check('one seat left: game over', l.snapshot!.matches('gameOver') && l.snapshot!.context.gameWinner === 'you', JSON.stringify(l.snapshot!.value));
        check('no next hand', !l.can({ type: 'NEXT_HAND' }));
        l.send({ type: 'NEW_GAME' }); await sleep(40);
        const n = l.snapshot!.context;
        check('new game: 15 chips each less the ante, everyone back', n.inGame.length === 3 && n.balances.you === 5 && n.handNumber === 1 && n.gameWinner === null, JSON.stringify([n.balances, n.handNumber]));
    });

    // ---- whole games: the player plays like a bot; check the money after every step
    let games = 0;
    let hands = 0;
    for (let seed = 1; seed <= 25; seed++) {
        let state = seed;
        const random = () => ((state = (state * 16807) % 2147483647) / 2147483647);
        const logic = new PokerLogic();
        let bad = '';
        let over = false;
        logic.on$('handSettled').subscribe((e) => { hands++; if (logic.snapshot!.context.pot !== 0 && e) bad ||= 'pot not empty after a hand'; });
        logic.on$('gameOver').subscribe(() => { over = true; });
        logic.state$.subscribe((s) => {
            const c = s.context;
            const total = c.balances.you + c.balances.georgi + c.balances.elena + c.pot;
            if (total !== 600) bad ||= `total ${total}`;
            if (Object.values(c.balances).some((b) => b < 0)) bad ||= 'negative balance';
            const cards = [...c.hands.you, ...c.hands.georgi, ...c.hands.elena, ...c.deck, ...c.discards].map((x) => x.rank + x.suit);
            if (c.handNumber > 0 && new Set(cards).size !== 52) bad ||= 'duplicate card';
            if (c.handNumber > 0 && c.active.some((seat) => c.hands[seat].length !== 5)) bad ||= 'hand size';
            queueMicrotask(() => void 0);
            setTimeout(() => {
                const now = logic.snapshot;
                if (!now || now !== s) return;
                const you = now.context.hands.you;
                if (now.matches('playerBets')) logic.send({ type: 'BET', kind: botBet(you, legalBets(now.context, 'you'), random) });
                else if (now.matches('playerDraws')) logic.send({ type: 'DRAW', discard: botDiscard(you) });
                else if (now.matches('settling') && now.context.gameWinner === null) logic.send({ type: 'NEXT_HAND' });
            }, 0);
        });
        logic.start({ rules: { botDelay: 0, dealDelay: 0, resultDelay: 0 }, random });
        for (let i = 0; i < 4000 && !over && !bad; i++) await sleep(2);
        if (over) games++;
        check(`game ${seed} ${over ? 'finished' : 'did not finish'} cleanly`, over && !bad, bad);
        logic.destroy();
    }
    console.log(`${games} games, ${hands} hands`);

    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
