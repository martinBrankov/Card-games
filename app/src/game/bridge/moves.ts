import type { CardData } from '../../components';
import { chooseCall, chooseCard } from './bot';
import {
    PASS,
    SEATS,
    biddingOver,
    callError,
    callerAfter,
    contractOf,
    controllerOf,
    dealerOfBoard,
    dummyOf,
    legalCalls,
    legalCards,
    newBridgeDeck,
    nextSeat,
    openingLeader,
    passedOut,
    sameCard,
    scoreBoard,
    sideOf,
    vulnerabilityOfBoard,
    winningPlay,
    without,
    type Call,
    type Seat,
    type Side,
} from './rules';
import type { BridgeContext, BridgeEmitted, BridgeRules, DealStep } from './types';

/**
 * Every change to a Bridge deal as a pure function: context in → next context + announcements out.
 * The state machine decides WHEN they happen; these decide WHAT happens. Illegal input changes nothing.
 */
export interface Step {
    context: BridgeContext;
    events: BridgeEmitted[];
}

export interface BridgeInput {
    rules?: Partial<BridgeRules>;
    /** Makes a shuffled 52-card deck. Tests pass a stacked one. */
    shuffle?: () => CardData[];
}

export const DEFAULT_BRIDGE_RULES: BridgeRules = {
    dealDelay: 45,
    botDelay: 800,
    trickDelay: 1000,
};

const perSeat = <T>(value: () => T): Record<Seat, T> => ({ north: value(), east: value(), south: value(), west: value() });
const perSide = <T>(value: () => T): Record<Side, T> => ({ ns: value(), ew: value() });
const same = (context: BridgeContext): Step => ({ context, events: [] });

export function createContext(input: BridgeInput): BridgeContext {
    return {
        rules: { ...DEFAULT_BRIDGE_RULES, ...input.rules },
        shuffle: input.shuffle ?? (() => newBridgeDeck()),
        board: 1,
        dealer: dealerOfBoard(1),
        vulnerability: vulnerabilityOfBoard(1),
        dealQueue: [],
        hands: perSeat(() => []),
        calls: [],
        contract: null,
        turn: dealerOfBoard(1),
        trick: [],
        tricks: perSide(() => 0),
        played: [],
        dummyShown: false,
        lastTrickWinner: null,
        score: null,
        total: 0,
    };
}

// ---------------------------------------------------------------- reading the context

/** Seats whose cards the player chooses during the play: yours, plus the dummy's when you are the declarer. */
export function playerSeats(ctx: BridgeContext): Seat[] {
    const c = ctx.contract;
    if (!c) return [];
    return SEATS.filter((seat) => controllerOf(c, seat) === 'south');
}

/** Is it the player's turn to choose a card (for `ctx.turn`)? */
export function playersMove(ctx: BridgeContext): boolean {
    return !!ctx.contract && controllerOf(ctx.contract, ctx.turn) === 'south';
}

export function playableCards(ctx: BridgeContext, seat: Seat): CardData[] {
    if (ctx.turn !== seat || !ctx.contract || ctx.trick.length >= 4) return [];
    return legalCards(ctx.hands[seat], ctx.trick);
}

export function canPlay(ctx: BridgeContext, seat: Seat, card: CardData): boolean {
    return playableCards(ctx, seat).some((c) => sameCard(c, card));
}

export function playerMayCall(ctx: BridgeContext, call: Call): boolean {
    return callError(ctx.dealer, ctx.calls, 'south', call) === null;
}

/** The player may play `seat`'s card only if he controls that seat, it is that seat's turn and the card is legal. */
export function playerMayPlay(ctx: BridgeContext, seat: Seat, card: CardData): boolean {
    return playerSeats(ctx).includes(seat) && canPlay(ctx, seat, card);
}

export const handsEmpty = (ctx: BridgeContext): boolean => SEATS.every((seat) => ctx.hands[seat].length === 0);
export const trickComplete = (ctx: BridgeContext): boolean => ctx.trick.length === 4;
export const bidDone = (ctx: BridgeContext): boolean => biddingOver(ctx.calls);
export const allPassed = (ctx: BridgeContext): boolean => passedOut(ctx.calls);
export const callerIsPlayer = (ctx: BridgeContext): boolean => callerAfter(ctx.dealer, ctx.calls) === 'south';

// ---------------------------------------------------------------- the deal

/** Shuffle and decide the hands: 13 each, dealt one by one clockwise from the dealer's left. */
export function startHand(ctx: BridgeContext): Step {
    const deck = ctx.shuffle();
    const hands = perSeat<CardData[]>(() => []);
    const queue: DealStep[] = [];
    deck.forEach((card, i) => {
        const to = nextSeat(ctx.dealer, 1 + (i % 4));
        hands[to].push(card);
        queue.push({ to, card });
    });
    const next: BridgeContext = {
        ...ctx,
        dealQueue: queue,
        hands,
        calls: [],
        contract: null,
        turn: ctx.dealer,
        trick: [],
        tricks: perSide(() => 0),
        played: [],
        dummyShown: false,
        lastTrickWinner: null,
        score: null,
    };
    return { context: next, events: [{ type: 'shuffled', board: ctx.board, dealer: ctx.dealer, vulnerability: ctx.vulnerability }] };
}

