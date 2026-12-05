/** Bridge logic: bidding, play, duplicate score, dealer / zone cycle, then many full deals of bots. Run with `node tools/check/logic.mjs bridge`. */
import { BridgeLogic } from '../../../src/game/bridge/BridgeLogic';
import { chooseCall, chooseCard } from '../../../src/game/bridge/bot';
import { createContext, makeCall, playCard, playableCards, playerSeats, playersMove, setContract, startHand, takeTrick, handsEmpty, finishHand, type Step } from '../../../src/game/bridge/moves';
import {
    SEATS,
    bidCall,
    callError,
    contractOf,
    controllerOf,
    dealerOfBoard,
    dummyOf,
    isLegalCall,
    legalCalls,
    legalCards,
    newBridgeDeck,
    openingLeader,
    scoreBoard,
    vulnerabilityOfBoard,
    winningPlay,
    PASS,
    type Call,
    type CallRecord,
    type Contract,
    type Seat,
    type Strain,
    type Vulnerability,
} from '../../../src/game/bridge/rules';
import type { BridgeContext, BridgeEmitted } from '../../../src/game/bridge/types';
import type { CardData, Rank, Suit } from '../../../src/components';

const c = (code: string): CardData => ({ rank: code.slice(0, -1) as Rank, suit: code.slice(-1) as Suit });
const cs = (codes: string) => codes.split(' ').map(c);
const code = (k: CardData) => k.rank + k.suit;
let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const contract = (level: number, strain: Strain, declarer: Seat, doubled: 0 | 1 | 2 = 0): Contract => ({ level, strain, declarer, doubled });
const bid = (level: number, strain: Strain): Call => bidCall(level, strain);
const D: Call = { type: 'double' };
const R: Call = { type: 'redouble' };
/** Calls from the dealer on: [call, call, …]. */
const history = (dealer: Seat, calls: Call[]): CallRecord[] => calls.map((call, i) => ({ seat: SEATS[(SEATS.indexOf(dealer) + i) % 4], call }));

// ---- deal cycle: dealer and zone of the 16 boards
{
    const dealers = Array.from({ length: 5 }, (_, i) => dealerOfBoard(i + 1)).join();
    check('dealer: N E S W N', dealers === 'north,east,south,west,north', dealers);
    const vul = Array.from({ length: 16 }, (_, i) => vulnerabilityOfBoard(i + 1)).join();
    check('zones: 16-board cycle', vul === 'none,ns,ew,both,ns,ew,both,none,ew,both,none,ns,both,none,ns,ew', vul);
    check('zones: board 17 = board 1', vulnerabilityOfBoard(17) === 'none' && dealerOfBoard(17) === 'north');
}

