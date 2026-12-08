/**
 * „Плъзни и слей“ as pure functions. The board is `size × size` places in reading order; on it lie
 * treasures (`Tile`: an id that follows it, a level 1…11 and a place). A swipe slides every treasure
 * as far as it goes; two equal ones that meet become one of the next level (each treasure merges once
 * per swipe); two of the largest vanish for a bonus. After every swipe that moved something, one small
 * treasure appears on an empty place.
 */

export type Direction = 'left' | 'right' | 'up' | 'down';
export const DIRECTIONS: readonly Direction[] = ['left', 'right', 'up', 'down'];

/** A treasure on the board. `from` = the two treasures (ids) it was just made of. */
export interface Tile {
    id: number;
    level: number;
    place: number;
    from?: [number, number];
}

/** Two of the largest treasure that met and vanished (they slid to `place`). */
export interface Vanished {
    place: number;
    ids: [number, number];
}

/** The levels (the board's size and the treasure that wins). */
export const SIZES: Record<string, number> = { easy: 5, medium: 4, hard: 3 };
export const GOALS: Record<string, number> = { easy: 11, medium: 10, hard: 7 };
/** The largest treasure; two of them vanish. */
export const TOP_LEVEL = 11;
/** How often a new treasure is the second one (a silver coin) instead of the first. */
const SECOND_CHANCE = 0.1;

/** Points for making a treasure of `level` (its worth doubles with every level); two of the largest vanish for twice its worth. */
export function worth(level: number): number {
    return 2 ** (level - 1);
}

export const VANISH_POINTS = 2 * worth(TOP_LEVEL);

/** A seeded random 0…1 and the next seed (the logic keeps the seed: the same game gives the same treasures). */
export function nextRandom(seed: number): { value: number; seed: number } {
    const next = (Math.max(1, Math.floor(seed)) * 16807) % 2147483647;
    return { value: next / 2147483647, seed: next };
}

/** The places of one line in the order the treasures slide (the first is the edge they slide to). */
export function line(size: number, direction: Direction, index: number): number[] {
    return Array.from({ length: size }, (_, k) => {
        if (direction === 'left') return index * size + k;
        if (direction === 'right') return index * size + (size - 1 - k);
        if (direction === 'up') return k * size + index;
        return (size - 1 - k) * size + index;
    });
}

export interface SlideResult {
    tiles: Tile[];
    /** Something moved or merged (otherwise the swipe does nothing). */
    moved: boolean;
    /** The levels made by merges. */
    made: number[];
    vanished: Vanished[];
    points: number;
    nextId: number;
}

/** Slides every treasure towards `direction`; merges equal neighbours once (the ones nearest the edge first). */
export function slide(tiles: readonly Tile[], size: number, direction: Direction, nextId: number): SlideResult {
    const at = new Map<number, Tile>(tiles.map((t) => [t.place, t]));
    const out: Tile[] = [];
    const made: number[] = [];
    const vanished: Vanished[] = [];
    let points = 0;
    let moved = false;
    let id = nextId;
    for (let index = 0; index < size; index++) {
        const places = line(size, direction, index);
        const row = places.map((p) => at.get(p)).filter((t): t is Tile => Boolean(t));
        let slot = 0;
        for (let k = 0; k < row.length; k++) {
            const tile = row[k];
            const next = row[k + 1];
            if (next && next.level === tile.level) {
                moved = true;
                k++;
                if (tile.level >= TOP_LEVEL) {
                    vanished.push({ place: places[slot], ids: [tile.id, next.id] });
                    points += VANISH_POINTS;
                    continue;
                }
                const level = tile.level + 1;
                out.push({ id: id++, level, place: places[slot], from: [tile.id, next.id] });
                made.push(level);
                points += worth(level);
                slot++;
                continue;
            }
            if (tile.place !== places[slot]) moved = true;
            out.push({ id: tile.id, level: tile.level, place: places[slot] });
            slot++;
        }
    }
    return { tiles: moved ? out : tiles.map(({ id: i, level, place }) => ({ id: i, level, place })), moved, made, vanished, points, nextId: id };
}

/** The empty places, in reading order. */
export function emptyPlaces(tiles: readonly Tile[], size: number): number[] {
    const taken = new Set(tiles.map((t) => t.place));
    return Array.from({ length: size * size }, (_, p) => p).filter((p) => !taken.has(p));
}

/** A new small treasure on a random empty place (none when the board is full). */
export function spawn(tiles: readonly Tile[], size: number, seed: number, id: number): { tile: Tile | null; seed: number } {
    const empty = emptyPlaces(tiles, size);
    if (!empty.length) return { tile: null, seed };
    const a = nextRandom(seed);
    const b = nextRandom(a.seed);
    const place = empty[Math.min(empty.length - 1, Math.floor(a.value * empty.length))];
    return { tile: { id, level: b.value < SECOND_CHANCE ? 2 : 1, place }, seed: b.seed };
}

/** Can any swipe still move something? (An empty place, or two equal neighbours.) */
export function canMove(tiles: readonly Tile[], size: number): boolean {
    if (tiles.length < size * size) return true;
    const level = new Map(tiles.map((t) => [t.place, t.level]));
    for (let p = 0; p < size * size; p++) {
        const here = level.get(p);
        if (p % size < size - 1 && level.get(p + 1) === here) return true;
        if (p + size < size * size && level.get(p + size) === here) return true;
    }
    return false;
}

/** The largest treasure on the board (0 = empty). */
export function topLevel(tiles: readonly Tile[]): number {
    return tiles.reduce((top, t) => Math.max(top, t.level), 0);
}
