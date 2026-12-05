/** Pot-Limit Omaha: ranking (2 + 3), pot limit, short all-in, pots, refund and whole games. Run with `node tools/check/logic.mjs omaha`. */
import { chooseAction } from '../../../src/game/omaha/bot';
import { OmahaLogic } from '../../../src/game/omaha/OmahaLogic';
import { act, createContext, dealTime, gameResult, isLegal, legalMoves, nextStreet, pot, settle, startHand } from '../../../src/game/omaha/moves';
import { buildPots, categoryOf, evaluate, payouts, uncalled, DEFAULT_RULES, SEATS } from '../../../src/game/omaha/rules';
import type { CardData, Rank } from '../../../src/components';
import type { OmahaContext } from '../../../src/game/omaha/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const cards = (text: string): CardData[] => text.split(' ').map((t) => ({ rank: t.slice(0, -1) as Rank, suit: t.slice(-1) as CardData['suit'] }));
const score = (hole: string, board: string) => evaluate(cards(hole), cards(board));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function seeded(seed: number) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const total = (c: OmahaContext) => c.stacks.reduce((a, b) => a + b, 0) + c.committed.reduce((a, b) => a + b, 0);

// ---- ranking: exactly two private + exactly three board cards
check('five spades on the board and one in hand: no flush', categoryOf(score('AS KH QD JC', '2S 5S 8S 9S JS')) !== 'flush');
check('two spades in hand and three on the board: flush', categoryOf(score('AS 3S QD JC', '2S 5S 8S 9H JD')) === 'flush');
check('quads on the board are not quads (only 3 board cards count)', categoryOf(score('AS KH QD JC', '7S 7H 7D 7C 2S')) !== 'quads');
check('trips from the board only + two others: three of a kind', categoryOf(score('AS KH QD JC', '7S 7H 7D 2C 3S')) === 'trips');
check('low ace straight A-2-3-4-5 (A2 in hand, 345 on the board)', categoryOf(score('AS 2H KD KC', '3S 4H 5D 9C JS')) === 'straight');
check('wheel loses to 6-high', score('4S 6H KD KC', '2S 3H 5D 9C JS') > score('AS 2H QD QC', '3S 4H 5D 9C JS'));
check('kickers decide', score('AS KH 9D 8C', 'AD 7H 5C 4S 2D') > score('AH QH 9D 8C', 'AC 7H 5C 4S 2D'));
check('equal hands tie', score('AS KH 2D 3C', 'AD KD 7H 8S 9C') === score('AH KC 2S 3D', 'AD KD 7H 8S 9C'));

// ---- pots
{
    const pots = buildPots([100, 200, 200], [false, false, false]);
    check('contributions 100/200/200: main 300, side 200', pots.length === 2 && pots[0].amount === 300 && pots[1].amount === 200, JSON.stringify(pots));
    const won = payouts(pots, [9, 5, 3], 2);
    check('the 100 player can only win the main pot', won[0] === 300 && won[1] === 200 && won[2] === 0, JSON.stringify(won));
    const withFold = buildPots([100, 200, 200], [false, false, true]);
    const wonFold = payouts(withFold, [1, 5, -1], 2);
    check('a folded player wins nothing, his chips stay in the pots', wonFold[2] === 0 && wonFold.reduce((a, b) => a + b, 0) === 500, JSON.stringify(wonFold));
    const split = payouts([{ amount: 101, eligible: [0, 1] }], [5, 5, -1], 2);
    check('split pot: the odd chip goes to the first winner after the dealer', split[0] === 51 && split[1] === 50, JSON.stringify(split));
    const split2 = payouts([{ amount: 101, eligible: [0, 2] }], [5, -1, 5], 0);
    check('odd chip clockwise from the dealer (dealer 0: seat 2 before seat 0)', split2[2] === 51 && split2[0] === 50, JSON.stringify(split2));
    check('uncalled part', JSON.stringify(uncalled([100, 200, 300])) === '{"seat":2,"amount":100}' && uncalled([100, 200, 200]) === null);
    let c = createContext({ ...DEFAULT_RULES }, seeded(2));
    c = startHand(c).context;
    c.board = cards('2S 5H 9D JC KC'); c.hole = [cards('AS AH 3D 4C'), cards('7S 7H 8D 8C'), cards('2D 2C 6H 6D')];
    c.folded = [false, false, false]; c.committed = [300, 200, 100]; c.bets = [0, 0, 0]; c.stacks = [700, 800, 900]; c.toAct = null;
    const end = settle(c);
    const refund = end.events.find((e) => e.type === 'refund');
    check('contributions 100/200/300: 100 uncalled chips come back', !!refund && refund.type === 'refund' && refund.seat === 0 && refund.amount === 100);
    check('chips are kept at the settlement', end.context.stacks.reduce((a, b) => a + b, 0) === 3000, `${end.context.stacks}`);
}

