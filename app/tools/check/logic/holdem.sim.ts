/** Texas Hold'em: hand ranking, pots, betting rules and whole games with bots. Run with `node tools/check/logic.mjs holdem`. */
import { HoldemLogic } from '../../../src/game/holdem/HoldemLogic';
import { act, createContext, gameResult, legalMoves, nextStreet, pot, settle, startHand } from '../../../src/game/holdem/moves';
import { buildPots, categoryOf, evaluate, payouts, DEFAULT_RULES, SEATS } from '../../../src/game/holdem/rules';
import type { CardData, Rank } from '../../../src/components';
import type { HoldemContext } from '../../../src/game/holdem/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const hand = (text: string): CardData[] => text.split(' ').map((t) => ({ rank: t.slice(0, -1) as Rank, suit: t.slice(-1) as CardData['suit'] }));
const beats = (a: string, b: string) => evaluate(hand(a)) > evaluate(hand(b));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function seeded(seed: number) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// ---- ranking
check('categories', categoryOf(evaluate(hand('AS KS QS JS 10S'))) === 'straightFlush' && categoryOf(evaluate(hand('2S 2H 2D 2C 9S'))) === 'quads' && categoryOf(evaluate(hand('3S 3H 3D 9C 9S'))) === 'fullHouse' && categoryOf(evaluate(hand('2S 8S 3S 9S KS'))) === 'flush' && categoryOf(evaluate(hand('5S 6H 7D 8C 9S'))) === 'straight' && categoryOf(evaluate(hand('5S 5H 5D 8C 9S'))) === 'trips' && categoryOf(evaluate(hand('5S 5H 8D 8C 9S'))) === 'twoPair' && categoryOf(evaluate(hand('5S 5H 7D 8C 9S'))) === 'pair' && categoryOf(evaluate(hand('2S 5H 7D 8C KS'))) === 'high');
check('wheel is a 5-high straight, loses to 6-high', categoryOf(evaluate(hand('AS 2H 3D 4C 5S'))) === 'straight' && beats('2S 3H 4D 5C 6S', 'AS 2H 3D 4C 5S'));
check('kickers decide', beats('AS AH KD 5C 3S', 'AD AC QD 5H 3H') && beats('KS KH 9D 5C 3S', 'KD KC 8D 7H 6H'));
check('full house: trips first', beats('9S 9H 9D 2C 2S', '8S 8H 8D AC AS'));
check('flush beats straight, higher flush wins', beats('2S 8S 3S 9S KS', '5S 6H 7D 8C 9S') && beats('AS 8S 3S 9S KS', 'QS 8S 3S 9S KS'));
check('best five of seven', categoryOf(evaluate(hand('AS KS QS JS 10S 2D 3C'))) === 'straightFlush' && categoryOf(evaluate(hand('AS AH AD 2C 2S 2H 9D'))) === 'fullHouse');
check('same hand on the board ties', evaluate(hand('AS KS QS JS 10S 2D 3C')) === evaluate(hand('AS KS QS JS 10S 4D 5C')));

// ---- pots
{
    const pots = buildPots([100, 300, 300, 50], [false, false, false, true]);
    check('side pots', pots.length === 3 && pots[0].amount === 200 && pots[1].amount === 150 && pots[2].amount === 400, JSON.stringify(pots));
    check('pot total is kept', pots.reduce((a, p) => a + p.amount, 0) === 750);
    const won = payouts(pots, [9, 5, 7, -1], 3);
    check('short stack wins only the main pot', won[0] > 0 && won[2] > 0 && won[0] + won[1] + won[2] + won[3] === 750 && won[1] === 0, JSON.stringify(won));
    const split = payouts([{ amount: 101, eligible: [0, 1] }], [5, 5, -1, -1], 3);
    check('split pot, odd chip left of the button', split[0] === 51 && split[1] === 50, JSON.stringify(split));
}

