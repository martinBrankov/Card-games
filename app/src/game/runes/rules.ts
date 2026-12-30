import type { RuneCard, RuneColor, RuneSeat, RuneSymbol } from './types';

/** Colours in the order of their codes I – IV. */
export const RUNE_COLORS: readonly RuneColor[] = ['amber', 'teal', 'iris', 'rose'];
/** Symbols with two copies per colour. */
export const NORMAL_SYMBOLS: readonly RuneSymbol[] = ['sun', 'moon', 'star', 'wave'];
/** Symbols with one card per colour. */
export const SPECIAL_SYMBOLS: readonly RuneSymbol[] = ['seal', 'echo'];
export const SEATS: readonly RuneSeat[] = [0, 1, 2, 3];
export const HUMAN: RuneSeat = 0;
export const HAND_SIZE = 5;
export const DECK_SIZE = 40;
/** Code of a colour: I – IV. */
export function colorCode(color: RuneColor): string {
    return ['I', 'II', 'III', 'IV'][RUNE_COLORS.indexOf(color)] ?? '';
}

/** Name of the picture of a card: „amber-sun“. */
export function faceOf(card: Pick<RuneCard, 'color' | 'symbol'>): string {
    return `${card.color}-${card.symbol}`;
}

export function isNormal(card: RuneCard): boolean {
    return NORMAL_SYMBOLS.includes(card.symbol);
}

/** The 40 cards: per colour two of each normal symbol, one „Печат“ and one „Ехо“. Ids are unique. */
export function newDeck(): RuneCard[] {
    const cards: RuneCard[] = [];
    for (const color of RUNE_COLORS) {
        for (const symbol of NORMAL_SYMBOLS) for (const n of [1, 2]) cards.push({ id: `${color}-${symbol}-${n}`, color, symbol });
        for (const symbol of SPECIAL_SYMBOLS) cards.push({ id: `${color}-${symbol}`, color, symbol });
    }
    return cards;
}

/** Fisher–Yates with the given random source (a copy; the input stays as it is). */
export function shuffleCards<T>(cards: readonly T[], random: () => number): T[] {
    const out = [...cards];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.min(i, Math.floor(random() * (i + 1)));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** The next seat clockwise where somebody sits. */
export function nextSeat(seat: RuneSeat, empty: readonly boolean[] = []): RuneSeat {
    let next = seat;
    do next = ((next + 1) % SEATS.length) as RuneSeat;
    while (empty[next]);
    return next;
}

/** Rules of a single move: may `card` go on `top`? */
export function matches(card: RuneCard, top: RuneCard, seal: RuneColor | null, echo: RuneColor | null): boolean {
    if (echo) return isNormal(card) && card.color === echo;
    if (seal) return card.color === seal;
    return card.color === top.color || card.symbol === top.symbol;
}

/** Index of the first normal card (the start card of a round); -1 if there is none. */
export function firstNormal(cards: readonly RuneCard[]): number {
    return cards.findIndex(isNormal);
}