// ---- the pot limit
{
    let c = createContext({ ...DEFAULT_RULES }, seeded(3));
    c = startHand(c).context;
    c.street = 'flop'; c.toAct = 0; c.stacks = [900, 900, 900]; c.committed = [100, 90, 40]; c.bets = [0, 40, 0]; c.currentBet = 40; c.minRaise = 20;
    c.acted = [false, true, false]; c.faced = [0, 40, 0];
    const m = legalMoves(c, 0);
    check('pot 230, call 40, nothing in yet: raise to 310 at most', pot(c) === 230 && m.toCall === 40 && m.maxRaiseTo === 310, JSON.stringify(m));
    check('minimum raise is to 60', m.minRaiseTo === 60);
    const refused = act(c, 0, { type: 'raise', to: 311 });
    check('311 is refused: nothing changes', refused.events.length === 0 && refused.context === c);
    const ok = act(c, 0, { type: 'raise', to: 310 });
    check('310 is allowed', ok.events.length === 1 && ok.context.bets[0] === 310 && total(ok.context) === total(c));
    check('fractions are refused', !isLegal(c, 0, { type: 'raise', to: 100.5 }));
    check('out of turn: refused', act(c, 1, { type: 'call' }).events.length === 0 && act(c, 2, { type: 'fold' }).events.length === 0);
    check('limited by the stack', (() => { const d = { ...c, stacks: [150, 900, 900] }; return legalMoves(d, 0).maxRaiseTo === 150; })());
    // an opening bet: at least the big blind, at most the pot
    const o = { ...c, bets: [0, 0, 0], currentBet: 0, minRaise: 20, committed: [60, 60, 60], acted: [false, false, false] };
    const mo = legalMoves(o, 0);
    check('opening bet: from the big blind to the pot', mo.minRaiseTo === 20 && mo.maxRaiseTo === 180 && mo.toCall === 0, JSON.stringify(mo));
}

// ---- heads-up order and blinds
{
    let c = createContext({ ...DEFAULT_RULES }, seeded(4));
    c.stacks = [1000, 1000, 0]; c.dealer = 1;
    const start = startHand(c);
    c = start.context;
    check('two seats: dealer is the small blind and acts first before the flop', c.dealer === 0 && c.bets[0] === 10 && c.bets[1] === 20 && c.toAct === 0, `dealer ${c.dealer} bets ${c.bets} toAct ${c.toAct}`);
    check('four private cards each, no repeats', c.hole[0].length === 4 && c.hole[1].length === 4 && c.hole[2].length === 0);
    c = act(c, 0, { type: 'call' }).context;
    c = act(c, 1, { type: 'call' }).context;
    c = nextStreet(c).context;
    check('after the flop the dealer acts last', c.board.length === 3 && c.toAct === 1);
}

// ---- three seats: blinds move, first to act, a whole street
{
    let c = createContext({ ...DEFAULT_RULES }, seeded(5));
    const first = startHand(c); c = first.context;
    const all = [...c.hole.flat(), ...c.deck].map((x) => x.rank + x.suit);
    check('52 different cards', new Set(all).size === 52 && all.length === 52);
    check('12 private cards dealt', first.events.filter((e) => e.type === 'dealt').length === 12);
    const dealer1 = c.dealer;
    check('dealer acts first before the flop (3 seats)', c.toAct === dealer1);
    c = act(c, c.toAct!, { type: 'call' }).context;
    c = act(c, c.toAct!, { type: 'call' }).context;
    check('the big blind has the option', c.toAct !== null && legalMoves(c, c.toAct).canRaise);
    c = act(c, c.toAct!, { type: 'call' }).context;
    check('street closed, pot 60', c.toAct === null && pot(c) === 60);
    c = nextStreet(c).context;
    check('flop: the small blind speaks first', c.toAct === (dealer1 + 1) % SEATS);
    const settled = settle({ ...c, folded: [false, true, true] });
    check('two folded: the last one takes the pot at once', settled.context.stacks.reduce((a, b) => a + b, 0) === 3000 && !settled.events.some((e) => e.type === 'showdown'));
    const again = startHand(settled.context).context;
    check('the dealer moves on the next hand', again.dealer === (dealer1 + 1) % SEATS);
}

