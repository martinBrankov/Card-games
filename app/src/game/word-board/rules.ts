/**
 * „Думи на дъска“ (an original crossword-tile game for two) as pure functions: an 11 × 11 board with our own
 * bonus squares, 86 Bulgarian letter tiles with our own values, racks of 7. New tiles go in one line, touch
 * the words already there (the first covers the centre), and every word they form scores.
 */
import { DICTIONARY } from './words';

export const SIZE = 11;
export const CENTER = 5 * SIZE + 5;
export const RACK = 7;
/** All seven tiles at once. */
export const BINGO = 30;
/** Scoreless turns in a row (passes, exchanges) that end the game. */
export const SCORELESS_END = 4;

export type Side = 'player' | 'bot';
export const otherSide = (side: Side): Side => (side === 'player' ? 'bot' : 'player');

/** Letter → [tiles in the bag, points]. */
export const LETTERS: Readonly<Record<string, [number, number]>> = {
    А: [8, 1], О: [8, 1], Е: [7, 1], И: [7, 1], Т: [4, 1], Н: [4, 1], Р: [4, 1], С: [4, 1], В: [3, 1],
    Л: [3, 2], К: [3, 2], Д: [3, 2], П: [3, 2], М: [3, 2],
    Ъ: [2, 3], З: [2, 3], Б: [2, 3], Г: [2, 3], Я: [2, 3], У: [2, 3],
    Ч: [1, 5], Ж: [1, 4], Й: [1, 5], Х: [1, 5], Ц: [1, 5], Ш: [1, 4], Щ: [1, 10], Ю: [1, 8], Ф: [1, 10], Ь: [1, 10],
};
export const valueOf = (letter: string) => LETTERS[letter]?.[1] ?? 0;

export type Premium = 'DL' | 'TL' | 'DW' | 'TW' | null;

/** Our bonus squares, symmetric: triple word in the corners, double word on the diagonals and the centre. */
export const PREMIUMS: readonly Premium[] = (() => {
    const p = new Array<Premium>(SIZE * SIZE).fill(null);
    const set = (kind: Premium, cells: [number, number][]) => {
        for (const [r, c] of cells) p[r * SIZE + c] = kind;
    };
    set('TW', [[0, 0], [0, 10], [10, 0], [10, 10]]);
    set('DW', [[1, 1], [2, 2], [1, 9], [2, 8], [8, 2], [9, 1], [8, 8], [9, 9], [5, 5]]);
    set('TL', [[0, 5], [5, 0], [5, 10], [10, 5], [3, 3], [3, 7], [7, 3], [7, 7]]);
    set('DL', [[1, 3], [1, 7], [3, 1], [3, 9], [7, 1], [7, 9], [9, 3], [9, 7], [4, 5], [5, 4], [5, 6], [6, 5]]);
    return p;
})();

export type Board = (string | null)[];

export interface Placement {
    cell: number;
    letter: string;
}

export interface Formed {
    word: string;
    cells: number[];
    score: number;
}

export type Fault = 'empty' | 'taken' | 'line' | 'gap' | 'center' | 'connect' | 'short';

export const emptyBoard = (): Board => new Array<string | null>(SIZE * SIZE).fill(null);

export function fullBag(random: () => number): string[] {
    const bag = Object.entries(LETTERS).flatMap(([letter, [count]]) => new Array<string>(count).fill(letter));
    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
}

const rowOf = (cell: number) => Math.floor(cell / SIZE);
const colOf = (cell: number) => cell % SIZE;

/** The whole word through `cell` along a direction (1 across, SIZE down), on a board with the new tiles. */
function lineThrough(board: Board, cell: number, step: 1 | typeof SIZE): number[] {
    const same = (a: number, b: number) => (step === 1 ? rowOf(a) === rowOf(b) : true);
    let start = cell;
    while (start - step >= 0 && same(start - step, cell) && board[start - step]) start -= step;
    const cells: number[] = [];
    for (let i = start; i < board.length && same(i, cell) && board[i]; i += step) cells.push(i);
    return cells;
}

/**
 * Checks a move and scores every word it forms (letter bonuses and word bonuses count only under new tiles;
 * all seven tiles add the bingo). Faults: none placed, a taken square, not in one line, a gap, the first
 * move off the centre, not touching the words, no word of two letters.
 */
