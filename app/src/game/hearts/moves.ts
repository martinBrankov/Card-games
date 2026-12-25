import type { CardData } from '../../components';
import { shuffle as shuffleCards } from '../../components';
import { choosePass, choosePlay } from './bot';
import { DEFAULT_RULES, SEATS, cardPoints, dealHands, directionOf, firstLeader, fullDeck, gameWinners, handPoints, legalCards, passTarget, same, seatAfter, sortHand, trickPoints, trickWinner, type HeartsRules, type Seat } from './rules';
import type { HeartsContext, HeartsEmitted } from './types';

/** The rules of a game of „Сърца“ as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: HeartsContext;
    events: HeartsEmitted[];
}

export interface HeartsInput {
    rules?: Partial<HeartsRules>;
    shuffle?: () => CardData[];
}

const record = <T>(value: () => T): Record<Seat, T> => ({ south: value(), west: value(), north: value(), east: value() });

export function createContext(input: HeartsInput = {}): HeartsContext {
    return {
        rules: { ...DEFAULT_RULES, ...input.rules },
        shuffle: input.shuffle ?? (() => shuffleCards(fullDeck())),
        handNumber: 0,
        direction: 'left',
        hands: record(() => []),
        passing: record(() => null),
        trick: [],
        turn: 'south',
        tricksPlayed: 0,
        heartsBroken: false,
        taken: record(() => 0),
        totals: record(() => 0),
        last: null,
        winners: null,
    };
}

export function resetGame(ctx: HeartsContext): Step {
    return { context: { ...ctx, handNumber: 0, totals: record(() => 0), last: null, winners: null }, events: [{ type: 'newGame' }] };
}

/** A new hand: 13 cards each (sorted), the pass direction of this hand; the bots choose what to pass right away. */
export function startHand(ctx: HeartsContext): Step {
    const handNumber = ctx.handNumber + 1;
    const direction = directionOf(handNumber);
    const dealt = dealHands(ctx.shuffle());
    const hands = record(() => [] as CardData[]);
    for (const seat of SEATS) hands[seat] = sortHand(dealt[seat]);
    const passing = record(() => null as CardData[] | null);
    if (direction !== 'none') for (const seat of SEATS) if (seat !== 'south') passing[seat] = choosePass(hands[seat], ctx.rules.passCount);
    const next: HeartsContext = { ...ctx, handNumber, direction, hands, passing, trick: [], turn: firstLeader(hands), tricksPlayed: 0, heartsBroken: false, taken: record(() => 0), last: null };
    return { context: next, events: [{ type: 'dealt', hands, direction, handNumber }] };
}

/** The player may pass these cards: exactly the pass count, all from the hand. */
export function canPass(ctx: HeartsContext, cards: readonly CardData[]): boolean {
    return ctx.direction !== 'none' && cards.length === ctx.rules.passCount && new Set(cards.map((c) => c.rank + c.suit)).size === cards.length && cards.every((c) => ctx.hands.south.some((h) => same(h, c)));
}

/** Everybody gives its three cards to the seat of the direction; the two of clubs leads then. */
export function pass(ctx: HeartsContext, cards: readonly CardData[]): Step | null {
    if (!canPass(ctx, cards)) return null;
    const passing = { ...ctx.passing, south: [...cards] };
    const hands = record(() => [] as CardData[]);
    for (const seat of SEATS) hands[seat] = ctx.hands[seat].filter((c) => !passing[seat]!.some((p) => same(p, c)));
    for (const seat of SEATS) hands[passTarget(seat, ctx.direction)].push(...passing[seat]!);
    for (const seat of SEATS) hands[seat] = sortHand(hands[seat]);
    const from = SEATS.find((s) => passTarget(s, ctx.direction) === 'south')!;
    const next: HeartsContext = { ...ctx, hands, passing: record(() => null), turn: firstLeader(hands) };
    return { context: next, events: [{ type: 'passed', given: [...cards], received: [...passing[from]!], hands, all: passing as Record<Seat, CardData[]> }] };
}

/** The cards the seat on turn may play now. */
export function legalFor(ctx: HeartsContext, seat: Seat): CardData[] {
    if (seat !== ctx.turn || ctx.trick.length >= 4) return [];
    return legalCards({ hand: ctx.hands[seat], trick: ctx.trick, firstTrick: ctx.tricksPlayed === 0, heartsBroken: ctx.heartsBroken });
}

/** `seat` plays `card` (null when the rules do not allow it). */
export function play(ctx: HeartsContext, seat: Seat, card: CardData): Step | null {
    if (!legalFor(ctx, seat).some((c) => same(c, card))) return null;
    const broke = !ctx.heartsBroken && cardPoints(card) > 0 && card.suit === 'H';
    const hands = { ...ctx.hands, [seat]: ctx.hands[seat].filter((c) => !same(c, card)) };
    const trick = [...ctx.trick, { seat, card }];
    const next: HeartsContext = { ...ctx, hands, trick, heartsBroken: ctx.heartsBroken || card.suit === 'H', turn: trick.length < 4 ? seatAfter(seat) : seat };
    return { context: next, events: [{ type: 'played', seat, card, broke }] };
}

/** A full trick goes to its winner, who leads next. */
export function takeTrick(ctx: HeartsContext): Step {
    const winner = trickWinner(ctx.trick);
    const points = trickPoints(ctx.trick);
    const next: HeartsContext = { ...ctx, trick: [], turn: winner, tricksPlayed: ctx.tricksPlayed + 1, taken: { ...ctx.taken, [winner]: ctx.taken[winner] + points } };
    return { context: next, events: [{ type: 'trickTaken', winner, points, trick: ctx.trick }] };
}

/** The hand's points go to the totals (a moon shot: 26 to everybody else); the game may be over. */
export function scoreHand(ctx: HeartsContext): Step {
    const { points, moon } = handPoints(ctx.taken);
    const totals = record(() => 0);
    for (const seat of SEATS) totals[seat] = ctx.totals[seat] + points[seat];
    const winners = gameWinners(totals, ctx.rules.target);
    const events: HeartsEmitted[] = [{ type: 'handScored', points, moon, totals }];
    if (winners) events.push({ type: 'gameOver', winners, totals });
    // the hand's points are in the totals now (the labels show totals + taken)
    return { context: { ...ctx, totals, taken: record(() => 0), last: { points, moon }, winners }, events };
}

/** The bot on turn plays its card. */
export function botPlay(ctx: HeartsContext): Step | null {
    const seat = ctx.turn;
    const legal = legalFor(ctx, seat);
    if (!legal.length) return null;
    return play(ctx, seat, choosePlay(ctx.trick, legal));
}
