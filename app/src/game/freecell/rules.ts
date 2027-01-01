/**
 * „Свободна клетка“ – the rules as pure functions: all 52 cards face up in eight columns, up to four free cells
 * (one card each) and four foundations (A → K of a suit). Columns go down by one in alternating colours; an empty
 * column takes any card. Several cards move at once only as far as the free cells and empty columns allow.
 * Nothing here changes its input.
 */
import { wayOn } from '../puzzle-kit/deadEnd';

export type Suit = 'S' | 'H' | 'D' | 'C';

export interface FCard {
    /** „7H“. */
    id: string;
    /** 1 = A … 13 = K. */
    rank: number;
    suit: Suit;
}

export interface Table {
    /** The free cells (as many as the level has); null = empty. */
    cells: (FCard | null)[];
    foundations: FCard[][];
    columns: FCard[][];
}

/** `x0`…`x3` cells, `f0`…`f3` foundations, `t0`…`t7` columns. */
export type PileId = string;

export interface Move {
    from: PileId;
    index: number;
    to: PileId;
}

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const COLUMNS = 8;
export const KING = 13;
const RANK_NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const rankName = (rank: number) => RANK_NAMES[rank];
export const isRed = (suit: Suit) => suit === 'H' || suit === 'D';

/** A random number generator from a seed (mulberry32): the same seed (the deal's number), the same deal. */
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

/** A shuffled deal: seven cards in each of the first four columns, six in the others, all face up. */
export function deal(seed: number, cells: number): Table {
    const next = random(seed);
    const cards: FCard[] = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ id: `${RANK_NAMES[i + 1]}${suit}`, rank: i + 1, suit })));
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    const columns: FCard[][] = Array.from({ length: COLUMNS }, () => []);
    cards.forEach((card, i) => columns[i % COLUMNS].push(card));
    return { cells: Array.from({ length: cells }, () => null), foundations: [[], [], [], []], columns };
}

const top = <T>(pile: T[]) => pile[pile.length - 1];
const kind = (id: PileId) => id[0];
const num = (id: PileId) => Number(id.slice(1));

/** A card may lie on another in a column: one lower, the other colour; an empty column takes any card. */
export function canStack(card: FCard, onto: FCard | undefined): boolean {
    return !onto || (onto.rank === card.rank + 1 && isRed(onto.suit) !== isRed(card.suit));
}

/** A card may go on a foundation: an ace on an empty one, else the next of the same suit. */
export function canFound(card: FCard, pile: FCard[]): boolean {
    const last = top(pile);
    return last ? last.suit === card.suit && last.rank + 1 === card.rank : card.rank === 1;
}

/** How many cards can move together (through the free cells and the empty columns): (cells + 1) × 2^columns. */
export function maxMove(t: Table, toEmpty: boolean): number {
    const free = t.cells.filter((c) => !c).length;
    const empty = t.columns.filter((c) => !c.length).length - (toEmpty ? 1 : 0);
    return (free + 1) * 2 ** Math.max(0, empty);
}

/** The cards picked at `index` of a pile: a cell's card, a column's run from there (null = they do not move). */
export function movable(t: Table, from: PileId, index: number): FCard[] | null {
    if (kind(from) === 'x') {
        const card = t.cells[num(from)];
        return card && index === 0 ? [card] : null;
    }
    if (kind(from) !== 't') return null;
    const col = t.columns[num(from)];
    if (!col || index < 0 || index >= col.length) return null;
    const run = col.slice(index);
    for (let i = 1; i < run.length; i++) if (!canStack(run[i], run[i - 1])) return null;
    return run;
}

export function canMove(t: Table, m: Move): boolean {
    if (m.from === m.to) return false;
    const cards = movable(t, m.from, m.index);
    if (!cards) return false;
    if (kind(m.to) === 'f') return cards.length === 1 && canFound(cards[0], t.foundations[num(m.to)] ?? []);
    if (kind(m.to) === 'x') return cards.length === 1 && num(m.to) < t.cells.length && !t.cells[num(m.to)];
    if (kind(m.to) === 't') {
        const col = t.columns[num(m.to)];
        return !!col && cards.length <= maxMove(t, !col.length) && canStack(cards[0], top(col));
    }
    return false;
}

