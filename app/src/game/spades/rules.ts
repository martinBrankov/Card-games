import { deckCards, type CardData } from '../../components';

/**
 * Pure „Пика“ (Spades) rules: two teams of two (you and Иван across the table against Георги and Мария), every
 * seat bids how many tricks it will take, spades are always trumps. No state, no timing.
 */

export type Seat = 'south' | 'west' | 'north' | 'east';
export type Team = 'us' | 'them';

/** Clockwise from you: the order of play. */
export const SEATS: readonly Seat[] = ['south', 'west', 'north', 'east'];
export const teamOf = (seat: Seat): Team => (seat === 'south' || seat === 'north' ? 'us' : 'them');
export const TEAMS: readonly Team[] = ['us', 'them'];

export interface SpadesRules {
    /** A team that reaches this wins (the higher one if both do). */
    target: number;
    /** A team that falls to this loses. */
    floor: number;
    /** Every ten overtricks („bags“) cost this. */
    bagPenalty: number;
    nilBonus: number;
    dealDelay: number;
    botDelay: number;
    trickDelay: number;
    resultDelay: number;
}

export const DEFAULT_RULES: SpadesRules = { target: 300, floor: -200, bagPenalty: 100, nilBonus: 100, dealDelay: 600, botDelay: 650, trickDelay: 900, resultDelay: 900 };

export interface Play {
    seat: Seat;
    card: CardData;
}

const RANK_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const rankValue = (c: CardData) => RANK_ORDER.indexOf(c.rank) + 2;
export const same = (a: CardData, b: CardData) => a.rank === b.rank && a.suit === b.suit;
export const TRUMP = 'S';

export function seatAfter(seat: Seat, steps = 1): Seat {
    return SEATS[(SEATS.indexOf(seat) + steps) % SEATS.length];
}

export const partnerOf = (seat: Seat): Seat => seatAfter(seat, 2);

export const fullDeck = () => deckCards('full');

export function dealHands(deck: readonly CardData[]): Record<Seat, CardData[]> {
    const hands: Record<Seat, CardData[]> = { south: [], west: [], north: [], east: [] };
    deck.forEach((card, i) => hands[SEATS[i % 4]].push(card));
    return hands;
}

export interface PlayState {
    hand: readonly CardData[];
    trick: readonly Play[];
    spadesBroken: boolean;
}

/** The cards a seat may play: follow the led suit if it can, else anything; spades are led only once broken (or when nothing else is left). */
export function legalCards({ hand, trick, spadesBroken }: PlayState): CardData[] {
    if (!hand.length) return [];
    if (trick.length) {
        const follow = hand.filter((c) => c.suit === trick[0].card.suit);
        return follow.length ? follow : [...hand];
    }
    if (!spadesBroken) {
        const other = hand.filter((c) => c.suit !== TRUMP);
        if (other.length) return other;
    }
    return [...hand];
}

/** Does `a` beat `b` (already on the trick) when `led` was led? */
export function beats(a: CardData, b: CardData, led: string): boolean {
    if (a.suit === b.suit) return rankValue(a) > rankValue(b);
    if (a.suit === TRUMP) return true;
    if (b.suit === TRUMP) return false;
    return a.suit === led && b.suit !== led;
}

/** The card winning a (partial) trick so far. */
export function winningPlay(trick: readonly Play[]): Play {
    const led = trick[0].card.suit;
    return trick.reduce((best, p) => (beats(p.card, best.card, led) ? p : best));
}

export const trickWinner = (trick: readonly Play[]) => winningPlay(trick).seat;

/** Hand order: spades last (the trumps on the right), the other suits alternating colours, each low → high. */
const SUIT_ORDER = ['D', 'C', 'H', 'S'];
export function sortHand(cards: readonly CardData[]): CardData[] {
    return [...cards].sort((a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) || rankValue(a) - rankValue(b));
}

export interface TeamScore {
    /** Points this hand (the contract, the bags, nil bonuses / penalties, the bag penalty). */
    points: number;
    bid: number;
    tricks: number;
    made: boolean;
    /** Overtricks this hand. */
    bags: number;
    /** Nil bids of the team: made or not. */
    nils: { seat: Seat; made: boolean }[];
    /** Ten bags were reached this hand. */
    bagPenalty: boolean;
}

/**
 * A team's hand: its bids (a nil bid – 0 – counts alone: +100 if that seat takes no trick, −100 if it does) and
 * tricks; making the contract scores 10 a bid trick and 1 a bag, missing it −10 a bid trick; every ten bags in
 * the game cost 100.
 */
export function scoreTeam(team: Team, bids: Record<Seat, number>, tricks: Record<Seat, number>, bagsBefore: number, rules: SpadesRules): TeamScore & { bagsAfter: number } {
    const seats = SEATS.filter((s) => teamOf(s) === team);
    const nils = seats.filter((s) => bids[s] === 0).map((seat) => ({ seat, made: tricks[seat] === 0 }));
    const bid = seats.reduce((sum, s) => sum + bids[s], 0);
    const taken = seats.reduce((sum, s) => sum + tricks[s], 0);
    let points = nils.reduce((sum, n) => sum + (n.made ? rules.nilBonus : -rules.nilBonus), 0);
    let bags = 0;
    const made = bid === 0 || taken >= bid;
    if (bid > 0) {
        if (made) {
            bags = taken - bid;
            points += bid * 10 + bags;
        } else points -= bid * 10;
    } else bags = taken; // a double nil: every trick is a bag
    let bagsAfter = bagsBefore + bags;
    let bagPenalty = false;
    if (bagsAfter >= 10) {
        bagsAfter -= 10;
        points -= rules.bagPenalty;
        bagPenalty = true;
    }
    return { points, bid, tricks: taken, made, bags, nils, bagPenalty, bagsAfter };
}

/** The winning team when the game is over: one reached the target (the higher one; a tie plays on), or one fell to the floor. */
export function gameWinner(totals: Record<Team, number>, rules: SpadesRules): Team | null {
    const { us, them } = totals;
    if (us <= rules.floor && them > us) return 'them';
    if (them <= rules.floor && us > them) return 'us';
    if (us >= rules.target || them >= rules.target) {
        if (us === them) return null;
        return us > them ? 'us' : 'them';
    }
    return null;
}