// ---- bidding validation
{
    const dealer: Seat = 'north';
    check('bid: ascending suits at one level (1♣ → 1♦)', isLegalCall(dealer, history(dealer, [bid(1, 'C')]), 'east', bid(1, 'D')));
    check('bid: same bid refused', !isLegalCall(dealer, history(dealer, [bid(1, 'H')]), 'east', bid(1, 'H')));
    check('bid: lower refused (2♣ after 1♠ is fine, 1♠ after 2♣ is not)', isLegalCall(dealer, history(dealer, [bid(1, 'S')]), 'east', bid(2, 'C')) && !isLegalCall(dealer, history(dealer, [bid(2, 'C')]), 'east', bid(1, 'S')));
    check('bid: NT is above ♠ at the same level', isLegalCall(dealer, history(dealer, [bid(2, 'S')]), 'east', bid(2, 'NT')) && !isLegalCall(dealer, history(dealer, [bid(2, 'NT')]), 'east', bid(2, 'S')));
    check('call: wrong seat refused', callError(dealer, history(dealer, [bid(1, 'C')]), 'south', PASS) === 'not your turn');
    check('double: only on the opponents\' bid', isLegalCall(dealer, history(dealer, [bid(1, 'C')]), 'east', D) && !isLegalCall(dealer, history(dealer, [bid(1, 'C'), PASS]), 'south', D));
    check('double: nothing to double at the start', !isLegalCall(dealer, [], 'north', D));
    check('double: passes between keep it', isLegalCall(dealer, history(dealer, [bid(1, 'C'), PASS, PASS]), 'west', D));
    check('double: not twice', !isLegalCall(dealer, history(dealer, [bid(1, 'C'), D]), 'south', D));
    check('redouble: by the contract side after a double', isLegalCall(dealer, history(dealer, [bid(1, 'C'), D]), 'south', R) && !isLegalCall(dealer, history(dealer, [bid(1, 'C'), D]), 'west', R));
    check('redouble: nothing to redouble without a double', !isLegalCall(dealer, history(dealer, [bid(1, 'C')]), 'east', R));
    check('redouble: passes between keep it', isLegalCall(dealer, history(dealer, [bid(1, 'C'), D, PASS]), 'north', R) === false && isLegalCall(dealer, history(dealer, [bid(1, 'C'), D, PASS, PASS]), 'north', R));
    check('a higher bid cancels the double (no redouble of it)', !isLegalCall(dealer, history(dealer, [bid(1, 'C'), D, bid(1, 'H')]), 'west', R));
    check('after a higher bid the new opponents may double it', isLegalCall(dealer, history(dealer, [bid(1, 'C'), D, bid(1, 'H')]), 'west', D));
    check('contract after double + higher bid has no double', contractOf(history(dealer, [bid(1, 'C'), D, bid(1, 'H'), PASS, PASS, PASS]))!.doubled === 0);
    check('contract: redouble gives ×4', contractOf(history(dealer, [bid(1, 'C'), D, R, PASS, PASS, PASS]))!.doubled === 2);
    check('level 8 does not exist', !isLegalCall(dealer, [], 'north', bid(8, 'C')));
    check('legalCalls at the start: pass + 35 bids', legalCalls(dealer, [], 'north').length === 36);
    const over = history(dealer, [bid(1, 'C'), PASS, PASS, PASS]);
    check('bidding over after 3 passes; nothing legal then', legalCalls(dealer, over, 'north').length === 0);
    check('two passes do not end it', legalCalls(dealer, history(dealer, [bid(1, 'C'), PASS, PASS]), 'west').length > 0);
    check('four initial passes end the bidding', contractOf(history(dealer, [PASS, PASS, PASS, PASS])) === null && legalCalls(dealer, history(dealer, [PASS, PASS, PASS, PASS]), 'north').length === 0);
    check('3 initial passes do not end it', legalCalls(dealer, history(dealer, [PASS, PASS, PASS]), 'west').length > 0);
}

// ---- declarer = first of the winning side to name the strain
{
    const k = contractOf(history('north', [bid(1, 'C'), PASS, bid(1, 'H'), PASS, bid(2, 'H'), PASS, PASS, PASS]))!;
    check('declarer: south named ♥ first, north raised', k.declarer === 'south' && k.level === 2 && k.strain === 'H', JSON.stringify(k));
    const k2 = contractOf(history('north', [PASS, bid(1, 'S'), PASS, PASS, PASS]))!;
    check('declarer: east; leader south; dummy west', k2.declarer === 'east' && openingLeader(k2) === 'south' && dummyOf(k2) === 'west');
    const k3 = contractOf(history('west', [bid(1, 'H'), bid(1, 'S'), bid(2, 'H'), PASS, PASS, PASS]))!;
    check('declarer: opponents named other suits first', k3.declarer === 'west', JSON.stringify(k3));
    check('control: declarer plays the dummy', controllerOf(contract(1, 'H', 'south'), 'north') === 'south' && controllerOf(contract(1, 'H', 'north'), 'south') === 'north' && controllerOf(contract(1, 'H', 'east'), 'south') === 'south');
}

