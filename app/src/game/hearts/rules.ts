import { deckCards, type CardData } from '../../components';

/**
 * Pure „Сърца“ (Hearts) rules: who may play what, who takes a trick, the points of a hand. No state, no timing.
 * Four players, 13 cards each; every heart is 1 point, the queen of spades 13 – the fewest points win.
 */

export type Seat = 'south' | 'west' | 'north' | 'east';

/** Clockwise from you: the order of play. */
export const SEATS: readonly Seat[] = ['south', 'west', 'north', 'east'];

/** Where the three passed cards go: left, right, across, or nowhere (the fourth hand). */
export type PassDirection = 'left' | 'right' | 'across' | 'none';
export const PASS_CYCLE: readonly PassDirection[] = ['left', 'right', 'across', 'none'];

export interface HeartsRules {
    /** The game ends when someone reaches this. */
    target: number;
    passCount: number;
    /** Pacing in ms. */
    dealDelay: number;
    botDelay: number;
    trickDelay: number;
    resultDelay: number;
}

export const DEFAULT_RULES: HeartsRules = { target: 100, passCount: 3, dealDelay: 600, botDelay: 650, trickDelay: 900, resultDelay: 900 };

export interface Play {
    seat: Seat;
    card: CardData;
}

const RANK_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const rankValue = (c: CardData) => RANK_ORDER.indexOf(c.rank) + 2;
export const isQueenOfSpades = (c: CardData) => c.rank === 'Q' && c.suit === 'S';
export const TWO_OF_CLUBS: CardData = { rank: '2', suit: 'C' };
export const same = (a: CardData, b: CardData) => a.rank === b.rank && a.suit === b.suit;

/** A card's points: a heart 1, the queen of spades 13. */
export function cardPoints(c: CardData): number {
    if (c.suit === 'H') return 1;
    return isQueenOfSpades(c) ? 13 : 0;
}

export const POINTS_IN_DECK = 26;

/** The seat `steps` places clockwise from `seat`. */
export function seatAfter(seat: Seat, steps = 1): Seat {
    return SEATS[(SEATS.indexOf(seat) + steps) % SEATS.length];
}

/** Who gets a seat's passed cards. */
export function passTarget(seat: Seat, direction: PassDirection): Seat {
    return direction === 'left' ? seatAfter(seat, 1) : direction === 'right' ? seatAfter(seat, 3) : direction === 'across' ? seatAfter(seat, 2) : seat;
}

/** The direction of hand number n (1, 2, …). */
export const directionOf = (hand: number): PassDirection => PASS_CYCLE[(hand - 1) % PASS_CYCLE.length];

/** A shuffled deal of 13 cards each (the order: one card round the table at a time). */
export function dealHands(deck: readonly CardData[]): Record<Seat, CardData[]> {
    const hands: Record<Seat, CardData[]> = { south: [], west: [], north: [], east: [] };
    deck.forEach((card, i) => hands[SEATS[i % 4]].push(card));
    return hands;
}

export const fullDeck = () => deckCards('full');

/** The seat holding the two of clubs: it leads the first trick. */
export function firstLeader(hands: Record<Seat, CardData[]>): Seat {
    return SEATS.find((s) => hands[s].some((c) => same(c, TWO_OF_CLUBS))) ?? 'south';
}

export interface PlayState {
    hand: readonly CardData[];
    trick: readonly Play[];
    /** No trick has been taken yet in this hand. */
    firstTrick: boolean;
    heartsBroken: boolean;
}

/**
 * The cards a seat may play: the two of clubs to open the hand; else follow the led suit if it can; a void seat
 * plays anything – but no points in the first trick (unless it holds nothing else); hearts are led only once they
 * are broken (or when the hand has nothing else).
 */
export function legalCards({ hand, trick, firstTrick, heartsBroken }: PlayState): CardData[] {
    if (!hand.length) return [];
    if (firstTrick && !trick.length) {
        const two = hand.find((c) => same(c, TWO_OF_CLUBS));
        if (two) return [two];
    }
    if (trick.length) {
        const led = trick[0].card.suit;
        const follow = hand.filter((c) => c.suit === led);
        if (follow.length) return follow;
        if (firstTrick) {
            const clean = hand.filter((c) => cardPoints(c) === 0);
            if (clean.length) return clean;
        }
        return [...hand];
    }
    if (!heartsBroken) {
        const other = hand.filter((c) => c.suit !== 'H');
        if (other.length) return other;
    }
    return [...hand];
}

/** The winner of a full trick: the highest card of the led suit. */
export function trickWinner(trick: readonly Play[]): Seat {
    const led = trick[0].card.suit;
    return trick.filter((p) => p.card.suit === led).reduce((a, b) => (rankValue(b.card) > rankValue(a.card) ? b : a)).seat;
}

export const trickPoints = (trick: readonly Play[]) => trick.reduce((s, p) => s + cardPoints(p.card), 0);

/**
 * The points of a hand from what each seat took; a seat that took all 26 „shot the moon“: it gets 0 and every other
 * seat 26.
 */
export function handPoints(taken: Record<Seat, number>): { points: Record<Seat, number>; moon: Seat | null } {
    const moon = SEATS.find((s) => taken[s] === POINTS_IN_DECK) ?? null;
    if (!moon) return { points: { ...taken }, moon: null };
    const points = Object.fromEntries(SEATS.map((s) => [s, s === moon ? 0 : POINTS_IN_DECK])) as Record<Seat, number>;
    return { points, moon };
}

/** The game is over when a seat reached the target; the winners are those with the fewest points. */
export function gameWinners(totals: Record<Seat, number>, target: number): Seat[] | null {
    if (!SEATS.some((s) => totals[s] >= target)) return null;
    const low = Math.min(...SEATS.map((s) => totals[s]));
    return SEATS.filter((s) => totals[s] === low);
}

/** Hand order: clubs, diamonds, spades, hearts (colours alternate), each low → high. */
const SUIT_ORDER = ['C', 'D', 'S', 'H'];
export function sortHand(cards: readonly CardData[]): CardData[] {
    return [...cards].sort((a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) || rankValue(a) - rankValue(b));
}