/** Show the next card of the deal (one card per tick, like the other card games: one flight and one sound at a time). */
export function dealNext(ctx: BridgeContext): Step {
    const [next, ...rest] = ctx.dealQueue;
    if (!next) return { context: ctx, events: [] };
    return { context: { ...ctx, dealQueue: rest }, events: [{ type: 'cardDealt', to: next.to, card: next.card }] };
}

/** The next board: the dealer moves one seat clockwise and the zone follows the 16-board cycle. */
export function nextBoard(ctx: BridgeContext): Step {
    const board = ctx.board + 1;
    return { context: { ...ctx, board, dealer: dealerOfBoard(board), vulnerability: vulnerabilityOfBoard(board) }, events: [{ type: 'tableCleared' }] };
}

/** A new game: board 1 again, the total back to 0. */
export function resetGame(ctx: BridgeContext): BridgeContext {
    return { ...ctx, board: 1, dealer: dealerOfBoard(1), vulnerability: vulnerabilityOfBoard(1), total: 0 };
}

export function clearTable(ctx: BridgeContext): Step {
    return { context: ctx, events: [{ type: 'tableCleared' }] };
}

// ---------------------------------------------------------------- bidding

/** `seat` makes a call. Wrong seat, too low a bid, a double with nothing to double… change nothing. */
export function makeCall(ctx: BridgeContext, seat: Seat, call: Call): Step {
    if (callError(ctx.dealer, ctx.calls, seat, call)) return same(ctx);
    const calls = [...ctx.calls, { seat, call }];
    const turn = nextSeat(seat);
    return { context: { ...ctx, calls, turn }, events: [{ type: 'called', seat, call }] };
}

export function botCall(ctx: BridgeContext): Step {
    const seat = callerAfter(ctx.dealer, ctx.calls);
    const legal = legalCalls(ctx.dealer, ctx.calls, seat);
    const call = chooseCall({ seat, hand: ctx.hands[seat], calls: ctx.calls, legal });
    return makeCall(ctx, seat, legal.some((l) => JSON.stringify(l) === JSON.stringify(call)) ? call : PASS);
}

/** Four passes: the deal is over with 0 points. */
export function passOut(ctx: BridgeContext): Step {
    const score = scoreBoard(null, 0, ctx.vulnerability);
    return { context: { ...ctx, score }, events: [{ type: 'passedOut' }, { type: 'handEnded', score, total: ctx.total }] };
}

/** The bidding is over with a contract: its declarer's left-hand opponent leads. */
export function setContract(ctx: BridgeContext): Step {
    const contract = contractOf(ctx.calls)!;
    return { context: { ...ctx, contract, turn: openingLeader(contract) }, events: [{ type: 'contractSet', contract }] };
}

// ---------------------------------------------------------------- the play

/** `seat` plays `card`; the dummy's hand opens after the opening lead. Illegal plays change nothing. */
export function playCard(ctx: BridgeContext, seat: Seat, card: CardData): Step {
    if (!ctx.contract || !canPlay(ctx, seat, card)) return same(ctx);
    const events: BridgeEmitted[] = [{ type: 'cardPlayed', seat, card }];
    const hands = { ...ctx.hands, [seat]: without(ctx.hands[seat], card) };
    const first = !ctx.dummyShown;
    if (first) {
        const dummy = dummyOf(ctx.contract);
        events.push({ type: 'dummyShown', seat: dummy, cards: [...hands[dummy]] });
    }
    const next: BridgeContext = { ...ctx, hands, trick: [...ctx.trick, { seat, card }], played: [...ctx.played, card], turn: nextSeat(seat), dummyShown: true };
    return { context: next, events };
}

/** A bot (or the declarer's bot for the dummy) chooses the card for `ctx.turn`. */
export function botPlay(ctx: BridgeContext): Step {
    const contract = ctx.contract;
    if (!contract) return same(ctx);
    const seat = ctx.turn;
    const legal = playableCards(ctx, seat);
    if (!legal.length) return same(ctx);
    return playCard(ctx, seat, chooseCard({ seat, legal, trick: ctx.trick, contract }));
}

/** The four cards go to the winner, who leads next. */
export function takeTrick(ctx: BridgeContext): Step {
    if (!ctx.contract || ctx.trick.length !== 4) return same(ctx);
    const winner = winningPlay(ctx.trick, ctx.contract).seat;
    const side = sideOf(winner);
    const cards = ctx.trick.map((p) => p.card);
    const next = { ...ctx, trick: [], turn: winner, lastTrickWinner: winner, tricks: { ...ctx.tricks, [side]: ctx.tricks[side] + 1 } };
    return { context: next, events: [{ type: 'trickTaken', winner, side, cards }] };
}

/** All 13 tricks are played: score the board. */
export function finishHand(ctx: BridgeContext): Step {
    if (!ctx.contract) return same(ctx);
    const score = scoreBoard(ctx.contract, ctx.tricks[sideOf(ctx.contract.declarer)], ctx.vulnerability);
    const total = ctx.total + score.ns;
    return { context: { ...ctx, score, total }, events: [{ type: 'handEnded', score, total }] };
}