// ---- legal cards and the winner of a trick
{
    const trick = (...plays: [Seat, string][]) => plays.map(([seat, k]) => ({ seat, card: c(k) }));
    check('follow suit is compulsory', legalCards(cs('2S 9S AH'), trick(['east', '5S'])).map(code).join() === '2S,9S');
    check('void: any card', legalCards(cs('2D 9C AH'), trick(['east', '5S'])).length === 3);
    check('leading: any card', legalCards(cs('2D 9C AH'), []).length === 3);
    const hearts = contract(1, 'H', 'south');
    const nt = contract(1, 'NT', 'south');
    check('NT: highest of the led suit wins, ace high', winningPlay(trick(['east', '5S'], ['south', 'AS'], ['west', 'KS'], ['north', 'AH']), nt).seat === 'south');
    check('NT: an off-suit ace does not win', winningPlay(trick(['east', '5S'], ['south', '6S'], ['west', 'AD'], ['north', 'AH']), nt).seat === 'south');
    check('trump beats the led suit', winningPlay(trick(['east', 'AS'], ['south', '2H'], ['west', 'KS'], ['north', 'QS']), hearts).seat === 'south');
    check('higher trump beats lower trump', winningPlay(trick(['east', 'AS'], ['south', '2H'], ['west', '9H'], ['north', 'QS']), hearts).seat === 'west');
    check('discard of another suit never wins', winningPlay(trick(['east', '2S'], ['south', 'AC'], ['west', 'AD'], ['north', '3S']), hearts).seat === 'north');
    check('10 < J < Q < K < A', winningPlay(trick(['east', '10S'], ['south', 'JS'], ['west', 'QS'], ['north', 'KS']), nt).seat === 'north');
}

// ---- the score (from North–South's point of view)
{
    const ns = (k: Contract, tricks: number, vul: Vulnerability) => scoreBoard(k, tricks, vul).ns;
    check('4♥ made exactly, no zone: +420', ns(contract(4, 'H', 'south'), 10, 'none') === 420);
    check('4♥ made exactly, in zone: +620', ns(contract(4, 'H', 'north'), 10, 'ns') === 620);
    check('3NT + 1, no zone: +430', ns(contract(3, 'NT', 'south'), 10, 'none') === 430);
    check('2♠ doubled, down 2, no zone: −300', ns(contract(2, 'S', 'south', 1), 6, 'none') === -300);
    check('2♠ doubled, down 2, in zone: −500', ns(contract(2, 'S', 'south', 1), 6, 'ns') === -500);
    check('1NT redoubled exactly, no zone: +560', ns(contract(1, 'NT', 'south', 2), 7, 'none') === 560);
    check('6NT exactly, no zone: +990', ns(contract(6, 'NT', 'south'), 12, 'none') === 990);
    check('7NT exactly, in zone: +2220', ns(contract(7, 'NT', 'north'), 13, 'ns') === 2220);
    // the same boards, the contract on the other side: the sign turns
    check('same boards with East–West declaring: signs turn', ns(contract(4, 'H', 'east'), 10, 'none') === -420 && ns(contract(4, 'H', 'west'), 10, 'ew') === -620 && ns(contract(3, 'NT', 'east'), 10, 'none') === -430 && ns(contract(2, 'S', 'east', 1), 6, 'none') === 300 && ns(contract(2, 'S', 'east', 1), 6, 'ew') === 500 && ns(contract(1, 'NT', 'west', 2), 7, 'none') === -560 && ns(contract(6, 'NT', 'east'), 12, 'none') === -990 && ns(contract(7, 'NT', 'west'), 13, 'ew') === -2220);
    check('part score: 2♥ made = 60 + 50', ns(contract(2, 'H', 'south'), 8, 'none') === 110);
    check('1♣ +3: 20 + 50 + 60', ns(contract(1, 'C', 'south'), 10, 'none') === 130);
    check('doubled part score gets the insult: 1♠ X made = 60 + 50 (insult) + 50 (part)', ns(contract(1, 'S', 'south', 1), 7, 'none') === 160);
    check('doubled game: 3♠ X made = 180 + 50 + 300', ns(contract(3, 'S', 'south', 1), 9, 'none') === 530);
    check('doubled overtricks: 100 / 200 in zone', ns(contract(3, 'S', 'south', 1), 10, 'none') === 630 && ns(contract(3, 'S', 'south', 1), 10, 'ns') === 180 + 50 + 500 + 200);
    check('undoubled down: 50 each / 100 in zone', ns(contract(4, 'H', 'south'), 8, 'none') === -100 && ns(contract(4, 'H', 'south'), 8, 'ns') === -200);
    check('doubled down 1..4 no zone: 100 300 500 800', [9, 8, 7, 6].map((t) => ns(contract(4, 'H', 'south', 1), t, 'none')).join() === '-100,-300,-500,-800', '');
    check('doubled down 1..3 in zone: 200 500 800', [9, 8, 7].map((t) => ns(contract(4, 'H', 'south', 1), t, 'ns')).join() === '-200,-500,-800');
    check('redoubled down is twice the double', ns(contract(4, 'H', 'south', 2), 8, 'none') === -600 && ns(contract(4, 'H', 'south', 2), 8, 'ns') === -1000);
    check('passed out: 0', scoreBoard(null, 0, 'both').ns === 0);
    const s = scoreBoard(contract(6, 'S', 'south'), 12, 'none');
    check('breakdown: contract 180, game 300, small slam 500', s.lines.map((l) => `${l.kind}:${l.points}`).join() === 'contract:180,game:300,smallSlam:500' && s.ns === 980 && s.made && s.target === 12);
}

