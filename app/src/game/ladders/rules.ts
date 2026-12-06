/**
 * „Змии и стълби“ as pure functions: squares 1–100, a ladder takes you up, a snake down. You need
 * exactly 100: a roll that goes past it walks back the rest. A six gives another roll.
 */

export const LAST = 100;

/** Our board: ladders (up) and snakes (down). */
export const LINKS: readonly { from: number; to: number }[] = [
    { from: 4, to: 25 },
    { from: 13, to: 46 },
    { from: 33, to: 49 },
    { from: 42, to: 63 },
    { from: 50, to: 69 },
    { from: 62, to: 81 },
    { from: 74, to: 92 },
    { from: 27, to: 5 },
    { from: 40, to: 3 },
    { from: 43, to: 18 },
    { from: 54, to: 31 },
    { from: 66, to: 45 },
    { from: 76, to: 58 },
    { from: 89, to: 53 },
    { from: 99, to: 41 },
];

export interface Advance {
    /** Every square stepped on, in order (back from 100 when the roll goes past it). */
    path: number[];
    /** Where the walk ends. */
    landing: number;
    /** Where a ladder / snake on the landing square takes the pawn, if any. */
    ride: number | null;
    /** The square the pawn stays on. */
    to: number;
}

export function advance(from: number, roll: number, links = LINKS): Advance {
    const path: number[] = [];
    let square = from;
    let step = 1;
    for (let i = 0; i < roll; i++) {
        if (square === LAST) step = -1;
        square += step;
        path.push(square);
    }
    const link = links.find((l) => l.from === square);
    return { path, landing: square, ride: link ? link.to : null, to: link ? link.to : square };
}

export const rollDie = (random: () => number) => 1 + Math.floor(random() * 6);