function copy(t: Table): Table {
    return { cells: [...t.cells], foundations: t.foundations.map((p) => [...p]), columns: t.columns.map((p) => [...p]) };
}

/** Makes a (checked) move. */
export function applyMove(t: Table, m: Move): Table {
    const next = copy(t);
    let cards: FCard[];
    if (kind(m.from) === 'x') {
        cards = [next.cells[num(m.from)]!];
        next.cells[num(m.from)] = null;
    } else {
        const col = next.columns[num(m.from)];
        cards = col.slice(m.index);
        next.columns[num(m.from)] = col.slice(0, m.index);
    }
    if (kind(m.to) === 'x') next.cells[num(m.to)] = cards[0];
    else if (kind(m.to) === 'f') next.foundations[num(m.to)] = [...next.foundations[num(m.to)], ...cards];
    else next.columns[num(m.to)] = [...next.columns[num(m.to)], ...cards];
    return next;
}

const cellIds = (t: Table) => t.cells.map((_, i) => `x${i}`);
const columnIds = () => Array.from({ length: COLUMNS }, (_, i) => `t${i}`);
const foundationIds = () => ['f0', 'f1', 'f2', 'f3'];

/** The rank reached on a suit's foundation (0 = none yet). */
function reached(t: Table, suit: Suit): number {
    const f = t.foundations.find((p) => p[0]?.suit === suit);
    return f ? f.length : 0;
}

/** A card no column will need any more: an ace or a two, or both foundations of the other colour are at least one below it. */
export function safeUp(t: Table, card: FCard): boolean {
    if (card.rank <= 2) return true;
    const others = SUITS.filter((s) => isRed(s) !== isRed(card.suit));
    return others.every((s) => reached(t, s) >= card.rank - 1);
}

/** The tops of the cells and columns that go up by themselves (safe ones), one after the other. */
export function autoUp(t: Table): { table: Table; moves: Move[] } {
    let table = t;
    const moves: Move[] = [];
    for (let guard = 0; guard < 52; guard++) {
        const m = [...cellIds(table), ...columnIds()]
            .map((from) => {
                const pile = kind(from) === 'x' ? (table.cells[num(from)] ? [table.cells[num(from)]!] : []) : table.columns[num(from)];
                const card = top(pile);
                if (!card || !safeUp(table, card)) return null;
                const to = foundationIds().find((id) => canFound(card, table.foundations[num(id)]));
                return to ? { from, index: kind(from) === 'x' ? 0 : pile.length - 1, to } : null;
            })
            .find((x): x is Move => !!x);
        if (!m) break;
        moves.push(m);
        table = applyMove(table, m);
    }
    return { table, moves };
}

/** Where a tapped card goes: a foundation, a column it builds on, an empty column (a run or a cell's card), a free cell. */
export function bestTarget(t: Table, from: PileId, index: number): PileId | null {
    const cards = movable(t, from, index);
    if (!cards) return null;
    if (cards.length === 1) {
        const f = foundationIds().find((id) => canMove(t, { from, index, to: id }));
        if (f) return f;
    }
    const fits = columnIds().filter((id) => id !== from && canMove(t, { from, index, to: id }));
    const built = fits.find((id) => t.columns[num(id)].length > 0);
    if (built) return built;
    const emptyCol = fits[0];
    // a whole column into another empty one gains nothing
    if (emptyCol && !(kind(from) === 't' && index === 0)) return emptyCol;
    if (cards.length === 1 && kind(from) === 't') return cellIds(t).find((id) => canMove(t, { from, index, to: id })) ?? null;
    return null;
}

/** The longest run on top of a column, from where it starts. */
function runStart(t: Table, c: number): number {
    const col = t.columns[c];
    let i = col.length - 1;
    while (i > 0 && canStack(col[i], col[i - 1])) i--;
    return i;
}

