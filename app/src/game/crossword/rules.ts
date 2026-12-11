/**
 * „Кръстословица“ as pure functions: a crossword built at random from the word list – the first word across the
 * middle, each next one where it crosses the most letters, never touching a word side by side – then numbered
 * as in print (a number on every square that starts a word across or down).
 */
import { CLUES } from './clues';

export type Direction = 'across' | 'down';

export interface Entry {
    word: string;
    clue: string;
    cells: number[];
    dir: Direction;
    number: number;
}

export interface Crossword {
    size: number;
    /** The letter of every square (null = a dark square). */
    solution: (string | null)[];
    entries: Entry[];
}

/** Grid side and how many words, by level. */
export const LEVELS: Readonly<Record<string, { size: number; words: number }>> = {
    easy: { size: 9, words: 7 },
    medium: { size: 11, words: 11 },
    hard: { size: 13, words: 15 },
};

function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/**
 * Where `word` may go in `grid` (size × size letters, '' = free): every square free or the same letter of a word
 * the other way (`ways`: bit 1 across, bit 2 down), the squares before and after it free, and every new letter
 * with no word beside it. The number of crossings, or −1.
 */
function fits(grid: string[], ways: number[], size: number, word: string, r0: number, c0: number, dir: Direction): number {
    const way = dir === 'across' ? 1 : 2;
    const dr = dir === 'down' ? 1 : 0;
    const dc = dir === 'across' ? 1 : 0;
    const rEnd = r0 + dr * (word.length - 1);
    const cEnd = c0 + dc * (word.length - 1);
    if (r0 < 0 || c0 < 0 || rEnd >= size || cEnd >= size) return -1;
    const at = (r: number, c: number) => (r >= 0 && c >= 0 && r < size && c < size ? grid[r * size + c] : '');
    if (at(r0 - dr, c0 - dc) || at(rEnd + dr, cEnd + dc)) return -1;
    let crossings = 0;
    for (let i = 0; i < word.length; i++) {
        const r = r0 + dr * i;
        const c = c0 + dc * i;
        const here = at(r, c);
        if (here) {
            if (here !== word[i] || ways[r * size + c] & way) return -1;
            crossings++;
            continue;
        }
        // a new letter: nothing beside it across the word's way
        if (at(r + dc, c + dr) || at(r - dc, c - dr)) return -1;
    }
    return crossings === word.length ? -1 : crossings;
}

/** A crossword of a level from the word list (or `words` given), as many words as fit up to the level's count. */
export function makeCrossword(level: string, random: () => number = Math.random, words: Readonly<Record<string, string>> = CLUES): Crossword {
    const { size, words: count } = LEVELS[level] ?? LEVELS.medium;
    const pool = shuffled(Object.keys(words).filter((w) => /^[А-Я]+$/.test(w) && w.length >= 3 && w.length <= size), random);
    let best: { grid: string[]; placed: { word: string; r: number; c: number; dir: Direction }[] } | null = null;
    for (let attempt = 0; attempt < 12 && (!best || best.placed.length < count); attempt++) {
        const order = shuffled(pool, random);
        const grid = new Array<string>(size * size).fill('');
        const ways = new Array<number>(size * size).fill(0);
        const placed: { word: string; r: number; c: number; dir: Direction }[] = [];
        const put = (word: string, r: number, c: number, dir: Direction) => {
            for (let i = 0; i < word.length; i++) {
                const cell = (r + (dir === 'down' ? i : 0)) * size + c + (dir === 'across' ? i : 0);
                grid[cell] = word[i];
                ways[cell] |= dir === 'across' ? 1 : 2;
            }
            placed.push({ word, r, c, dir });
        };
        const first = order.find((w) => w.length >= Math.min(6, size - 2)) ?? order[0];
        put(first, Math.floor(size / 2), Math.floor((size - first.length) / 2), 'across');
        for (const word of order) {
            if (placed.length >= count) break;
            if (placed.some((p) => p.word === word)) continue;
            let top: { r: number; c: number; dir: Direction; score: number }[] = [];
            let topScore = 0;
            for (let cell = 0; cell < grid.length; cell++) {
                if (!grid[cell]) continue;
                for (let i = 0; i < word.length; i++) {
                    if (word[i] !== grid[cell]) continue;
                    for (const dir of ['across', 'down'] as const) {
                        const r = Math.floor(cell / size) - (dir === 'down' ? i : 0);
                        const c = (cell % size) - (dir === 'across' ? i : 0);
                        const score = fits(grid, ways, size, word, r, c, dir);
                        if (score <= 0) continue;
                        if (score > topScore) {
                            topScore = score;
                            top = [{ r, c, dir, score }];
                        } else if (score === topScore) top.push({ r, c, dir, score });
                    }
                }
            }
            if (top.length) {
                const pick = top[Math.floor(random() * top.length)];
                put(word, pick.r, pick.c, pick.dir);
            }
        }
        if (!best || placed.length > best.placed.length) best = { grid, placed };
    }
    const { grid, placed } = best as NonNullable<typeof best>;
    // numbers in reading order on every square that starts a word
    const starts = [...new Set(placed.map((p) => p.r * size + p.c))].sort((a, b) => a - b);
    const entries: Entry[] = placed
        .map((p) => ({
            word: p.word,
            clue: words[p.word] ?? '',
            dir: p.dir,
            cells: Array.from({ length: p.word.length }, (_, i) => (p.r + (p.dir === 'down' ? i : 0)) * size + p.c + (p.dir === 'across' ? i : 0)),
            number: starts.indexOf(p.r * size + p.c) + 1,
        }))
        .sort((a, b) => a.number - b.number || (a.dir === 'across' ? -1 : 1));
    return { size, solution: grid.map((l) => l || null), entries };
}
