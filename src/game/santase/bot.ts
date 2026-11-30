import type { CardData, Suit } from '../../components';
import { beats, cardValue, isMarriageCard, legalCards } from './rules';

/** What the bot sees when it is its turn. */
export interface BotView {
    hand: readonly CardData[];
    /** The card it must answer, or null when it leads. */
    led: CardData | null;
    trumpSuit: Suit;
    /** Talon closed or empty: follow suit and take if possible. */
    strict: boolean;
    points: number;
}

const TRUMP_COST = 20;
const MARRIAGE_COST = 15;
const CLOSE_WITH_POINTS = 45;
const CLOSE_WITH_TRUMPS = 3;

/**
 * A simple, readable Santase opponent:
 * - leads marriages (prefers 40), otherwise cheap cards while the talon is open
 * - takes aces and tens, grabs points with its own A / 10, else throws its cheapest card
 * - closes the talon only with plenty of points and trumps
 */
export function chooseCard(view: BotView): CardData {
    return view.led ? chooseAnswer(view, view.led) : chooseLead(view);
}

export function shouldClose(view: BotView): boolean {
    const trumps = view.hand.filter((c) => c.suit === view.trumpSuit);
    const strongTrump = trumps.some((c) => c.rank === 'A' || c.rank === '10');
    return view.points >= CLOSE_WITH_POINTS && trumps.length >= CLOSE_WITH_TRUMPS && strongTrump;
}

function chooseLead({ hand, trumpSuit, strict }: BotView): CardData {
    const marriage = marriageToDeclare(hand, trumpSuit);
    if (marriage) return marriage;
    if (strict) {
        const trumps = hand.filter((c) => c.suit === trumpSuit);
        if (trumps.length >= 2) return highest(trumps);
        const aces = hand.filter((c) => c.rank === 'A');
        if (aces.length) return aces[0];
    }
    return cheapest(hand, hand, trumpSuit);
}

function chooseAnswer({ hand, trumpSuit, strict }: BotView, led: CardData): CardData {
    const legal = legalCards(hand, led, trumpSuit, strict);
    const winners = legal.filter((c) => beats(c, led, trumpSuit));
    if (winners.length && (strict || cardValue(led) >= 10)) return cheapest(winners, hand, trumpSuit);

    const pointGrabbers = winners.filter((c) => c.suit === led.suit && cardValue(c) >= 10);
    if (pointGrabbers.length) return highest(pointGrabbers);

    return cheapest(legal, hand, trumpSuit);
}

/** The queen of a K+Q pair, trumps first (playing it declares the marriage). */
function marriageToDeclare(hand: readonly CardData[], trumpSuit: Suit): CardData | null {
    const queens = hand.filter((c) => c.rank === 'Q' && isMarriageCard(hand, c));
    return queens.find((q) => q.suit === trumpSuit) ?? queens[0] ?? null;
}

/** The card it minds losing least: low value, not a trump, not half of a marriage. */
function cheapest(cards: readonly CardData[], hand: readonly CardData[], trumpSuit: Suit): CardData {
    const cost = (c: CardData) => cardValue(c) + (c.suit === trumpSuit ? TRUMP_COST : 0) + (isMarriageCard(hand, c) ? MARRIAGE_COST : 0);
    return [...cards].sort((a, b) => cost(a) - cost(b))[0];
}

function highest(cards: readonly CardData[]): CardData {
    return [...cards].sort((a, b) => cardValue(b) - cardValue(a))[0];
}
