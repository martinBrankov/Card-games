/**
 * „Пирамида“ – the rules as pure functions: 28 cards in a pyramid of seven rows (each card on two of the row
 * above it… seen from the player: the lower rows lie over the upper ones), the other 24 in the stock. Two free
 * cards that make 13 leave (A = 1, J = 11, Q = 12); a king leaves alone. A card is free when no card of the next
 * row lies on it; the waste's top card is free too. Nothing here changes its input.
 */

export type Suit = 'S' | 'H' | 'D' | 'C';

export interface PCard {
    id: string;
    /** 1 = A … 13 = K. */
    rank: number;
    suit: Suit;
}

export interface Table {
    /** The pyramid, row by row (row r has r + 1 places); null = taken. */
    pyramid: (PCard | null)[];
    /** Face down; its last card is on top. */
    stock: PCard[];
    /** Face up; its last card is on top (free). */
    waste: PCard[];
    /** The cards taken, in order. */
    removed: PCard[];
    /** How many times the waste went back into the stock. */
    passes: number;
}

/** `p<n>` = place n of the pyramid (row by row), `waste`. */
export type Spot = string;

export const ROWS = 7;
export const PLACES = (ROWS * (ROWS + 1)) / 2;
export const SUM = 13;
export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
const RANK_NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const rankName = (rank: number) => RANK_NAMES[rank];

/** A random number generator from a seed (mulberry32): the same seed, the same deal. */
export function random(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Row and place in the row of pyramid place n. */
export function rowOf(n: number): { row: number; col: number } {
    let row = 0;
    while (((row + 1) * (row + 2)) / 2 <= n) row++;
    return { row, col: n - (row * (row + 1)) / 2 };
}

export const placeOf = (row: number, col: number) => (row * (row + 1)) / 2 + col;

/** A shuffled deal: the first 28 cards make the pyramid, the other 24 the stock. */
export function deal(seed: number): Table {
    const next = random(seed);
    const cards: PCard[] = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ id: `${RANK_NAMES[i + 1]}${suit}`, rank: i + 1, suit })));
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return { pyramid: cards.slice(0, PLACES), stock: cards.slice(PLACES), waste: [], removed: [], passes: 0 };
}

/** A pyramid place is free when it has a card and neither card of the next row that lies on it is there. */
export function isFree(t: Table, n: number): boolean {
    if (!t.pyramid[n]) return false;
    const { row, col } = rowOf(n);
    if (row === ROWS - 1) return true;
    return !t.pyramid[placeOf(row + 1, col)] && !t.pyramid[placeOf(row + 1, col + 1)];
}

/** The card on a spot when it is free (null = none, or covered). */
export function freeCard(t: Table, spot: Spot): PCard | null {
    if (spot === 'waste') return t.waste[t.waste.length - 1] ?? null;
    if (spot[0] !== 'p') return null;
    const n = Number(spot.slice(1));
    return isFree(t, n) ? t.pyramid[n] : null;
}

/** Every free spot: the pyramid's free places and the waste. */
export function freeSpots(t: Table): Spot[] {
    const spots = t.pyramid.map((_, n) => `p${n}`).filter((s) => freeCard(t, s));
    return t.waste.length ? [...spots, 'waste'] : spots;
}

export function canRemove(t: Table, spots: Spot[]): boolean {
    if (spots.length === 1) return freeCard(t, spots[0])?.rank === SUM;
    if (spots.length !== 2 || spots[0] === spots[1]) return false;
    const a = freeCard(t, spots[0]);
    const b = freeCard(t, spots[1]);
    return !!a && !!b && a.rank + b.rank === SUM;
}

/** Takes one king or a pair of 13 (checked). */
export function remove(t: Table, spots: Spot[]): Table {
    const next: Table = { ...t, pyramid: [...t.pyramid], waste: [...t.waste], removed: [...t.removed] };
    for (const spot of spots) {
        if (spot === 'waste') next.removed.push(next.waste.pop()!);
        else {
            const n = Number(spot.slice(1));
            next.removed.push(next.pyramid[n]!);
            next.pyramid[n] = null;
        }
    }
    return next;
}

/** The stock can turn a card, or (passes left) take the waste back. */
export function canDraw(t: Table, maxPasses: number): boolean {
    return t.stock.length > 0 || (t.waste.length > 0 && t.passes < maxPasses);
}

/** One card from the stock onto the waste; an empty stock takes the waste back (a pass). */
export function draw(t: Table): { table: Table; recycled: boolean } {
    if (!t.stock.length) return { table: { ...t, stock: [...t.waste].reverse(), waste: [], passes: t.passes + 1 }, recycled: true };
    const stock = [...t.stock];
    return { table: { ...t, stock, waste: [...t.waste, stock.pop()!] }, recycled: false };
}

/** What to take now: a king, else a pair (a pyramid card first, so the pyramid opens), else null. */
export function findRemoval(t: Table): Spot[] | null {
    const spots = freeSpots(t);
    const king = spots.find((s) => freeCard(t, s)!.rank === SUM);
    if (king) return [king];
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) if (canRemove(t, [spots[i], spots[j]])) return [spots[i], spots[j]];
    return null;
}

/** A move to show: a removal, `draw` = turn the stock, null = nothing left. */
export function hint(t: Table, maxPasses: number): Spot[] | 'draw' | null {
    return findRemoval(t) ?? (canDraw(t, maxPasses) ? 'draw' : null);
}

export function won(t: Table): boolean {
    return t.pyramid.every((c) => !c);
}

/**
 * Nothing can be taken now, and turning the stock cannot help either: it is done, or none of its cards (nor the
 * waste's) is a king or makes 13 with a free pyramid card (only one waste card is free at a time, and drawing
 * does not change the pyramid – so with an endless stock this is the end too).
 */
export function stuck(t: Table, maxPasses: number): boolean {
    if (won(t) || findRemoval(t)) return false;
    if (!canDraw(t, maxPasses)) return true;
    const free = t.pyramid.filter((c, n): c is PCard => !!c && isFree(t, n));
    const pool = t.passes < maxPasses ? [...t.stock, ...t.waste] : t.stock;
    return !pool.some((c) => c.rank === SUM || free.some((f) => f.rank + c.rank === SUM));
}

/** Cards still in the pyramid. */
export const left = (t: Table) => t.pyramid.filter((c) => c).length;
