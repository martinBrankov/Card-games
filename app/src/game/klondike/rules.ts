/**
 * „Клондайк“ – the rules as pure functions over a table: the stock, the waste, four foundations (A → K of a suit)
 * and seven columns (down by one, red on black). Nothing here changes its input.
 */
import { wayOn } from '../puzzle-kit/deadEnd';

export type Suit = 'S' | 'H' | 'D' | 'C';

export interface KCard {
    /** „7H“ – unique in one deck. */
    id: string;
    /** 1 = A … 11 = J, 12 = Q, 13 = K. */
    rank: number;
    suit: Suit;
    up: boolean;
}

export interface Table {
    /** Face down; its last card is on top. */
    stock: KCard[];
    /** Face up; its last card is on top (the one that can be played). */
    waste: KCard[];
    foundations: KCard[][];
    tableau: KCard[][];
}

/** `stock`, `waste`, `f0`…`f3`, `t0`…`t6`. */
export type PileId = string;

export interface Move {
    from: PileId;
    index: number;
    to: PileId;
}

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const COLUMNS = 7;
export const KING = 13;
const RANK_NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const rankName = (rank: number) => RANK_NAMES[rank];
export const isRed = (suit: Suit) => suit === 'H' || suit === 'D';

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

/** The 52 cards, face down, in order. */
export function fullDeck(): KCard[] {
    return SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ id: `${RANK_NAMES[i + 1]}${suit}`, rank: i + 1, suit, up: false })));
}

/** A shuffled deal: column i gets i + 1 cards, its last one face up; the other 24 are the stock. */
export function deal(seed: number): Table {
    const next = random(seed);
    const cards = fullDeck();
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    const tableau: KCard[][] = [];
    let k = 0;
    for (let c = 0; c < COLUMNS; c++) {
        tableau.push(cards.slice(k, k + c + 1).map((card, i) => ({ ...card, up: i === c })));
        k += c + 1;
    }
    return { stock: cards.slice(k), waste: [], foundations: [[], [], [], []], tableau };
}

export function pileOf(t: Table, id: PileId): KCard[] {
    if (id === 'stock') return t.stock;
    if (id === 'waste') return t.waste;
    const n = Number(id.slice(1));
    if (id[0] === 'f') return t.foundations[n] ?? [];
    if (id[0] === 't') return t.tableau[n] ?? [];
    return [];
}

const top = (pile: KCard[]) => pile[pile.length - 1];

/** A card may lie on another in a column: one lower, the other colour; an empty column takes a king. */
export function canStack(card: KCard, onto: KCard | undefined): boolean {
    if (!onto) return card.rank === KING;
    return onto.up && onto.rank === card.rank + 1 && isRed(onto.suit) !== isRed(card.suit);
}

/** A card may go on a foundation: an ace on an empty one, else the next of the same suit. */
export function canFound(card: KCard, pile: KCard[]): boolean {
    const last = top(pile);
    return last ? last.suit === card.suit && last.rank + 1 === card.rank : card.rank === 1;
}

/** The cards that would move when picked at `index` of a pile (null = none can): the top of the waste / a foundation, a run of a column. */
export function movable(t: Table, from: PileId, index: number): KCard[] | null {
    const pile = pileOf(t, from);
    if (index < 0 || index >= pile.length) return null;
    if (from === 'stock') return null;
    if (from === 'waste' || from[0] === 'f') return index === pile.length - 1 ? [pile[index]] : null;
    const run = pile.slice(index);
    if (!run[0].up) return null;
    for (let i = 1; i < run.length; i++) if (!canStack(run[i], run[i - 1])) return null;
    return run;
}

export function canMove(t: Table, m: Move): boolean {
    if (m.from === m.to) return false;
    const cards = movable(t, m.from, m.index);
    if (!cards) return false;
    if (m.to[0] === 'f') return cards.length === 1 && canFound(cards[0], pileOf(t, m.to));
    if (m.to[0] === 't') return canStack(cards[0], top(pileOf(t, m.to)));
    return false;
}

function copy(t: Table): Table {
    return { stock: [...t.stock], waste: [...t.waste], foundations: t.foundations.map((p) => [...p]), tableau: t.tableau.map((p) => [...p]) };
}

function setPile(t: Table, id: PileId, cards: KCard[]): void {
    if (id === 'stock') t.stock = cards;
    else if (id === 'waste') t.waste = cards;
    else if (id[0] === 'f') t.foundations[Number(id.slice(1))] = cards;
    else t.tableau[Number(id.slice(1))] = cards;
}

/** Makes a (checked) move; a column's new top card turns face up (`flipped`). */
export function applyMove(t: Table, m: Move): { table: Table; flipped: boolean } {
    const next = copy(t);
    const from = pileOf(next, m.from);
    const cards = from.slice(m.index);
    const rest = from.slice(0, m.index);
    let flipped = false;
    const last = top(rest);
    if (m.from[0] === 't' && last && !last.up) {
        rest[rest.length - 1] = { ...last, up: true };
        flipped = true;
    }
    setPile(next, m.from, rest);
    setPile(next, m.to, [...pileOf(next, m.to), ...cards]);
    return { table: next, flipped };
}

/** Turns `count` cards from the stock onto the waste (the last one turned on top); an empty stock takes the waste back. */
export function draw(t: Table, count: number): { table: Table; recycled: boolean } {
    const next = copy(t);
    if (!next.stock.length) {
        next.stock = [...next.waste].reverse().map((c) => ({ ...c, up: false }));
        next.waste = [];
        return { table: next, recycled: true };
    }
    for (let i = 0; i < count && next.stock.length; i++) next.waste.push({ ...next.stock.pop()!, up: true });
    return { table: next, recycled: false };
}

