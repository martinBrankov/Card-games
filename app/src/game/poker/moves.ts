import type { CardData } from '../../components';
import { shuffle as shuffleCards } from '../../components';
import { noneEmpty } from '../base/emptySeats';
import { botBet, botDiscard } from './bot';
import { DEFAULT_RULES, SEATS, bestSeats, evaluateHand, fullDeck, orderAfter, splitPot, type PokerRules, type Seat } from './rules';
import type { BetKind, BetOption, BettingState, HandResult, PokerContext, PokerEmitted, Stage } from './types';

/** The rules of a poker hand as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: PokerContext;
    events: PokerEmitted[];
}

export interface PokerInput {
    rules?: Partial<PokerRules>;
    /** Makes a shuffled deck. Tests pass a stacked one. */
    shuffle?: () => CardData[];
    /** The bots' luck (0 – 1). Tests pass a seeded one. */
    random?: () => number;
    /** Seats nobody has. */
    empty?: boolean[];
}

const record = <T>(value: T): Record<Seat, T> => ({ you: value, georgi: value, elena: value });

/** Who starts: every seat somebody has, with the starting chips. */
function seated(rules: PokerRules, empty: readonly boolean[]) {
    const inGame = SEATS.filter((_, i) => !empty[i]);
    const balances = record(0);
    for (const seat of inGame) balances[seat] = rules.startingChips;
    return { inGame, balances };
}

/** The dealer before the first hand: the deal moves on from here, so the player deals first. */
const FIRST_DEALER: Seat = 'elena';

function emptyBetting(cap = 0): BettingState {
    return { committed: record(0), currentBet: 0, raises: 0, cap };
}

export function createContext(input: PokerInput = {}): PokerContext {
    const rules = { ...DEFAULT_RULES, ...input.rules };
    const random = input.random ?? Math.random;
    const empty = input.empty ?? noneEmpty(SEATS.length);
    return {
        rules,
        shuffle: input.shuffle ?? (() => shuffleCards(fullDeck(), random)),
        random,
        empty,
        ...seated(rules, empty),
        active: [],
        dealer: FIRST_DEALER,
        handNumber: 0,
        hands: record([] as CardData[]),
        deck: [],
        discards: [],
        pot: 0,
        stage: 'bet1',
        pending: [],
        betting: emptyBetting(),
        swapped: record(null as number | null),
        result: null,
        gameWinner: null,
    };
}

/** Every seat back to the starting chips. */
export function resetGame(ctx: PokerContext): Step {
    const { inGame, balances } = seated(ctx.rules, ctx.empty);
    return {
        context: { ...ctx, balances, inGame, dealer: FIRST_DEALER, handNumber: 0, gameWinner: null, result: null, pot: 0, active: [], pending: [] },
        events: [{ type: 'newGame', balances }],
    };
}

// ---------------------------------------------------------------- a new hand

/** Next hand: the dealer moves on, everyone pays the ante, five cards each, the first betting round opens. */
export function startHand(ctx: PokerContext): Step {
    const seats = ctx.inGame;
    const dealer = orderAfter(ctx.dealer, seats)[0] ?? ctx.dealer;
    const order = orderAfter(dealer, seats);
    const deck = [...ctx.shuffle()];
    const hands = record([] as CardData[]);
    const balances = { ...ctx.balances };
    for (const seat of order) balances[seat] -= ctx.rules.ante;
    for (let i = 0; i < ctx.rules.handSize; i++) for (const seat of order) hands[seat] = [...hands[seat], deck.pop() as CardData];
    const dealt: PokerContext = {
        ...ctx,
        dealer,
        handNumber: ctx.handNumber + 1,
        active: order,
        hands,
        deck,
        discards: [],
        balances,
        pot: ctx.rules.ante * order.length,
        swapped: record(null as number | null),
        result: null,
    };
    const opened = beginStage(dealt, 'bet1');
    return { context: opened, events: [{ type: 'handStarted', dealer, seats: order, hands, balances, pot: opened.pot }, { type: 'stage', stage: 'bet1' }] };
}

/** Opens a stage: a betting round (with its cap) or the draw. A round nobody can afford has nobody to act. */
function beginStage(ctx: PokerContext, stage: Stage): PokerContext {
    const order = orderAfter(ctx.dealer, ctx.active);
    if (stage === 'draw') return { ...ctx, stage, pending: order, betting: emptyBetting() };
    if (stage === 'showdown') return { ...ctx, stage, pending: [], betting: emptyBetting() };
    const smallest = Math.min(...ctx.active.map((s) => ctx.balances[s]));
    const cap = Math.floor(smallest / ctx.rules.step) * ctx.rules.step;
    return { ...ctx, stage, pending: cap < ctx.rules.step ? [] : order, betting: emptyBetting(cap) };
}

/** Moves to the next stage once nobody has to act any more. */
export function advanceStage(ctx: PokerContext): Step {
    const next: Stage = ctx.stage === 'bet1' ? 'draw' : ctx.stage === 'draw' ? 'bet2' : 'showdown';
    return { context: beginStage(ctx, next), events: [{ type: 'stage', stage: next }] };
}

// ---------------------------------------------------------------- betting

/** The seat to act now, if any. */
export function turnOf(ctx: PokerContext): Seat | null {
    return ctx.pending[0] ?? null;
}