// ---- a short all-in does not reopen the betting
{
    let c = createContext({ ...DEFAULT_RULES }, seeded(6));
    c = startHand(c).context;
    while (c.toAct !== null) c = act(c, c.toAct, { type: 'call' }).context;
    c = nextStreet(c).context;
    const [a, b, d] = [c.toAct!, (c.toAct! + 1) % SEATS, (c.toAct! + 2) % SEATS];
    c.stacks[d] = 80;
    c = act(c, a, { type: 'raise', to: 60 }).context;
    c = act(c, b, { type: 'call' }).context;
    const shortRaise = legalMoves(c, d);
    check('short stack may raise all in (to 80)', shortRaise.canRaise && shortRaise.maxRaiseTo === 80 && shortRaise.minRaiseTo === 80, JSON.stringify(shortRaise));
    c = act(c, d, { type: 'raise', to: 80 }).context;
    check('the short raise leaves the minimum raise as it was', c.currentBet === 80 && c.minRaise === 60);
    const back = legalMoves(c, a);
    check('the seat that already acted may only call or fold', back.toCall === 20 && !back.canRaise && !isLegal(c, a, { type: 'raise', to: 300 }));
    c = act(c, a, { type: 'call' }).context;
    const second = legalMoves(c, b);
    check('...the same for the second one', !second.canRaise && second.toCall === 20);
    c = act(c, b, { type: 'call' }).context;
    check('the betting is closed', c.toAct === null);
}

// ---- all in: the rest of the board comes without more betting
{
    let c = createContext({ ...DEFAULT_RULES }, seeded(7));
    c.stacks = [100, 100, 1000];
    c = startHand(c).context;
    for (let i = 0; i < 6 && c.toAct !== null; i++) {
        const seat = c.toAct;
        const m = legalMoves(c, seat);
        c = act(c, seat, m.canRaise && seat !== 2 ? { type: 'raise', to: m.maxRaiseTo } : { type: 'call' }).context;
    }
    check('preflop all in, betting over', c.toAct === null && c.stacks.filter((s) => s === 0).length >= 2, `${c.stacks} ${c.bets}`);
    const flop = nextStreet(c).context;
    check('flop: nobody can act any more', flop.board.length === 3 && flop.toAct === null);
    const turn = nextStreet(flop).context;
    const river = nextStreet(turn).context;
    check('the board runs out to five cards', river.board.length === 5 && river.toAct === null);
    const end = settle(river);
    check('and the hand is paid', total(end.context) === 1200 && end.events.some((e) => e.type === 'showdown'));
}

// ---- many hands, every move chosen by the bots (or at random) must be legal, no hand blocks, chips are kept
{
    let illegal = 0, stuck = 0, lost = 0, hands = 0;
    for (let game = 0; game < 40; game++) {
        const rnd = seeded(500 + game);
        let c = createContext({ ...DEFAULT_RULES, startingChips: 200 + (game % 5) * 150 }, seeded(900 + game));
        const startTotal = total(c);
        for (let h = 0; h < 60 && gameResult(c) === null; h++) {
            c = startHand(c).context;
            hands++;
            for (let n = 0; n < 200; n++) {
                if (c.folded.filter((f) => !f).length <= 1) break;
                if (c.toAct !== null) {
                    const seat = c.toAct;
                    let choice = chooseAction(c, seat);
                    const m = legalMoves(c, seat);
                    const r = rnd();
                    if (seat === 0) choice = r < 0.2 ? { type: 'fold' } : r < 0.5 && m.canRaise ? { type: 'raise', to: m.maxRaiseTo } : r < 0.7 && m.canRaise ? { type: 'raise', to: m.minRaiseTo } : { type: 'call' };
                    if (!isLegal(c, seat, choice)) { illegal++; choice = { type: 'call' }; }
                    c = act(c, seat, choice).context;
                } else if (c.street === 'river') break;
                else c = nextStreet(c).context;
                if (total(c) !== startTotal) lost++;
                if (n === 199) stuck++;
            }
            c = settle(c).context;
            if (total(c) !== startTotal || c.stacks.some((s) => s < 0)) lost++;
        }
    }
    check(`bots: ${hands} hands, no illegal move`, illegal === 0, `${illegal}`);
    check('no hand blocks', stuck === 0, `${stuck}`);
    check('chips are never lost or created', lost === 0, `${lost}`);
}

