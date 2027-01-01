/**
 * „Паяк“ – the rules as pure functions: two decks (104 cards) in ten columns and a stock of five deals of ten.
 * A card lies on one a rank higher of any suit; only a run of one suit moves together; a full run K → A of one
 * suit leaves the table. Nothing here changes its input.
 */
import { wayOn } from '../puzzle-kit/deadEnd';

export type Suit = 'S' | 'H' | 'D' | 'C';

export interface SCard {
    /** Unique among the 104 („3:7H“ = the fourth 7♥ set's card). */
    id: string;
    /** 1 = A … 13 = K. */
    rank: number;
    suit: Suit;
    up: boolean;
}

export interface Table {
    /** Face down, dealt ten at a time from its end. */
    stock: SCard[];
    columns: SCard[][];
    /** The runs taken off, K → A each. */
    done: SCard[][];
}

export interface Move {
    /** Column numbers 0 … 9. */
    from: number;
    index: number;
    to: number;
}

/** How many suits the 104 cards have: one (all spades), two (spades and hearts) or four. */
export type SuitCount = 1 | 2 | 4;

export const COLUMNS = 10;
export const DEAL = 10;
export const RUNS = 8;
export const KING = 13;
const RANK_NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS_OF: Record<SuitCount, Suit[]> = { 1: ['S'], 2: ['S', 'H'], 4: ['S', 'H', 'D', 'C'] };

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

/** The 104 cards: eight sets of 13, of the suits the level has. */
export function cardsFor(suits: SuitCount): SCard[] {
    const list = SUITS_OF[suits];
    return Array.from({ length: RUNS }, (_, set) => list[set % list.length]).flatMap((suit, set) =>
        Array.from({ length: 13 }, (_, i) => ({ id: `${set}:${RANK_NAMES[i + 1]}${suit}`, rank: i + 1, suit, up: false })),
    );
}

/** A shuffled deal: six cards in each of the first four columns, five in the others, the last ones up; 50 in the stock. */
export function deal(seed: number, suits: SuitCount): Table {
    const next = random(seed);
    const cards = cardsFor(suits);
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    const columns: SCard[][] = [];
    let k = 0;
    for (let c = 0; c < COLUMNS; c++) {
        const n = c < 4 ? 6 : 5;
        columns.push(cards.slice(k, k + n).map((card, i) => ({ ...card, up: i === n - 1 })));
        k += n;
    }
    return { stock: cards.slice(k), columns, done: [] };
}

const top = (pile: SCard[]) => pile[pile.length - 1];

/** The cards picked at `index` of a column: face up and one suit, each one lower than the one under it (null = they do not move). */
export function movable(t: Table, from: number, index: number): SCard[] | null {
    const col = t.columns[from];
    if (!col || index < 0 || index >= col.length || !col[index].up) return null;
    const run = col.slice(index);
    for (let i = 1; i < run.length; i++) if (run[i].suit !== run[0].suit || run[i].rank !== run[i - 1].rank - 1) return null;
    return run;
}

export function canMove(t: Table, m: Move): boolean {
    if (m.from === m.to || m.to < 0 || m.to >= COLUMNS) return false;
    const cards = movable(t, m.from, m.index);
    if (!cards) return false;
    const onto = top(t.columns[m.to]);
    return !onto || (onto.up && onto.rank === cards[0].rank + 1);
}

function copy(t: Table): Table {
    return { stock: [...t.stock], columns: t.columns.map((c) => [...c]), done: [...t.done] };
}

/** A column's top card turns up when it is face down. */
function turnTop(col: SCard[]): boolean {
    const last = top(col);
    if (!last || last.up) return false;
    col[col.length - 1] = { ...last, up: true };
    return true;
}

/** A full run K → A of one suit on top of a column leaves it (the card under it turns up). */
function takeRun(t: Table, c: number): boolean {
    const col = t.columns[c];
    if (col.length < 13) return false;
    const run = col.slice(-13);
    if (!run.every((card, i) => card.up && card.suit === run[0].suit && card.rank === KING - i)) return false;
    t.columns[c] = col.slice(0, -13);
    t.done = [...t.done, run];
    turnTop(t.columns[c]);
    return true;
}

export interface Result {
    table: Table;
    /** Cards that turned up. */
    flipped: number;
    /** Runs taken off. */
    runs: number;
}

/** Makes a (checked) move: the column's new top turns up; a run completed on the target leaves the table. */
export function applyMove(t: Table, m: Move): Result {
    const next = copy(t);
    const from = next.columns[m.from];
    const cards = from.slice(m.index);
    next.columns[m.from] = from.slice(0, m.index);
    const flipped = turnTop(next.columns[m.from]) ? 1 : 0;
    next.columns[m.to] = [...next.columns[m.to], ...cards];
    const runs = takeRun(next, m.to) ? 1 : 0;
    return { table: next, flipped, runs };
}

/** A deal from the stock needs ten cards there and no empty column. */
export function canDeal(t: Table): boolean {
    return t.stock.length >= DEAL && t.columns.every((c) => c.length > 0);
}

/** Ten cards from the stock, one face up on each column; runs completed by them leave. */
export function dealRow(t: Table): Result {
    const next = copy(t);
    for (let c = 0; c < COLUMNS; c++) next.columns[c] = [...next.columns[c], { ...next.stock.pop()!, up: true }];
    let runs = 0;
    for (let c = 0; c < COLUMNS; c++) if (takeRun(next, c)) runs++;
    return { table: next, flipped: 0, runs };
}