/** What `seat` may do now. Empty when it is not its turn or the stage is not a betting round. */
export function legalBets(ctx: PokerContext, seat: Seat): BetOption[] {
    if ((ctx.stage !== 'bet1' && ctx.stage !== 'bet2') || ctx.pending[0] !== seat) return [];
    const { currentBet, committed, raises, cap } = ctx.betting;
    const { step, maxRaises } = ctx.rules;
    if (currentBet === 0) {
        const options: BetOption[] = [{ kind: 'check', amount: 0, to: 0 }];
        if (cap >= step) options.push({ kind: 'bet', amount: step, to: step });
        return options;
    }
    const owed = currentBet - committed[seat];
    const options: BetOption[] = [{ kind: 'call', amount: owed, to: currentBet }];
    if (raises < maxRaises && currentBet + step <= cap) options.push({ kind: 'raise', amount: owed + step, to: currentBet + step });
    options.push({ kind: 'fold', amount: 0, to: committed[seat] });
    return options;
}

/** `seat` does `kind`; null when the rules do not allow it now. */
export function act(ctx: PokerContext, seat: Seat, kind: BetKind): Step | null {
    const option = legalBets(ctx, seat).find((o) => o.kind === kind);
    if (!option) return null;
    const others = ctx.pending.slice(1);
    const balances = { ...ctx.balances, [seat]: ctx.balances[seat] - option.amount };
    const betting: BettingState = { ...ctx.betting, committed: { ...ctx.betting.committed, [seat]: option.to } };
    let { active, pending } = ctx;
    if (kind === 'bet' || kind === 'raise') {
        // everyone else must answer the new bet
        betting.currentBet = option.to;
        if (kind === 'raise') betting.raises += 1;
        pending = orderAfter(seat, active).filter((s) => s !== seat);
    } else if (kind === 'fold') {
        active = active.filter((s) => s !== seat);
        pending = others;
    } else pending = others;
    const next: PokerContext = { ...ctx, balances, betting, active, pending, pot: ctx.pot + option.amount };
    return { context: next, events: [{ type: 'acted', seat, kind, amount: option.amount, balances, pot: next.pot }] };
}

// ---------------------------------------------------------------- the draw

/** Whether `seat` may swap the cards at these indexes now (at most 3, no repeats, all in the hand). */
export function canDraw(ctx: PokerContext, seat: Seat, discard: readonly number[]): boolean {
    if (ctx.stage !== 'draw' || ctx.pending[0] !== seat) return false;
    if (discard.length > ctx.rules.maxDraw || new Set(discard).size !== discard.length) return false;
    return discard.every((i) => Number.isInteger(i) && i >= 0 && i < ctx.hands[seat].length) && ctx.deck.length >= discard.length;
}

/** `seat` swaps the cards at `discard` (none = keeps its hand). The kept cards stay in place, the new ones go to the end. */
export function draw(ctx: PokerContext, seat: Seat, discard: readonly number[]): Step | null {
    if (!canDraw(ctx, seat, discard)) return null;
    const deck = [...ctx.deck];
    const hand = ctx.hands[seat];
    const kept = hand.filter((_, i) => !discard.includes(i));
    const thrown = hand.filter((_, i) => discard.includes(i));
    const fresh = thrown.map(() => deck.pop() as CardData);
    const newHand = [...kept, ...fresh];
    const next: PokerContext = {
        ...ctx,
        deck,
        discards: [...ctx.discards, ...thrown],
        hands: { ...ctx.hands, [seat]: newHand },
        swapped: { ...ctx.swapped, [seat]: discard.length },
        pending: ctx.pending.slice(1),
    };
    return { context: next, events: [{ type: 'drawn', seat, count: discard.length, hand: newHand }] };
}

// ---------------------------------------------------------------- the end of a hand

/** Compares the hands (or hands the pot to the last seat standing), pays out, drops seats with fewer chips than the ante. */
export function settle(ctx: PokerContext): Step {
    const byFold = ctx.active.length === 1;
    const shown = byFold ? [] : ctx.active.map((seat) => ({ seat, cards: ctx.hands[seat], score: evaluateHand(ctx.hands[seat]) }));
    const winners = byFold ? [...ctx.active] : orderAfter(ctx.dealer, bestSeats(shown));
    const shares = splitPot(ctx.pot, winners);
    const balances = { ...ctx.balances };
    for (const seat of winners) balances[seat] += shares[seat];
    const result: HandResult = { byFold, pot: ctx.pot, winners, shares, shown };

    const inGame = ctx.inGame.filter((s) => balances[s] >= ctx.rules.ante);
    const dropped = ctx.inGame.filter((s) => !inGame.includes(s));
    const gameWinner = inGame.length === 1 ? inGame[0] : null;
    const events: PokerEmitted[] = [{ type: 'handSettled', result, balances }];
    if (dropped.length) events.push({ type: 'dropped', seats: dropped });
    if (gameWinner) events.push({ type: 'gameOver', winner: gameWinner });
    return { context: { ...ctx, balances, pot: 0, result, inGame, gameWinner, stage: 'showdown', pending: [] }, events };
}

// ---------------------------------------------------------------- the bots

/** The bot whose turn it is does its bet or its draw. */
export function botTurn(ctx: PokerContext): Step | null {
    const seat = turnOf(ctx);
    if (!seat) return null;
    if (ctx.stage === 'draw') return draw(ctx, seat, botDiscard(ctx.hands[seat], ctx.rules.maxDraw));
    const options = legalBets(ctx, seat);
    return act(ctx, seat, botBet(ctx.hands[seat], options, ctx.random));
}