/** How deep the next card some foundation needs lies in a column (cards over it); -1 = none there. */
function neededDepth(t: Table, c: number): number {
    const col = t.columns[c];
    for (let i = col.length - 1; i >= 0; i--) if (col[i].rank === reached(t, col[i].suit) + 1) return col.length - 1 - i;
    return -1;
}

/** How good a move is for the hint (higher = better; 0 = not worth showing). */
function worth(t: Table, m: Move): number {
    if (kind(m.to) === 'f') return 10;
    if (kind(m.from) === 'x' && kind(m.to) === 't') return t.columns[num(m.to)].length ? 7 : 2;
    if (kind(m.from) === 't' && kind(m.to) === 't') {
        const col = t.columns[num(m.from)];
        const onto = t.columns[num(m.to)];
        if (m.index > 0 && canStack(col[m.index], col[m.index - 1])) return 0; // it lies well already
        if (!onto.length) return m.index === 0 ? 0 : 3;
        if (m.index === 0) return 6; // empties a column
        // uncovers a card that can go up next; digs towards one
        const under = col[m.index - 1];
        const next = foundationIds().some((id) => canFound(under, t.foundations[num(id)]));
        return next ? 8 : neededDepth(t, num(m.from)) > 0 ? 5 : 4;
    }
    if (kind(m.to) === 'x') {
        // a card into a cell when the one under it can go up then, or to dig out a needed card the cells can hold
        const col = t.columns[num(m.from)];
        const under = col[m.index - 1];
        if (under && foundationIds().some((id) => canFound(under, t.foundations[num(id)]))) return 5;
        const depth = neededDepth(t, num(m.from));
        const free = t.cells.filter((c) => !c).length;
        return depth > 0 && depth <= free ? 2 : 0;
    }
    return 0;
}

/** Every move there is. */
function allMoves(t: Table): Move[] {
    const moves: Move[] = [];
    const targets = [...foundationIds(), ...columnIds(), ...cellIds(t)];
    const sources: { from: PileId; index: number }[] = [
        ...cellIds(t).filter((id) => t.cells[num(id)]).map((from) => ({ from, index: 0 })),
        ...columnIds().flatMap((from) => {
            const c = num(from);
            const col = t.columns[c];
            if (!col.length) return [];
            const start = runStart(t, c);
            return Array.from({ length: col.length - start }, (_, k) => ({ from, index: start + k }));
        }),
    ];
    for (const { from, index } of sources) for (const to of targets) if (canMove(t, { from, index, to })) moves.push({ from, index, to });
    return moves;
}

/** Every move worth making, best first. */
export function hintMoves(t: Table): Move[] {
    return allMoves(t)
        .map((m) => ({ m, w: worth(t, m) }))
        .filter((x) => x.w > 0)
        .sort((a, b) => b.w - a.w)
        .map((x) => x.m);
}

export function hint(t: Table): Move | null {
    return hintMoves(t)[0] ?? null;
}

export function won(t: Table): boolean {
    return t.foundations.every((f) => f.length === 13);
}

/** The first move of a way to one more card on the foundations, `dead` = there is none any more, null = not known. */
export function goOn(t: Table): { move: Move } | 'dead' | null {
    const founded = (table: Table) => table.foundations.reduce((n, f) => n + f.length, 0);
    const up = founded(t);
    return wayOn(t, {
        *moves(table) {
            let empty = '';
            for (const move of allMoves(table)) {
                // one empty place is as good as another, and a whole column gains nothing in one
                if ((kind(move.to) === 't' && !table.columns[num(move.to)].length) || kind(move.to) === 'x') {
                    if (kind(move.to) === 't' && kind(move.from) === 't' && move.index === 0) continue;
                    if (kind(move.to) === 'x' && kind(move.from) === 'x') continue;
                    const place = `${move.from}:${move.index}:${kind(move.to)}`;
                    if (place === empty) continue;
                    empty = place;
                }
                yield { move, table: applyMove(table, move) };
            }
        },
        gains: (table) => founded(table) > up,
        key: (table) => [table.cells.map((c) => c?.id ?? '').sort().join(), ...table.columns.map((col) => col.map((c) => c.id).join()).sort()].join('|'),
    }, 400);
}
