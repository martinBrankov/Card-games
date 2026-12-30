import type { CardData } from '../../components';
import { shuffle as shuffleCards } from '../../components';
import { noneEmpty } from '../base/emptySeats';
import { botBet } from './bot';
import { DEFAULT_RULES, SEATS, bestSeats, evaluateHand, fullDeck, orderAfter, type Seat, type SvaraRules } from './rules';
import type { BetKind, BetOption, BettingState, HandResult, SvaraContext, SvaraEmitted } from './types';

/** The rules of a hand of „Свара“ as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: SvaraContext;
    events: SvaraEmitted[];
}

export interface SvaraInput {
    rules?: Partial<SvaraRules>;
    /** Makes a shuffled deck. Tests pass a stacked one. */
    shuffle?: () => CardData[];
    /** The bots' luck (0 – 1). Tests pass a seeded one. */
    random?: () => number;
    /** Seats nobody has. */
    empty?: boolean[];
}

const record = <T>(value: T): Record<Seat, T> => ({ you: value, georgi: value, maria: value });

/** Who starts: every seat somebody has, with the starting chips. */
function seated(rules: SvaraRules, empty: readonly boolean[]) {
    const inGame = SEATS.filter((_, i) => !empty[i]);
    const balances = record(0);
    for (const seat of inGame) balances[seat] = rules.startingChips;
    return { inGame, balances };
}

/** The dealer before the first hand: the deal moves on from here, so the player deals first. */
const FIRST_DEALER: Seat = 'maria';

function emptyBetting(cap = 0): BettingState {
    return { committed: record(0), currentBet: 0, raises: 0, cap };
}

export function createContext(input: SvaraInput = {}): SvaraContext {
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
        pot: 0,
        stage: 'bet',
        pending: [],
        betting: emptyBetting(),
        svara: null,
        result: null,
        gameWinner: null,
    };
}

/** Every seat back to the starting chips. */
export function resetGame(ctx: SvaraContext): Step {
    const { inGame, balances } = seated(ctx.rules, ctx.empty);
    return {
        context: { ...ctx, balances, inGame, dealer: FIRST_DEALER, handNumber: 0, gameWinner: null, result: null, pot: 0, active: [], pending: [], svara: null },
        events: [{ type: 'newGame', balances }],
    };
}

// ---------------------------------------------------------------- a new hand

/**
 * Next hand: the dealer moves on, everyone pays the ante, three cards each, the betting round opens. A svara (the
 * last hand was a tie) is dealt to the tied seats only, with no ante, for the pot that stayed on the table.
 */
export function startHand(ctx: SvaraContext): Step {
    const svara = ctx.svara?.filter((s) => ctx.inGame.includes(s)) ?? null;
    const seats = svara && svara.length > 1 ? svara : ctx.inGame;
    const isSvara = seats !== ctx.inGame;
    const dealer = isSvara ? ctx.dealer : (orderAfter(ctx.dealer, ctx.inGame)[0] ?? ctx.dealer);
    const order = orderAfter(dealer, seats);
    const deck = [...ctx.shuffle()];
    const hands = record([] as CardData[]);
    const balances = { ...ctx.balances };
    const ante = isSvara ? 0 : ctx.rules.ante;
    for (const seat of order) balances[seat] -= ante;
    for (let i = 0; i < ctx.rules.handSize; i++) for (const seat of order) hands[seat] = [...hands[seat], deck.pop() as CardData];
    const pot = (isSvara ? ctx.pot : 0) + ante * order.length;
    const dealt: SvaraContext = { ...ctx, dealer, handNumber: ctx.handNumber + 1, active: order, hands, balances, pot, svara: null, result: null };
    const opened = openBetting(dealt);
    return { context: opened, events: [{ type: 'handStarted', dealer, seats: order, hands, balances, pot, svara: isSvara }] };
}

/** The betting round opens (with its cap); a round nobody can afford has nobody to act. */
function openBetting(ctx: SvaraContext): SvaraContext {
    const order = orderAfter(ctx.dealer, ctx.active);
    const smallest = Math.min(...ctx.active.map((s) => ctx.balances[s]));
    const cap = Math.floor(smallest / ctx.rules.step) * ctx.rules.step;
    return { ...ctx, stage: 'bet', pending: cap < ctx.rules.step ? [] : order, betting: emptyBetting(cap) };
}

// ---------------------------------------------------------------- betting

/** The seat to act now, if any. */
export function turnOf(ctx: SvaraContext): Seat | null {
    return ctx.pending[0] ?? null;
}

/** What `seat` may do now. Empty when it is not its turn. */
export function legalBets(ctx: SvaraContext, seat: Seat): BetOption[] {
    if (ctx.stage !== 'bet' || ctx.pending[0] !== seat) return [];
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
export function act(ctx: SvaraContext, seat: Seat, kind: BetKind): Step | null {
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
    const next: SvaraContext = { ...ctx, balances, betting, active, pending, pot: ctx.pot + option.amount };
    return { context: next, events: [{ type: 'acted', seat, kind, amount: option.amount, balances, pot: next.pot }] };
}

// ---------------------------------------------------------------- the end of a hand

/**
 * The cards are shown (or the last seat standing takes the pot): the most points win; equal points are a svara –
 * the pot stays and the tied seats play again for it. Seats with fewer chips than the ante drop out.
 */
export function settle(ctx: SvaraContext): Step {
    const byFold = ctx.active.length === 1;
    const shown = byFold ? [] : ctx.active.map((seat) => ({ seat, cards: ctx.hands[seat], score: evaluateHand(ctx.hands[seat]) }));
    const winners = byFold ? [...ctx.active] : orderAfter(ctx.dealer, bestSeats(shown));
    const svara = winners.length > 1;
    const shares: Record<string, number> = svara ? {} : { [winners[0]]: ctx.pot };
    const balances = { ...ctx.balances };
    if (!svara) balances[winners[0]] += ctx.pot;
    const result: HandResult = { byFold, pot: ctx.pot, winners, svara, shares, shown };

    // a seat in the svara stays in the game even without chips for an ante (it pays none there)
    const inGame = ctx.inGame.filter((s) => balances[s] >= ctx.rules.ante || (svara && winners.includes(s)));
    const dropped = ctx.inGame.filter((s) => !inGame.includes(s));
    const gameWinner = inGame.length === 1 ? inGame[0] : null;
    const events: SvaraEmitted[] = [{ type: 'handSettled', result, balances }];
    if (dropped.length) events.push({ type: 'dropped', seats: dropped });
    if (gameWinner) events.push({ type: 'gameOver', winner: gameWinner });
    return {
        context: { ...ctx, balances, pot: svara ? ctx.pot : 0, result, inGame, gameWinner, stage: 'showdown', pending: [], svara: svara ? winners : null },
        events,
    };
}

// ---------------------------------------------------------------- the bots

/** The bot whose turn it is bets. */
export function botTurn(ctx: SvaraContext): Step | null {
    const seat = turnOf(ctx);
    if (!seat) return null;
    return act(ctx, seat, botBet(ctx.hands[seat], legalBets(ctx, seat), ctx.random));
}
