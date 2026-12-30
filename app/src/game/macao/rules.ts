import { deckCards, type CardData } from '../../components';
import { noneEmpty } from '../base/emptySeats';

/**
 * Pure „Макао“ rules (one clear version of the folk game): two to four players, five cards each; play a card of the top
 * card's suit or rank, or draw. The special cards:
 * - 2 and 3: the next player draws 2 / 3 – unless it answers with another attacking card (they add up);
 * - K♥: the next player draws 5; K♠: the player before draws 5 (both answerable, both add up);
 * - 4: the next player stands a turn – unless it answers with a 4;
 * - J: asks for a rank (5 – 10) once round the table – everybody plays that rank or a J, or draws;
 * - A: changes the suit to the one chosen.
 * The first to play out every card wins. No state, no timing.
 */

export type Seat = 'south' | 'west' | 'north' | 'east';
export const SEATS: readonly Seat[] = ['south', 'west', 'north', 'east'];
export type Suit = CardData['suit'];
export type Rank = CardData['rank'];
export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
/** The ranks a jack may ask for (no special cards). */
export const DEMANDABLE: readonly Rank[] = ['5', '6', '7', '8', '9', '10'];

export interface MacaoRules {
    handSize: number;
    dealDelay: number;
    botDelay: number;
    resultDelay: number;
}

export const DEFAULT_RULES: MacaoRules = { handSize: 5, dealDelay: 600, botDelay: 800, resultDelay: 900 };

export const same = (a: CardData, b: CardData) => a.rank === b.rank && a.suit === b.suit;
export const fullDeck = () => deckCards('full');

/** The neighbour of a seat: the next one where somebody sits, or (`step` -1) the one before. */
export function seatAfter(seat: Seat, step: 1 | -1 = 1, empty: readonly boolean[] = []): Seat {
    let at = SEATS.indexOf(seat);
    do at = (at + step + SEATS.length) % SEATS.length;
    while (empty[at]);
    return SEATS[at];
}

/** How many cards an attacking card makes the target draw (0 = it does not attack). */
export function attackOf(c: CardData): number {
    if (c.rank === '2') return 2;
    if (c.rank === '3') return 3;
    if (c.rank === 'K' && (c.suit === 'H' || c.suit === 'S')) return 5;
    return 0;
}

export interface Table {
    /** Seats nobody has (a private table with fewer players), in the order of `SEATS`. */
    empty: boolean[];
    hands: Record<Seat, CardData[]>;
    /** Face down; the last card is on top. */
    stock: CardData[];
    /** Face up; the last card is on top. */
    pile: CardData[];
    turn: Seat;
    /** Cards the seat on turn must draw unless it answers (0 = no attack). */
    attack: number;
    /** A four was played: the seat on turn stands unless it plays a 4. */
    skip: boolean;
    /** The suit an ace asked for (null = the top card's own). */
    suit: Suit | null;
    /** The rank a jack asked for, and how many turns it still holds. */
    demand: { rank: Rank; turns: number } | null;
    /** The seat on turn drew a card it may still play (only that one). */
    drawn: CardData | null;
    winner: Seat | null;
}

/** A shuffled deal: five cards each, the first card up that is not special (the others go back in). */
export function deal(deck: readonly CardData[], handSize: number, empty: boolean[] = noneEmpty(SEATS.length)): Table {
    const cards = [...deck];
    const hands: Record<Seat, CardData[]> = { south: [], west: [], north: [], east: [] };
    for (let i = 0; i < handSize; i++) for (const seat of SEATS.filter((_, k) => !empty[k])) hands[seat].push(cards.pop()!);
    let index = cards.length - 1;
    while (index > 0 && isSpecial(cards[index])) index--;
    const [top] = cards.splice(index, 1);
    return { empty, hands, stock: cards, pile: [top], turn: 'south', attack: 0, skip: false, suit: null, demand: null, drawn: null, winner: null };
}

export function isSpecial(c: CardData): boolean {
    return attackOf(c) > 0 || c.rank === '4' || c.rank === 'J' || c.rank === 'A';
}

const top = (t: Table) => t.pile[t.pile.length - 1];

