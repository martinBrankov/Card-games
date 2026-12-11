import type { CardData } from '../../components';
import { shuffle as shuffleCards } from '../../components';
import { choosePlay, estimateBid } from './bot';
import { DEFAULT_RULES, SEATS, TEAMS, TRUMP, dealHands, fullDeck, gameWinner, legalCards, same, scoreTeam, seatAfter, sortHand, trickWinner, type Seat, type SpadesRules, type Team, type TeamScore } from './rules';
import type { SpadesContext, SpadesEmitted } from './types';

/** The rules of a game of „Пика“ as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: SpadesContext;
    events: SpadesEmitted[];
}

export interface SpadesInput {
    rules?: Partial<SpadesRules>;
    shuffle?: () => CardData[];
}

const record = <T>(value: () => T): Record<Seat, T> => ({ south: value(), west: value(), north: value(), east: value() });
/** The dealer before the first hand: the deal moves on, so the first bid is yours. */
const FIRST_DEALER: Seat = 'north';

export function createContext(input: SpadesInput = {}): SpadesContext {
    return {
        rules: { ...DEFAULT_RULES, ...input.rules },
        shuffle: input.shuffle ?? (() => shuffleCards(fullDeck())),
        handNumber: 0,
        dealer: FIRST_DEALER,
        hands: record(() => []),
        bids: record(() => null),
        trick: [],
        turn: 'south',
        tricksPlayed: 0,
        spadesBroken: false,
        tricks: record(() => 0),
        totals: { us: 0, them: 0 },
        bags: { us: 0, them: 0 },
        last: null,
        winner: null,
    };
}

export function resetGame(ctx: SpadesContext): Step {
    return { context: { ...ctx, handNumber: 0, dealer: FIRST_DEALER, totals: { us: 0, them: 0 }, bags: { us: 0, them: 0 }, last: null, winner: null }, events: [{ type: 'newGame' }] };
}

/** A new hand: the deal moves on, 13 cards each; the seat after the dealer bids first and later leads. */
export function startHand(ctx: SpadesContext): Step {
    const dealer = seatAfter(ctx.dealer);
    const dealt = dealHands(ctx.shuffle());
    const hands = record(() => [] as CardData[]);
    for (const seat of SEATS) hands[seat] = sortHand(dealt[seat]);
    const next: SpadesContext = { ...ctx, handNumber: ctx.handNumber + 1, dealer, hands, bids: record(() => null), trick: [], turn: seatAfter(dealer), tricksPlayed: 0, spadesBroken: false, tricks: record(() => 0), last: null };
    return { context: next, events: [{ type: 'dealt', hands, dealer, handNumber: next.handNumber }] };
}

export const biddingDone = (ctx: SpadesContext) => SEATS.every((s) => ctx.bids[s] !== null);

/** `seat` bids 0 (nil) … 13 tricks on its turn; after the fourth bid the seat after the dealer leads. */
export function bid(ctx: SpadesContext, seat: Seat, tricks: number): Step | null {
    if (seat !== ctx.turn || ctx.bids[seat] !== null || !Number.isInteger(tricks) || tricks < 0 || tricks > 13) return null;
    const bids = { ...ctx.bids, [seat]: tricks };
    const done = SEATS.every((s) => bids[s] !== null);
    return { context: { ...ctx, bids, turn: done ? seatAfter(ctx.dealer) : seatAfter(seat) }, events: [{ type: 'bid', seat, tricks }] };
}

export function botBid(ctx: SpadesContext): Step | null {
    return bid(ctx, ctx.turn, estimateBid(ctx.hands[ctx.turn]));
}

export function legalFor(ctx: SpadesContext, seat: Seat): CardData[] {
    if (!biddingDone(ctx) || seat !== ctx.turn || ctx.trick.length >= 4) return [];
    return legalCards({ hand: ctx.hands[seat], trick: ctx.trick, spadesBroken: ctx.spadesBroken });
}

export function play(ctx: SpadesContext, seat: Seat, card: CardData): Step | null {
    if (!legalFor(ctx, seat).some((c) => same(c, card))) return null;
    const broke = !ctx.spadesBroken && card.suit === TRUMP;
    const hands = { ...ctx.hands, [seat]: ctx.hands[seat].filter((c) => !same(c, card)) };
    const trick = [...ctx.trick, { seat, card }];
    return { context: { ...ctx, hands, trick, spadesBroken: ctx.spadesBroken || broke, turn: trick.length < 4 ? seatAfter(seat) : seat }, events: [{ type: 'played', seat, card, broke }] };
}

export function botPlay(ctx: SpadesContext): Step | null {
    const seat = ctx.turn;
    const legal = legalFor(ctx, seat);
    if (!legal.length) return null;
    return play(ctx, seat, choosePlay(seat, ctx.hands[seat], ctx.trick, legal));
}

/** A full trick goes to its winner, who leads next. */
export function takeTrick(ctx: SpadesContext): Step {
    const winner = trickWinner(ctx.trick);
    return { context: { ...ctx, trick: [], turn: winner, tricksPlayed: ctx.tricksPlayed + 1, tricks: { ...ctx.tricks, [winner]: ctx.tricks[winner] + 1 } }, events: [{ type: 'trickTaken', winner, trick: ctx.trick }] };
}

/** Both teams' points for the hand; the game may be over. */
export function scoreHand(ctx: SpadesContext): Step {
    const bids = Object.fromEntries(SEATS.map((s) => [s, ctx.bids[s] ?? 0])) as Record<Seat, number>;
    const totals = { ...ctx.totals };
    const bags = { ...ctx.bags };
    const scores = {} as Record<Team, TeamScore>;
    for (const team of TEAMS) {
        const { bagsAfter, ...score } = scoreTeam(team, bids, ctx.tricks, ctx.bags[team], ctx.rules);
        scores[team] = score;
        totals[team] += score.points;
        bags[team] = bagsAfter;
    }
    const winner = gameWinner(totals, ctx.rules);
    const events: SpadesEmitted[] = [{ type: 'handScored', scores, totals }];
    if (winner) events.push({ type: 'gameOver', winner, totals });
    return { context: { ...ctx, totals, bags, last: scores, winner }, events };
}