// ---- stacked deals
/** A deck that deals `hands` to the seats when `dealer` deals (the first card goes to the dealer's left). */
function stack(dealer: Seat, hands: Record<Seat, string>): () => CardData[] {
    return () => {
        const seats = Array.from({ length: 4 }, (_, i) => SEATS[(SEATS.indexOf(dealer) + 1 + i) % 4]);
        const piles = Object.fromEntries(SEATS.map((s) => [s, cs(hands[s])])) as Record<Seat, CardData[]>;
        const deck: CardData[] = [];
        for (let round = 0; round < 13; round++) for (const s of seats) deck.push(piles[s][round]);
        return deck;
    };
}
/** 13 cards for each seat out of an ordered list of all 52. */
const split = (all: string[]): Record<Seat, string> => ({ north: all.slice(0, 13).join(' '), east: all.slice(13, 26).join(' '), south: all.slice(26, 39).join(' '), west: all.slice(39).join(' ') });
const ALL = ['S', 'H', 'D', 'C'].flatMap((s) => ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'].map((r) => r + s));
const run = (step: Step, ctx: BridgeContext, events: BridgeEmitted[]) => { events.push(...step.events); return step.context; };

{
    // each hand has exactly 10 high-card points: nobody opens, 4 passes
    const tens = {
        north: 'AS KH QD JC 9S 8S 7H 6H 5D 4D 3C 2C 9D',
        east: 'AH KD QC JS 9H 8H 7D 6D 5C 4C 3S 2S 9C',
        south: 'AD KC QS JH 8D 7C 6S 5S 4H 3H 2D 10C 10D',
        west: 'AC KS QH JD 10S 10H 7S 6C 5H 4S 3D 2H 8C',
    };
    const all = Object.values(tens).join(' ').split(' ');
    check('stacked deal is 52 different cards', new Set(all).size === 52, String(new Set(all).size));
    (async () => {
        const logic = new BridgeLogic();
        const events: BridgeEmitted[] = [];
        for (const t of ['called', 'passedOut', 'handEnded', 'trickTaken', 'contractSet'] as const) logic.on$(t).subscribe((e) => events.push(e));
        logic.start({ rules: { dealDelay: 0, botDelay: 0, trickDelay: 0 }, shuffle: stack('north', tens) });
        for (let i = 0; i < 100 && !logic.snapshot!.matches({ hand: { bidding: 'playerCall' } }); i++) await sleep(5);
        // the dealer (north) and east are bots: two passes, then it is the player's turn
        check('pass ×4: north and east passed, south to call', logic.snapshot!.context.calls.length === 2 && logic.snapshot!.context.calls.every((r) => r.call.type === 'pass'));
        logic.send({ type: 'BID', call: { type: 'double' } });
        check('illegal double refused', logic.snapshot!.context.calls.length === 2);
        logic.send({ type: 'BID', call: PASS });
        for (let i = 0; i < 100 && !logic.snapshot!.hasTag('handOver'); i++) await sleep(5);
        const ended = events.find((e) => e.type === 'handEnded') as Extract<BridgeEmitted, { type: 'handEnded' }> | undefined;
        check('pass ×4: score 0, no tricks, no contract', !!ended && ended.score.ns === 0 && ended.score.contract === null && !events.some((e) => e.type === 'trickTaken' || e.type === 'contractSet'));
        const before = logic.snapshot!.context;
        logic.send({ type: 'NEXT_HAND' });
        await sleep(30);
        const after = logic.snapshot!.context;
        check('next deal: dealer moves east, zone ns, 52 distinct cards', before.board === 1 && after.board === 2 && after.dealer === 'east' && after.vulnerability === 'ns' && SEATS.every((s) => after.hands[s].length === 13) && new Set(SEATS.flatMap((s) => after.hands[s]).map(code)).size === 52);
        logic.destroy();
    })();
}

// ---- a scripted bidding and play with the pure moves: who leads, when the dummy opens, who chooses the cards
(() => {
    const ctx0 = createContext({ shuffle: stack('north', split(ALL)) });
    const events: BridgeEmitted[] = [];
    let ctx = run(startHand(ctx0), ctx0, events);
    const calls: [Seat, Call][] = [['north', bid(1, 'C')], ['east', PASS], ['south', bid(1, 'H')], ['west', PASS], ['north', bid(2, 'H')], ['east', PASS], ['south', PASS], ['west', PASS]];
    for (const [seat, call] of calls) ctx = run(makeCall(ctx, seat, call), ctx, events);
    check('scripted bidding ends; the sequence of calls was legal', ctx.calls.length === 8 && !!contractOf(ctx.calls));
    const wrong = makeCall(ctx, 'north', PASS);
    check('no calls after the bidding is over', wrong.context.calls.length === 8 && wrong.events.length === 0);
    ctx = run(setContract(ctx), ctx, events);
    check('south declares 2♥; west leads; you also choose north\'s cards', ctx.contract!.declarer === 'south' && ctx.turn === 'west' && playerSeats(ctx).join() === 'north,south' && !playersMove(ctx));
    check('dummy hidden before the opening lead', !ctx.dummyShown);
    const westCard = playableCards(ctx, 'west')[0];
    const bad = playCard(ctx, 'east', ctx.hands.east[0]);
    check('a card from another seat is refused', bad.events.length === 0 && bad.context.played.length === 0);
    ctx = run(playCard(ctx, 'west', westCard), ctx, events);
    const shown = events.find((e) => e.type === 'dummyShown') as Extract<BridgeEmitted, { type: 'dummyShown' }> | undefined;
    check('dummy (north) opens after the opening lead, 13 cards', !!shown && shown.seat === 'north' && shown.cards.length === 13 && ctx.dummyShown);
    check('next is north (the dummy), chosen by you', ctx.turn === 'north' && playersMove(ctx));
    const offSuit = ctx.hands.north.find((k) => k.suit !== westCard.suit && ctx.hands.north.some((x) => x.suit === westCard.suit));
    if (offSuit) check('must follow the led suit', playCard(ctx, 'north', offSuit).events.length === 0);
    // the other declarers
    const mk = (calls: [Seat, Call][], dealer: Seat = 'north') => {
        let x = run(startHand(createContext({ shuffle: stack(dealer, split(ALL)) })), ctx0, []);
        x = { ...x, dealer, turn: dealer };
        for (const [seat, call] of calls) x = run(makeCall(x, seat, call), x, []);
        return run(setContract(x), x, []);
    };
    const north = mk([['north', bid(1, 'H')], ['east', PASS], ['south', PASS], ['west', PASS]]);
    check('north declares: east leads, the bot chooses south\'s cards, you choose none', north.contract!.declarer === 'north' && north.turn === 'east' && playerSeats(north).length === 0 && dummyOf(north.contract!) === 'south');
    const east = mk([['north', PASS], ['east', bid(1, 'S')], ['south', PASS], ['west', PASS], ['north', PASS]]);
    check('east declares: you lead and play your own hand only', east.contract!.declarer === 'east' && east.turn === 'south' && playerSeats(east).join() === 'south' && playersMove(east));
    const west = mk([['north', PASS], ['east', PASS], ['south', PASS], ['west', bid(1, 'NT')], ['north', PASS], ['east', PASS], ['south', PASS]]);
    check('west declares: north leads (a bot), east is the dummy', west.contract!.declarer === 'west' && west.turn === 'north' && dummyOf(west.contract!) === 'east' && playerSeats(west).join() === 'south');
})();

// ---- late bot moves are dropped when the game is left or restarted
(async () => {
    const logic = new BridgeLogic();
    const events: BridgeEmitted[] = [];
    logic.on$('called').subscribe((e) => events.push(e));
    logic.start({ rules: { dealDelay: 0, botDelay: 40, trickDelay: 0 }, shuffle: () => newBridgeDeck() });
    await sleep(25); // dealing is done, the dealer (a bot) is thinking
    logic.send({ type: 'NEW_GAME' });
    await sleep(15);
    check('new game restarts at board 1 with an empty bidding', logic.snapshot!.context.board === 1 && logic.snapshot!.context.calls.length === 0);
    logic.destroy();
    const n = events.length;
    await sleep(120);
    check('no bot call after leaving the game', events.length === n);
})();

// ---- whole deals, the player's seat played by the bot strategy: bidding, play, score, many boards in a row
async function playGame(seed: number, boards: number) {
    let rnd = seed;
    const random = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    const logic = new BridgeLogic();
    const events: BridgeEmitted[] = [];
    for (const t of ['handEnded', 'passedOut', 'trickTaken', 'cardPlayed', 'contractSet', 'dummyShown', 'cardDealt'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { dealDelay: 0, botDelay: 0, trickDelay: 0 }, shuffle: () => newBridgeDeck(random) });
    let guard = 0;
    let done = 0;
    let badControl = 0;
    let contracts = 0;
    let passedOuts = 0;
    let doubled = 0;
    const seenHands: string[] = [];
    while (guard++ < 40000 && done < boards) {
        await sleep(0);
        const s = logic.snapshot!;
        const ctx = s.context;
        if (s.hasTag('handOver')) {
            const ended = events.filter((e) => e.type === 'handEnded') as Extract<BridgeEmitted, { type: 'handEnded' }>[];
            const last = ended[ended.length - 1];
            if (ctx.contract) {
                contracts++;
                if (ctx.contract.doubled) doubled++;
                const tricks = events.filter((e) => e.type === 'trickTaken');
                const sums = ctx.tricks.ns + ctx.tricks.ew;
                if (sums !== 13 || tricks.length !== 13) check(`seed ${seed} board ${ctx.board}: 13 tricks`, false, `${sums}/${tricks.length}`);
                const played = events.filter((e) => e.type === 'cardPlayed').map((e) => code((e as Extract<BridgeEmitted, { type: 'cardPlayed' }>).card));
                if (played.length !== 52 || new Set(played).size !== 52) check(`seed ${seed} board ${ctx.board}: every card played once`, false, `${played.length}/${new Set(played).size}`);
                if (!last || last.score.contract !== ctx.contract) check(`seed ${seed}: scored`, false);
            } else passedOuts++;
            done++;
            events.length = 0;
            logic.send({ type: 'NEXT_HAND' });
            continue;
        }
        if (s.hasTag('dealing') || s.hasTag('bidding') || s.hasTag('playing')) {
            if (s.matches({ hand: { bidding: 'playerCall' } })) {
                const legal = legalCalls(ctx.dealer, ctx.calls, 'south');
                logic.send({ type: 'BID', call: chooseCall({ seat: 'south', hand: ctx.hands.south, calls: ctx.calls, legal }) });
            } else if (s.matches({ hand: { playing: 'playerMove' } })) {
                if (controllerOf(ctx.contract!, ctx.turn) !== 'south') badControl++;
                const legal = playableCards(ctx, ctx.turn);
                logic.send({ type: 'PLAY', seat: ctx.turn, card: chooseCard({ seat: ctx.turn, legal, trick: ctx.trick, contract: ctx.contract! }) });
            }
        }
        if (ctx.hands.south.length === 13 && ctx.calls.length === 0) {
            const all = SEATS.flatMap((x) => ctx.hands[x]).map(code);
            seenHands.push(`${new Set(all).size}`);
        }
    }
    check(`seed ${seed}: ${boards} boards played, no stuck move`, done === boards, `done=${done} guard=${guard} contracts=${contracts} passedOut=${passedOuts} doubled=${doubled}`);
    check(`seed ${seed}: you only chose cards of seats you control`, badControl === 0);
    check(`seed ${seed}: every deal had 52 different cards`, seenHands.every((n) => n === '52'));
    logic.destroy();
}

(async () => {
    await sleep(600);
    for (const seed of [7, 123, 4567, 98765]) await playGame(seed, 17);
    // handsEmpty / finishHand are the pure ends of the play
    const x = createContext({});
    check('handsEmpty on an empty table', handsEmpty(x));
    check('no trick is taken from an incomplete trick', takeTrick(x).events.length === 0 && finishHand(x).events.length === 0);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
