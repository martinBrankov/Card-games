/**
 * „Свържи цветовете“ as pure functions: pairs of coloured dots in a square; draw a line from each dot to its
 * twin through neighbouring squares, lines never crossing, until every square is filled. Puzzles come from a
 * random path through every square (a snake, shaken by many „backbite“ moves) cut into pieces – so each one
 * has a way that fills the board; any way that fills it wins.
 */

export const LEVELS: Readonly<Record<string, { size: number; colours: [number, number] }>> = {
    easy: { size: 5, colours: [4, 5] },
    medium: { size: 7, colours: [6, 7] },
    hard: { size: 9, colours: [8, 10] },
};

export interface Pair {
    a: number;
    b: number;
}

export interface Puzzle {
    size: number;
    pairs: Pair[];
    /** The way it was made (for hints): each pair's squares from a to b. */
    solution: number[][];
}

export function neighbours(size: number, i: number): number[] {
    const r = Math.floor(i / size);
    const c = i % size;
    const out: number[] = [];
    if (r > 0) out.push(i - size);
    if (r < size - 1) out.push(i + size);
    if (c > 0) out.push(i - 1);
    if (c < size - 1) out.push(i + 1);
    return out;
}

export const adjacent = (size: number, a: number, b: number) => neighbours(size, a).includes(b);

/** A random path through every square: a snake, then many backbite moves (end → a neighbour on the path, reverse the bit between). */
export function randomFullPath(size: number, random: () => number): number[] {
    let path: number[] = [];
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) path.push(r * size + (r % 2 ? size - 1 - c : c));
    const moves = size * size * 40;
    for (let k = 0; k < moves; k++) {
        if (random() < 0.5) path.reverse();
        const end = path[0];
        const options = neighbours(size, end).filter((n) => n !== path[1]);
        const n = options[Math.floor(random() * options.length)];
        const at = path.indexOf(n);
        // join the end to n: the squares before n turn round
        path = [...path.slice(0, at).reverse(), ...path.slice(at)];
    }
    return path;
}

/** A puzzle of a level: the full path cut into the level's count of pieces, each 3+ squares with its ends apart. */
export function makePuzzle(level: string, random: () => number = Math.random): Puzzle {
    const { size, colours } = LEVELS[level] ?? LEVELS.medium;
    for (;;) {
        const path = randomFullPath(size, random);
        const count = colours[0] + Math.floor(random() * (colours[1] - colours[0] + 1));
        // cut points: random lengths of at least 3 adding up to the whole
        const cuts: number[] = [];
        let left = path.length;
        for (let k = count; k > 1; k--) {
            const most = left - 3 * (k - 1);
            const len = 3 + Math.floor(random() * Math.max(1, Math.min(most - 3 + 1, (left / k) * 1.6 - 2)));
            cuts.push(len);
            left -= len;
        }
        cuts.push(left);
        if (cuts.some((n) => n < 3)) continue;
        const solution: number[][] = [];
        let at = 0;
        for (const len of cuts) {
            solution.push(path.slice(at, at + len));
            at += len;
        }
        // ends of a piece side by side make it trivial (and a shortcut): try again
        if (solution.some((p) => adjacent(size, p[0], p[p.length - 1]))) continue;
        return { size, pairs: solution.map((p) => ({ a: p[0], b: p[p.length - 1] })), solution };
    }
}

/** The colour whose dot is on a square, or −1. */
export const dotAt = (pairs: readonly Pair[], cell: number) => pairs.findIndex((p) => p.a === cell || p.b === cell);

/** Whether a line joins its two dots. */
export const joined = (pairs: readonly Pair[], lines: readonly number[][], colour: number) => {
    const line = lines[colour] ?? [];
    const { a, b } = pairs[colour];
    return line.length >= 2 && ((line[0] === a && line[line.length - 1] === b) || (line[0] === b && line[line.length - 1] === a));
};

export const solved = (size: number, pairs: readonly Pair[], lines: readonly number[][]) =>
    pairs.every((_, c) => joined(pairs, lines, c)) && new Set(lines.flat()).size === size * size;
