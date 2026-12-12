/**
 * Rules of „Сортирай течностите“: tubes of coloured layers (bottom → top). The top run of one colour pours into
 * an empty tube or onto the same colour, as much as fits. Sorted = every tube empty or full of one colour.
 * Puzzles are dealt at random and kept only when the solver (a depth-first search over tube sets) solves them.
 */

/** Layers a tube holds. */
export const CAPACITY = 4;

export interface Level {
    colours: number;
    /** Empty tubes at the start. */
    empty: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { colours: 4, empty: 2 },
    medium: { colours: 7, empty: 2 },
    hard: { colours: 10, empty: 2 },
};

/** Tubes of colour indices, bottom → top. */
export type Tubes = number[][];

export interface Move {
    from: number;
    to: number;
}

/** States the solver may visit before it gives up. */
const SOLVE_LIMIT = 120_000;

export const topOf = (tube: number[]): number => (tube.length ? tube[tube.length - 1] : -1);

/** How many layers of the top colour lie together on top. */
export function runOf(tube: number[]): number {
    let n = 0;
    for (let i = tube.length - 1; i >= 0 && tube[i] === tube[tube.length - 1]; i--) n++;
    return n;
}

/** A full tube of one colour. */
export const complete = (tube: number[], capacity = CAPACITY): boolean => tube.length === capacity && tube.every((c) => c === tube[0]);

export function canPour(tubes: Tubes, from: number, to: number, capacity = CAPACITY): boolean {
    const a = tubes[from];
    const b = tubes[to];
    if (from === to || !a || !b || !a.length || b.length >= capacity) return false;
    return !b.length || topOf(b) === topOf(a);
}

/** Pours the top run of `from` into `to` (as much as fits); the caller checks `canPour`. */
export function pour(tubes: Tubes, from: number, to: number, capacity = CAPACITY): { tubes: Tubes; count: number; colour: number } {
    const colour = topOf(tubes[from]);
    const count = Math.min(runOf(tubes[from]), capacity - tubes[to].length);
    const next = tubes.map((t) => [...t]);
    next[from].length -= count;
    for (let i = 0; i < count; i++) next[to].push(colour);
    return { tubes: next, count, colour };
}

export const sorted = (tubes: Tubes, capacity = CAPACITY): boolean => tubes.every((t) => !t.length || complete(t, capacity));

export const hasMove = (tubes: Tubes, capacity = CAPACITY): boolean => tubes.some((_, a) => tubes.some((__, b) => canPour(tubes, a, b, capacity)));

/** Tube sets that differ only in the order of the tubes are the same state. */
const keyOf = (tubes: Tubes): string => tubes.map((t) => t.join(',')).sort().join('|');

/**
 * The moves worth trying, best first: onto the same colour when the whole run fits, onto the same colour, then into
 * an empty tube (only the first empty one; never a tube of one colour into an empty one – it changes nothing).
 */
export function usefulMoves(tubes: Tubes, capacity = CAPACITY): Move[] {
    const scored: { move: Move; score: number }[] = [];
    const firstEmpty = tubes.findIndex((t) => !t.length);
    tubes.forEach((a, from) => {
        if (!a.length || complete(a, capacity)) return;
        const run = runOf(a);
        const uniform = run === a.length;
        tubes.forEach((b, to) => {
            if (!canPour(tubes, from, to, capacity)) return;
            if (!b.length) {
                if (uniform || to !== firstEmpty) return;
                scored.push({ move: { from, to }, score: 0 });
                return;
            }
            const fits = b.length + run <= capacity;
            const fills = fits && b.length + run === capacity && b.every((c) => c === topOf(a));
            scored.push({ move: { from, to }, score: fills ? 4 : fits ? (uniform ? 3 : 2) : 1 });
        });
    });
    return scored.sort((x, y) => y.score - x.score).map((s) => s.move);
}

/** A list of moves that sorts the tubes, or null (no way, or too many states to search). */
export function solve(start: Tubes, capacity = CAPACITY, limit = SOLVE_LIMIT): Move[] | null {
    const seen = new Set<string>();
    const path: Move[] = [];
    let budget = limit;
    const go = (tubes: Tubes): boolean => {
        if (sorted(tubes, capacity)) return true;
        const key = keyOf(tubes);
        if (seen.has(key) || --budget < 0) return false;
        seen.add(key);
        for (const m of usefulMoves(tubes, capacity)) {
            path.push(m);
            if (go(pour(tubes, m.from, m.to, capacity).tubes)) return true;
            path.pop();
        }
        return false;
    };
    return go(start) ? path : null;
}

function shuffle<T>(list: T[], random: () => number): T[] {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

/** A new puzzle of a level: the layers dealt at random, no tube sorted from the start, solvable. */
export function makePuzzle(level: string, random: () => number = Math.random, capacity = CAPACITY): Tubes {
    const { colours, empty } = LEVELS[level] ?? LEVELS.easy;
    for (let attempt = 0; ; attempt++) {
        const layers = shuffle(Array.from({ length: colours * capacity }, (_, i) => Math.floor(i / capacity)), random);
        const tubes: Tubes = Array.from({ length: colours }, (_, i) => layers.slice(i * capacity, (i + 1) * capacity));
        // a tube that starts with three of a colour on top makes the puzzle too easy
        if (tubes.some((t) => runOf(t) >= 3)) continue;
        const all = [...tubes, ...Array.from({ length: empty }, () => [] as number[])];
        if (solve(all, capacity) || attempt > 50) return all;
    }
}