/** The card under a run already holds it well: one higher, the same suit, face up (moving it off gains nothing). */
function restsWell(col: SCard[], index: number): boolean {
    const under = col[index - 1];
    return !!under && under.up && under.rank === col[index].rank + 1 && under.suit === col[index].suit;
}

/** Every move of a whole movable run from its lowest possible card (the longest run on each column). */
function runMoves(t: Table): Move[] {
    const moves: Move[] = [];
    for (let from = 0; from < COLUMNS; from++) {
        const col = t.columns[from];
        if (!col.length) continue;
        let index = col.length - 1;
        while (index > 0 && movable(t, from, index - 1)) index--;
        for (let to = 0; to < COLUMNS; to++) if (canMove(t, { from, index, to })) moves.push({ from, index, to });
    }
    return moves;
}

/** How good a move is for the hint (higher = better; ≤ 0 = not worth showing). */
function worth(t: Table, m: Move): number {
    const col = t.columns[m.from];
    const onto = top(t.columns[m.to]);
    const sameSuit = !!onto && onto.suit === col[m.index].suit;
    const uncovers = m.index > 0 && !col[m.index - 1].up;
    const empties = m.index === 0;
    if (restsWell(col, m.index)) return 0;
    // into an empty column: worth it to turn a card up; to free a face-up card under it a little
    if (!onto) return empties ? 0 : uncovers ? 3 : 0.5;
    return (uncovers ? 4 : 0) + (empties ? 3 : 0) + (sameSuit ? 2 : 0) + 1;
}

/** The moves worth making, best first (by `worth`; a plain move onto another suit = 1, into an empty column to free a card = ½). */
export function hintMoves(t: Table): Move[] {
    return runMoves(t)
        .map((m) => ({ m, w: worth(t, m) }))
        .filter((x) => x.w > 0)
        .sort((a, b) => b.w - a.w)
        .map((x) => x.m);
}

/**
 * A move to show: a good one (it turns a card up, empties a column or joins a suit), else `deal` while the stock
 * can, else a plain one, else filling an empty column so the stock can deal; null = nothing left.
 */
export function hint(t: Table): Move | 'deal' | null {
    const moves = hintMoves(t);
    if (moves.length && worth(t, moves[0]) > 1) return moves[0];
    if (canDeal(t)) return 'deal';
    if (moves.length) return moves[0];
    return t.stock.length ? fillEmpty(t) : null;
}

/** The stock waits for an empty column to be filled: a top card that breaks no run of its suit goes there. */
function fillEmpty(t: Table): Move | null {
    const to = t.columns.findIndex((c) => !c.length);
    if (to < 0) return null;
    let best: Move | null = null;
    for (let from = 0; from < COLUMNS; from++) {
        const col = t.columns[from];
        if (col.length < 2) continue;
        const index = col.length - 1;
        if (!restsWell(col, index)) return { from, index, to };
        best ??= { from, index, to };
    }
    return best;
}

/** Where a tapped card goes: onto one a rank higher of its suit, else of any suit, else an empty column. */
export function bestTarget(t: Table, from: number, index: number): number | null {
    const cards = movable(t, from, index);
    if (!cards) return null;
    const fits = Array.from({ length: COLUMNS }, (_, to) => to).filter((to) => canMove(t, { from, index, to }));
    const same = fits.find((to) => t.columns[to].length && top(t.columns[to]).suit === cards[0].suit);
    if (same !== undefined) return same;
    const any = fits.find((to) => t.columns[to].length);
    if (any !== undefined) return any;
    return index === 0 ? null : (fits[0] ?? null);
}

export function won(t: Table): boolean {
    return t.done.length === RUNS;
}

/** Points: 500 at the start, −1 a move (a deal too), +100 a run taken off. */
export const START_POINTS = 500;
export const RUN_POINTS = 100;

/** Every move there is, and a deal from the stock. */
function* ways(t: Table): Generator<{ move: Move | 'deal'; table: Table }> {
    for (let from = 0; from < COLUMNS; from++) {
        for (let index = t.columns[from].length - 1; index >= 0 && movable(t, from, index); index--) {
            let empty = false;
            for (let to = 0; to < COLUMNS; to++) {
                const move = { from, index, to };
                if (!canMove(t, move)) continue;
                if (!t.columns[to].length) {
                    // one empty column is as good as another, and a whole column gains nothing there
                    if (empty || index === 0) continue;
                    empty = true;
                }
                yield { move, table: applyMove(t, move).table };
            }
        }
    }
    if (canDeal(t)) yield { move: 'deal', table: dealRow(t).table };
}

/** The first move of a way on (a card turned up, a run taken off, a deal), `dead` = there is none any more, null = not known. */
export function goOn(t: Table): { move: Move | 'deal' } | 'dead' | null {
    const closed = (table: Table) => table.columns.reduce((n, col) => n + col.filter((c) => !c.up).length, 0);
    const down = closed(t);
    return wayOn(t, {
        moves: ways,
        gains: (table) => table.stock.length < t.stock.length || table.done.length > t.done.length || closed(table) < down,
        key: (table) => table.columns.map((col) => col.map((c) => c.rank + c.suit).join()).sort().join('|'),
    }, 1000);
}