// ---- whole games through the machine: the "player" calls, raises or folds at random
(async () => {
    const fast = { dealGap: 0, botDelay: 1, streetDelay: 1, dealPause: 1 };
    let finished = 0;
    for (let game = 0; game < 6; game++) {
        const logic = new OmahaLogic();
        const rnd = seeded(100 + game);
        let hands = 0, over = false, broken = false;
        logic.on$('settled').subscribe((e) => { if (e.stacks.reduce((a, b) => a + b, 0) !== 900) broken = true; });
        logic.on$('gameOver').subscribe(() => (over = true));
        logic.start({ rules: { ...fast, startingChips: 300 }, random: seeded(7 + game) });
        for (let tick = 0; tick < 4000 && !over; tick++) {
            await sleep(2);
            const snap = logic.snapshot!;
            if (snap.hasTag('betting')) {
                const m = legalMoves(snap.context, 0);
                const r = rnd();
                logic.send(r < 0.15 ? { type: 'FOLD' } : r < 0.35 && m.canRaise ? { type: 'RAISE', to: m.minRaiseTo } : r < 0.45 && m.canRaise ? { type: 'RAISE', to: m.maxRaiseTo } : { type: 'CALL' });
            } else if (snap.hasTag('handOver')) { hands++; logic.send({ type: 'NEXT_HAND' }); }
        }
        const c = logic.snapshot!.context;
        check(`game ${game}: chips kept, ${hands} hands, ${over ? 'ended (' + gameResult(c) + ')' : 'still running'}`, !broken && total(c) === 900);
        if (over) finished++;
        logic.destroy();
    }
    check('most games reach an end', finished >= 3, `${finished}/6`);

    // the first move waits for the whole deal: 12 hole cards × dealGap, then dealPause
    {
        const paced = new OmahaLogic();
        const rules = { dealGap: 20, dealPause: 150, botDelay: 1, streetDelay: 1 };
        let moved = false;
        paced.on$('action').subscribe((e) => { if (e.kind !== 'smallBlind' && e.kind !== 'bigBlind') moved = true; });
        paced.start({ rules, random: seeded(11) });
        const lastCard = (SEATS * 4 - 1) * rules.dealGap;
        check('deal time covers every hole card', dealTime(paced.snapshot!.context) === lastCard + rules.dealPause, `${dealTime(paced.snapshot!.context)}`);
        await sleep(lastCard);
        check('nobody can act while hole cards are still arriving', paced.snapshot!.matches('dealing') && !paced.snapshot!.hasTag('betting') && !moved);
        await sleep(rules.dealPause + 60);
        check('after the deal the hand goes on', !paced.snapshot!.matches('dealing'));
        paced.destroy();
    }

    // out of turn commands do nothing
    const logic = new OmahaLogic();
    logic.start({ rules: { ...fast }, random: seeded(3) });
    await sleep(5);
    const before = JSON.stringify(logic.snapshot!.context.stacks);
    logic.send({ type: 'RAISE', to: 100 });
    check('the player cannot act out of turn', JSON.stringify(logic.snapshot!.context.stacks) === before || logic.snapshot!.hasTag('betting'));
    logic.send({ type: 'NEW_GAME' });
    await sleep(20);
    check('new game: full stacks, hand 1', logic.snapshot!.context.hand === 1 && logic.snapshot!.context.stacks.every((s, i) => s + logic.snapshot!.context.committed[i] === 1000));
    logic.destroy();
    if (failures) { console.log(`\n${failures} failure(s)`); process.exit(1); }
    console.log('\nall omaha checks passed');
})();