const tableauIds = () => Array.from({ length: COLUMNS }, (_, i) => `t${i}`);
const foundationIds = () => ['f0', 'f1', 'f2', 'f3'];

/** Where a tapped card goes: a foundation first, then a column where it fits (a non-empty one first). */
export function bestTarget(t: Table, from: PileId, index: number): PileId | null {
    const cards = movable(t, from, index);
    if (!cards) return null;
    if (cards.length === 1 && from[0] !== 'f') {
        const f = foundationIds().find((id) => canFound(cards[0], pileOf(t, id)));
        if (f) return f;
    }
    const columns = tableauIds().filter((id) => id !== from && canStack(cards[0], top(pileOf(t, id))));
    const full = columns.find((id) => pileOf(t, id).length > 0);
    if (full) return full;
    // a king that already starts its column gains nothing in another empty one
    if (from[0] === 't' && index === 0) return null;
    return columns[0] ?? null;
}

/**
 * A useful move to show: to a foundation, a column move that turns a card over or empties a column for a king, the
 * waste onto a column; `draw` = none of those, turn the stock. null = nothing left at all.
 */
export function hint(t: Table): Move | 'draw' | null {
    for (const from of ['waste', ...tableauIds()]) {
        const pile = pileOf(t, from);
        if (!pile.length) continue;
        const to = foundationIds().find((id) => canFound(top(pile), pileOf(t, id)));
        if (to && pile.length && top(pile).up) return { from, index: pile.length - 1, to };
    }
    for (const from of tableauIds()) {
        const pile = pileOf(t, from);
        const first = pile.findIndex((c) => c.up);
        if (first < 0) continue;
        // moving the whole face-up run only helps if it uncovers a card (or is not a king already at the bottom)
        if (first === 0 && pile[0].rank === KING) continue;
        for (const to of tableauIds()) {
            if (to === from) continue;
            if (canMove(t, { from, index: first, to })) {
                if (first === 0 && !pileOf(t, to).length) continue;
                return { from, index: first, to };
            }
        }
    }
    if (t.waste.length) {
        for (const to of tableauIds()) if (canMove(t, { from: 'waste', index: t.waste.length - 1, to })) return { from: 'waste', index: t.waste.length - 1, to };
    }
    return t.stock.length || t.waste.length ? 'draw' : null;
}

export function won(t: Table): boolean {
    return t.foundations.every((f) => f.length === 13);
}

/** Everything is face up and the stock and the waste are empty: the rest goes up by itself. */
export function finishable(t: Table): boolean {
    return !won(t) && !t.stock.length && !t.waste.length && t.tableau.every((col) => col.every((c) => c.up));
}

/** The next card to put on a foundation while finishing: the lowest one that can go. */
export function finishMove(t: Table): Move | null {
    let best: Move | null = null;
    let rank = 99;
    for (const from of ['waste', ...tableauIds()]) {
        const pile = pileOf(t, from);
        const card = top(pile);
        if (!card?.up || card.rank >= rank) continue;
        const to = foundationIds().find((id) => canFound(card, pileOf(t, id)));
        if (to) {
            best = { from, index: pile.length - 1, to };
            rank = card.rank;
        }
    }
    return best;
}

/** Points of a move (the usual scoring): to a foundation 10, waste → column 5, a card turned 5, back off a foundation −15. */
export function movePoints(m: Move, flipped: boolean): number {
    let points = 0;
    if (m.to[0] === 'f') points += 10;
    if (m.from === 'waste' && m.to[0] === 't') points += 5;
    if (m.from[0] === 'f' && m.to[0] === 't') points -= 15;
    if (flipped) points += 5;
    return points;
}

/** Turning the waste back costs this when drawing one card at a time. */
export const RECYCLE_COST = 100;

/** Cards that do not lie open on the table yet, and those on the foundations: a move that changes either is a step forward. */
const closed = (t: Table) => t.tableau.reduce((n, col) => n + col.filter((c) => !c.up).length, 0);
const waiting = (t: Table) => t.stock.length + t.waste.length;
const founded = (t: Table) => t.foundations.reduce((n, f) => n + f.length, 0);

/** Every move there is, the stock last. */
function* ways(t: Table, count: number): Generator<{ move: Move | 'draw'; table: Table }> {
    for (const from of ['waste', ...tableauIds(), ...foundationIds()]) {
        const pile = pileOf(t, from);
        for (let index = from[0] === 't' ? Math.max(0, pile.findIndex((c) => c.up)) : pile.length - 1; index >= 0 && index < pile.length; index++) {
            let empty = false;
            for (const to of [...(from[0] === 'f' ? [] : foundationIds()), ...tableauIds()]) {
                const move = { from, index, to };
                if (!canMove(t, move)) continue;
                if (to[0] === 't' && !pileOf(t, to).length) {
                    // one empty column is as good as another, and a whole column gains nothing there
                    if (empty || (from[0] === 't' && index === 0)) continue;
                    empty = true;
                }
                yield { move, table: applyMove(t, move).table };
            }
        }
    }
    if (waiting(t)) yield { move: 'draw', table: draw(t, count).table };
}

/** The first move of a way on, `dead` = nothing leads anywhere any more, null = not known (`count`: cards a draw turns). */
export function goOn(t: Table, count: number): { move: Move | 'draw' } | 'dead' | null {
    const [down, left, up] = [closed(t), waiting(t), founded(t)];
    return wayOn(t, {
        moves: (table) => ways(table, count),
        gains: (table) => closed(table) < down || waiting(table) < left || founded(table) > up,
        key: (table) => [table.waste.length, table.foundations.map((f) => f.length).join(), table.tableau.map((col) => col.map((c) => c.id).join()).sort().join('|')].join('/'),
    }, 1500);
}
