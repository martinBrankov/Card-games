/** „Бинго“ (75 balls): the cards, the lines, the race to the first bingo and what it pays. Pure. */

export const BALLS = 75;
/** The draw stops after this many balls: no bingo by then = no win. */
export const MAX_BALLS = 36;
export const LETTERS = ['Б', 'И', 'Н', 'Г', 'О'];

/** A card: 25 numbers row by row, 0 in the middle (the free cell); column c holds 15c+1 … 15c+15. */
export type BingoCard = number[];

/** Every line of a card (rows, columns, the two diagonals) as cell indexes. */
export const LINES: readonly (readonly number[])[] = [
    ...Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => r * 5 + c)),
    ...Array.from({ length: 5 }, (_, c) => Array.from({ length: 5 }, (_, r) => r * 5 + c)),
    [0, 6, 12, 18, 24],
    [4, 8, 12, 16, 20],
];

/**
 * What a bingo pays (× the bet of the card) by how many balls it took – the sooner, the more. One table
 * per number of cards (with more cards a bingo comes sooner): each returns ≈ 96 % (measured over
 * 600 000 simulated rounds).
 */
export const PRIZES: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
    2: [[12, 150], [15, 40], [18, 15], [21, 7], [24, 3.5], [27, 2], [30, 1.4], [33, 0.8], [36, 0.4]],
    4: [[12, 150], [15, 40], [18, 15], [21, 8], [24, 4], [27, 2.5], [30, 1.5], [33, 1], [36, 0.5]],
};

/** The prize of a bingo on ball `count` with `cards` cards (0 = too late). */
export function prize(cards: number, count: number): number {
    return (PRIZES[cards] ?? PRIZES[2]).find(([upTo]) => count <= upTo)?.[1] ?? 0;
}

export function letterOf(n: number): string {
    return LETTERS[Math.min(4, Math.floor((n - 1) / 15))];
}

function shuffle<T>(items: T[], random: () => number): T[] {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

/** A new card: five different numbers in each column, the middle free. */
export function dealCard(random: () => number): BingoCard {
    const card: number[] = new Array(25).fill(0);
    for (let c = 0; c < 5; c++) {
        const column = shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1), random).slice(0, 5);
        for (let r = 0; r < 5; r++) card[r * 5 + c] = column[r];
    }
    card[12] = 0;
    return card;
}

/** The balls of a round in the order they come out. */
export function drawBalls(random: () => number): number[] {
    return shuffle(Array.from({ length: BALLS }, (_, i) => i + 1), random).slice(0, MAX_BALLS);
}

/** The full lines of a card once these numbers are out. */
export function fullLines(card: BingoCard, out: ReadonlySet<number>): (readonly number[])[] {
    return LINES.filter((line) => line.every((cell) => card[cell] === 0 || out.has(card[cell])));
}

/** A card's cells that one more number would finish a line with. */
export function waitingCells(card: BingoCard, out: ReadonlySet<number>): number[] {
    const cells = new Set<number>();
    for (const line of LINES) {
        const open = line.filter((cell) => card[cell] !== 0 && !out.has(card[cell]));
        if (open.length === 1) cells.add(open[0]);
    }
    return [...cells];
}

/** The first bingo of a round: on which ball, and which cards with which lines (null = none in time). */
export function firstBingo(cards: readonly BingoCard[], balls: readonly number[]): { count: number; winners: { card: number; lines: (readonly number[])[] }[] } | null {
    const out = new Set<number>();
    for (let t = 0; t < Math.min(MAX_BALLS, balls.length); t++) {
        out.add(balls[t]);
        const winners = cards.map((card, i) => ({ card: i, lines: fullLines(card, out) })).filter((w) => w.lines.length > 0);
        if (winners.length) return { count: t + 1, winners };
    }
    return null;
}