export function evaluate(board: Board, placements: readonly Placement[]): { ok: true; words: Formed[]; score: number } | { ok: false; fault: Fault } {
    if (!placements.length) return { ok: false, fault: 'empty' };
    const cells = placements.map((p) => p.cell);
    if (new Set(cells).size !== cells.length || cells.some((c) => c < 0 || c >= board.length || board[c])) return { ok: false, fault: 'taken' };
    const sameRow = cells.every((c) => rowOf(c) === rowOf(cells[0]));
    const sameCol = cells.every((c) => colOf(c) === colOf(cells[0]));
    if (!sameRow && !sameCol) return { ok: false, fault: 'line' };
    const next = [...board];
    for (const p of placements) next[p.cell] = p.letter;
    const first = board.every((c) => !c);
    // the main direction: the line of the tiles, or for one tile the side it joins
    const single = cells.length === 1;
    const across = single ? lineThrough(next, cells[0], 1).length > 1 : sameRow;
    const step = across ? 1 : SIZE;
    const main = lineThrough(next, cells[0], step);
    if (cells.some((c) => !main.includes(c))) return { ok: false, fault: 'gap' };
    if (first && !cells.includes(CENTER)) return { ok: false, fault: 'center' };
    const fresh = new Set(cells);
    const words: number[][] = [];
    if (main.length > 1) words.push(main);
    for (const c of cells) {
        const cross = lineThrough(next, c, across ? SIZE : 1);
        if (cross.length > 1) words.push(cross);
    }
    if (!words.length) return { ok: false, fault: 'short' };
    if (!first && !words.some((w) => w.some((c) => !fresh.has(c)))) return { ok: false, fault: 'connect' };
    const formed = words.map((w) => {
        let sum = 0;
        let times = 1;
        for (const c of w) {
            const letter = next[c] as string;
            const bonus = fresh.has(c) ? PREMIUMS[c] : null;
            sum += valueOf(letter) * (bonus === 'DL' ? 2 : bonus === 'TL' ? 3 : 1);
            if (bonus === 'DW') times *= 2;
            if (bonus === 'TW') times *= 3;
        }
        return { word: w.map((c) => next[c]).join(''), cells: w, score: sum * times };
    });
    const score = formed.reduce((s, f) => s + f.score, 0) + (placements.length === RACK ? BINGO : 0);
    return { ok: true, words: formed, score };
}

export const unknownWords = (words: readonly Formed[]) => words.map((w) => w.word).filter((w) => !DICTIONARY.has(w));

export const rackValue = (rack: readonly string[]) => rack.reduce((s, l) => s + valueOf(l), 0);

export interface BotMove {
    placements: Placement[];
    score: number;
}

/**
 * Every move of dictionary words the rack can make: each word in each line where it fits, using the letters
 * already there and at least one from the rack; the cross words must be words too.
 */
export function findMoves(board: Board, rack: readonly string[]): BotMove[] {
    const first = board.every((c) => !c);
    const have = new Map<string, number>();
    for (const l of rack) have.set(l, (have.get(l) ?? 0) + 1);
    const onBoard = new Set(board.filter((c): c is string => !!c));
    const moves: BotMove[] = [];
    const seen = new Set<string>();
    for (const word of DICTIONARY) {
        const len = word.length;
        if (len > SIZE) continue;
        // a quick look: every letter must come from the rack or the board
        if ([...word].some((l) => !have.has(l) && !onBoard.has(l))) continue;
        for (const step of [1, SIZE] as const) {
            for (let r = 0; r < SIZE; r++) {
                for (let c = 0; c < SIZE; c++) {
                    if (step === 1 ? c + len > SIZE : r + len > SIZE) continue;
                    const start = r * SIZE + c;
                    const before = step === 1 ? (c > 0 ? start - 1 : -1) : r > 0 ? start - SIZE : -1;
                    const endCell = start + (len - 1) * step;
                    const after = step === 1 ? (c + len < SIZE ? endCell + 1 : -1) : r + len < SIZE ? endCell + SIZE : -1;
                    if ((before >= 0 && board[before]) || (after >= 0 && board[after])) continue;
                    const need = new Map<string, number>();
                    const placements: Placement[] = [];
                    let used = false;
                    let fits = true;
                    for (let i = 0; i < len && fits; i++) {
                        const cell = start + i * step;
                        const there = board[cell];
                        if (there) {
                            if (there !== word[i]) fits = false;
                            used = true;
                        } else {
                            const n = (need.get(word[i]) ?? 0) + 1;
                            if (n > (have.get(word[i]) ?? 0)) fits = false;
                            need.set(word[i], n);
                            placements.push({ cell, letter: word[i] });
                        }
                    }
                    if (!fits || !placements.length || (!first && !used && !placements.some((p) => touches(board, p.cell)))) continue;
                    if (first && !placements.some((p) => p.cell === CENTER)) continue;
                    const key = placements.map((p) => `${p.cell}${p.letter}`).join();
                    if (seen.has(key)) continue;
                    seen.add(key);
                    const result = evaluate(board, placements);
                    if (!result.ok || unknownWords(result.words).length) continue;
                    moves.push({ placements, score: result.score });
                }
            }
        }
    }
    return moves;
}

function touches(board: Board, cell: number): boolean {
    const r = rowOf(cell);
    const c = colOf(cell);
    return (r > 0 && !!board[cell - SIZE]) || (r < SIZE - 1 && !!board[cell + SIZE]) || (c > 0 && !!board[cell - 1]) || (c < SIZE - 1 && !!board[cell + 1]);
}