/** May the seat on turn play this card now? */
export function canPlay(t: Table, card: CardData): boolean {
    if (t.drawn && !same(t.drawn, card)) return false;
    const last = top(t);
    const matches = card.suit === (t.suit ?? last.suit) || card.rank === last.rank;
    if (t.attack > 0) return attackOf(card) > 0 && (matches || attackOf(card) === attackOf(last));
    if (t.skip) return card.rank === '4';
    if (t.demand) return card.rank === t.demand.rank || card.rank === 'J';
    if (t.suit) return card.suit === t.suit || card.rank === 'A';
    return matches;
}

export function playable(t: Table, seat: Seat): CardData[] {
    return seat === t.turn && !t.winner ? t.hands[seat].filter((c) => canPlay(t, c)) : [];
}

/** What a jack or an ace asks for. */
export interface Choice {
    rank?: Rank | null;
    suit?: Suit;
}

function copy(t: Table): Table {
    return { ...t, hands: { south: [...t.hands.south], west: [...t.hands.west], north: [...t.hands.north], east: [...t.hands.east] }, stock: [...t.stock], pile: [...t.pile] };
}

/** The turn passes on (a demand counts down). */
function passTurn(t: Table, to: Seat): void {
    t.turn = to;
    t.drawn = null;
    if (t.demand) {
        t.demand = t.demand.turns <= 1 ? null : { ...t.demand, turns: t.demand.turns - 1 };
    }
}

/** Plays a (checked) card with its effect. */
export function play(t: Table, card: CardData, choice: Choice = {}): Table {
    const next = copy(t);
    const seat = t.turn;
    next.hands[seat] = next.hands[seat].filter((c) => !same(c, card));
    next.pile.push(card);
    next.suit = null;
    const hit = attackOf(card);
    let to = seatAfter(seat, 1, t.empty);
    if (hit) {
        next.attack += hit;
        if (card.rank === 'K' && card.suit === 'S') to = seatAfter(seat, -1, t.empty);
    }
    if (card.rank === '4') next.skip = true;
    if (card.rank === 'A') next.suit = choice.suit ?? card.suit;
    if (card.rank === 'J') next.demand = choice.rank ? { rank: choice.rank, turns: t.empty.filter((none) => !none).length + 1 } : null;
    if (!next.hands[seat].length) next.winner = seat;
    passTurn(next, to);
    return next;
}

/** The stock runs out: the pile (but its top) is shuffled back. */
function refill(t: Table, shuffle: (cards: CardData[]) => CardData[]): void {
    if (t.stock.length) return;
    const last = t.pile.pop()!;
    t.stock = shuffle(t.pile);
    t.pile = [last];
}

/**
 * The seat on turn does not play: under an attack it draws them all; after a four it stands; otherwise it draws one
 * – and may play that one if it fits (`drawn`), else the turn passes.
 */
export function draw(t: Table, shuffle: (cards: CardData[]) => CardData[]): { table: Table; cards: CardData[]; stood: boolean } {
    const next = copy(t);
    const seat = t.turn;
    const take = (n: number) => {
        const got: CardData[] = [];
        for (let i = 0; i < n; i++) {
            refill(next, shuffle);
            const card = next.stock.pop();
            if (!card) break;
            next.hands[seat].push(card);
            got.push(card);
        }
        return got;
    };
    if (t.attack > 0) {
        const cards = take(t.attack);
        next.attack = 0;
        passTurn(next, seatAfter(seat, 1, t.empty));
        return { table: next, cards, stood: false };
    }
    if (t.skip) {
        next.skip = false;
        passTurn(next, seatAfter(seat, 1, t.empty));
        return { table: next, cards: [], stood: true };
    }
    const cards = take(1);
    if (cards[0] && canPlay({ ...next, drawn: cards[0] }, cards[0])) next.drawn = cards[0];
    else passTurn(next, seatAfter(seat, 1, t.empty));
    return { table: next, cards, stood: false };
}

/** After drawing a playable card, the seat keeps it. */
export function pass(t: Table): Table {
    const next = copy(t);
    passTurn(next, seatAfter(t.turn, 1, t.empty));
    return next;
}

/** Hand order: by suit, then rank (2 … A). */
const ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export function sortHand(cards: readonly CardData[]): CardData[] {
    return [...cards].sort((a, b) => SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || ORDER.indexOf(a.rank) - ORDER.indexOf(b.rank));
}