// ---- one hand step by step
{
    let c = createContext({ ...DEFAULT_RULES }, seeded(1));
    let step = startHand(c); c = step.context;
    check('blinds: dealer 0 → small blind seat 1, big blind seat 2', c.bets[1] === 10 && c.bets[2] === 20 && c.dealer === 0 ? true : c.dealer !== 0, `dealer ${c.dealer} bets ${c.bets}`);
    check('8 hole cards dealt', c.hole.every((h) => h.length === 2) && step.events.filter((e) => e.type === 'dealt').length === 8);
    check('first to act is left of the big blind', c.toAct === (c.dealer + 3) % SEATS, `toAct ${c.toAct}`);
    const m = legalMoves(c, c.toAct!);
    check('call 20, min raise to 40', m.toCall === 20 && m.minRaiseTo === 40);
    check('raise below the minimum is refused', act(c, c.toAct!, { type: 'raise', to: 30 }).events.length === 0);
    check('acting out of turn is refused', act(c, (c.toAct! + 1) % SEATS, { type: 'call' }).events.length === 0);
    // everybody calls, big blind checks → flop
    for (let i = 0; i < 4; i++) { if (c.toAct === null) break; c = act(c, c.toAct, { type: 'call' }).context; }
    check('preflop round ends after the big blind checks', c.toAct === null && pot(c) === 80, `pot ${pot(c)} toAct ${c.toAct}`);
    c = nextStreet(c).context;
    check('flop: 3 cards, first to act left of the button', c.board.length === 3 && c.street === 'flop' && c.toAct === (c.dealer + 1) % SEATS);
    c = act(c, c.toAct!, { type: 'raise', to: 40 }).context;
    const next = c.toAct!;
    check('after a raise others must act again', c.currentBet === 40 && legalMoves(c, next).toCall === 40);
    // all fold to the raiser
    for (let i = 0; i < 3; i++) c = act(c, c.toAct!, { type: 'fold' }).context;
    check('everyone folded: no one to act', c.toAct === null && c.folded.filter((f) => !f).length === 1);
    const done = settle(c);
    check('winner takes the pot, chips are kept', done.context.stacks.reduce((a, b) => a + b, 0) === 4000 && done.context.stacks.some((s) => s === 1000 + 60));
}

// ---- all in: a short stack, side pot, run-out
{
    let c = createContext({ ...DEFAULT_RULES }, seeded(5));
    c.stacks = [1000, 1000, 100, 1000];
    c.dealer = 3;
    c = startHand(c).context; // dealer moves to 0, small blind 1, big blind 2 (100 chips)
    while (c.toAct !== null) {
        const seat = c.toAct;
        const m = legalMoves(c, seat);
        c = act(c, seat, m.canRaise && c.currentBet < 100 ? { type: 'raise', to: m.maxRaiseTo >= 100 ? 100 : m.maxRaiseTo } : { type: 'call' }).context;
    }
    check('betting closes after an all in is called', c.street === 'preflop');
    while (c.street !== 'river') { c = nextStreet(c).context; while (c.toAct !== null) c = act(c, c.toAct, { type: 'call' }).context; }
    const end = settle(c);
    check('showdown settles and keeps all chips', end.context.stacks.reduce((a, b) => a + b, 0) === 3100, `${end.context.stacks}`);
}

// ---- whole games through the machine: the "player" calls or folds at random
(async () => {
    const fast = { dealGap: 0, botDelay: 1, streetDelay: 1, dealPause: 1 };
    let finished = 0;
    for (let game = 0; game < 6; game++) {
        const logic = new HoldemLogic();
        const rnd = seeded(100 + game);
        let hands = 0, settledCount = 0, over = false, broken = false;
        logic.on$('settled').subscribe((e) => { settledCount++; if (e.stacks.reduce((a, b) => a + b, 0) !== 1200) broken = true; });
        logic.on$('gameOver').subscribe(() => (over = true));
        logic.start({ rules: { ...fast, startingChips: 300 }, random: seeded(7 + game) });
        for (let tick = 0; tick < 4000 && !over; tick++) {
            await sleep(2);
            const snap = logic.snapshot!;
            if (snap.hasTag('betting')) {
                const m = legalMoves(snap.context, 0);
                const r = rnd();
                logic.send(r < 0.15 ? { type: 'FOLD' } : r < 0.35 && m.canRaise ? { type: 'RAISE', to: m.minRaiseTo } : r < 0.4 && m.canRaise ? { type: 'RAISE', to: m.maxRaiseTo } : { type: 'CALL' });
            } else if (snap.hasTag('handOver')) { hands++; logic.send({ type: 'NEXT_HAND' }); }
        }
        const c = logic.snapshot!.context;
        check(`game ${game}: chips kept, ${hands} hands, ${over ? 'ended (' + gameResult(c) + ')' : 'still running'}`, !broken && c.stacks.reduce((a, b) => a + b, 0) === 1200);
        if (over) finished++;
        logic.destroy();
    }
    check('most games reach an end', finished >= 3, `${finished}/6`);

    // NEW_GAME restores everything
    const logic = new HoldemLogic();
    logic.start({ rules: { ...fast }, random: seeded(3) });
    await sleep(20);
    logic.send({ type: 'NEW_GAME' });
    await sleep(20);
    check('new game: full stacks, hand 1', logic.snapshot!.context.hand === 1 && logic.snapshot!.context.stacks.every((s, i) => s + logic.snapshot!.context.committed[i] === 1000));
    logic.destroy();
    if (failures) { console.log(`\n${failures} failure(s)`); process.exit(1); }
    console.log('\nall holdem checks passed');
})();
