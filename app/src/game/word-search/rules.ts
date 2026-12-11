/**
 * „Търсене на думи“ as pure functions: words of one theme hidden in a square of letters along straight lines
 * (by level: right and down; also the diagonals; also backwards), the other squares filled with letters as
 * often as they come in Bulgarian. A word is found by marking its line from end to end (either way).
 */

export const LEVELS: Readonly<Record<string, { size: number; words: number; dirs: readonly [number, number][] }>> = {
    easy: {
        size: 8,
        words: 6,
        dirs: [
            [0, 1],
            [1, 0],
        ],
    },
    medium: {
        size: 10,
        words: 8,
        dirs: [
            [0, 1],
            [1, 0],
            [1, 1],
            [-1, 1],
        ],
    },
    hard: {
        size: 12,
        words: 10,
        dirs: [
            [0, 1],
            [1, 0],
            [1, 1],
            [-1, 1],
            [0, -1],
            [-1, 0],
            [-1, -1],
            [1, -1],
        ],
    },
};

/** Letters for the empty squares, each as often as in Bulgarian text (roughly). */
const FILL = 'ААААААААОООООООЕЕЕЕЕЕЕИИИИИИИТТТТТННННРРРРСССССВВВВЛЛЛККККДДДППППМММЪЪЗЗББГГЯЯУУЧЖЙХЦШЩЮФ';

export interface Placed {
    word: string;
    cells: number[];
}

export interface WordGrid {
    size: number;
    letters: string[];
    words: Placed[];
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Hides up to the level's count of `words` (letters only, ones that fit) and fills the rest. */
export function makeGrid(words: readonly string[], level: string, random: () => number): WordGrid {
    const { size, words: count, dirs } = LEVELS[level] ?? LEVELS.medium;
    const letters = new Array<string>(size * size).fill('');
    const placed: Placed[] = [];
    const usable = shuffled(
        [...new Set(words.map((w) => w.toUpperCase()))].filter((w) => /^[А-Я]+$/.test(w) && w.length >= 3 && w.length <= size),
        random,
    );
    for (const word of usable) {
        if (placed.length >= count) break;
        for (let attempt = 0; attempt < 150; attempt++) {
            const [dr, dc] = dirs[Math.floor(random() * dirs.length)];
            const r0 = Math.floor(random() * size);
            const c0 = Math.floor(random() * size);
            const rEnd = r0 + dr * (word.length - 1);
            const cEnd = c0 + dc * (word.length - 1);
            if (rEnd < 0 || rEnd >= size || cEnd < 0 || cEnd >= size) continue;
            const cells = Array.from({ length: word.length }, (_, i) => (r0 + dr * i) * size + (c0 + dc * i));
            if (cells.some((c, i) => letters[c] && letters[c] !== word[i])) continue;
            // a word may not sit wholly on another
            if (placed.some((p) => cells.every((c) => p.cells.includes(c)))) continue;
            cells.forEach((c, i) => (letters[c] = word[i]));
            placed.push({ word, cells });
            break;
        }
    }
    for (let i = 0; i < letters.length; i++) if (!letters[i]) letters[i] = FILL[Math.floor(random() * FILL.length)];
    return { size, letters, words: placed };
}

/** The squares of a straight line (across, down or diagonal) from one square to another, or null. */
export function lineCells(size: number, from: number, to: number): number[] | null {
    const r0 = Math.floor(from / size);
    const c0 = from % size;
    const dr = Math.floor(to / size) - r0;
    const dc = (to % size) - c0;
    if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
    const n = Math.max(Math.abs(dr), Math.abs(dc));
    const sr = Math.sign(dr);
    const sc = Math.sign(dc);
    return Array.from({ length: n + 1 }, (_, i) => (r0 + sr * i) * size + (c0 + sc * i));
}

/** The index of the hidden word lying exactly on these squares (either way), or −1. */
export function wordOn(words: readonly Placed[], cells: readonly number[]): number {
    const key = cells.join();
    const back = [...cells].reverse().join();
    return words.findIndex((w) => w.cells.join() === key || w.cells.join() === back);
}
