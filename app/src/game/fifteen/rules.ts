/**
 * The sliding puzzle („Пъзел 15“) as pure functions. A board is `size × size` numbers in reading
 * order, 0 = the empty place. Boards are mixed by random slides from the solved one, so every board
 * can be solved.
 */

/** Board size per level. */
export const SIZES: Record<string, number> = { easy: 3, medium: 4, hard: 5 };

export function solvedBoard(size: number): number[] {
    return Array.from({ length: size * size }, (_, i) => (i === size * size - 1 ? 0 : i + 1));
}

export function isSolved(tiles: readonly number[]): boolean {
    return tiles.every((t, i) => (i === tiles.length - 1 ? t === 0 : t === i + 1));
}

/**
 * Slides the tiles between `place` and the empty place one step towards it, when `place` is in the
 * empty place's row or column. Returns the new board and how many tiles moved (0 = not possible).
 */
export function slide(tiles: readonly number[], size: number, place: number): { tiles: number[]; moved: number } {
    const empty = tiles.indexOf(0);
    if (place === empty || place < 0 || place >= tiles.length) return { tiles: [...tiles], moved: 0 };
    const sameRow = Math.floor(place / size) === Math.floor(empty / size);
    const sameCol = place % size === empty % size;
    if (!sameRow && !sameCol) return { tiles: [...tiles], moved: 0 };
    const step = sameRow ? (place > empty ? 1 : -1) : place > empty ? size : -size;
    const out = [...tiles];
    let hole = empty;
    let moved = 0;
    while (hole !== place) {
        out[hole] = out[hole + step];
        hole += step;
        moved++;
    }
    out[place] = 0;
    return { tiles: out, moved };
}

/** A solvable mixed board: `steps` random single slides from the solved one (never straight back). */
export function mixed(size: number, random: () => number = Math.random, steps = size * size * 25): number[] {
    let tiles = solvedBoard(size);
    let previous = -1;
    for (let i = 0; i < steps || isSolved(tiles); i++) {
        const empty = tiles.indexOf(0);
        const options = [empty - 1, empty + 1, empty - size, empty + size].filter(
            (p) => p >= 0 && p < tiles.length && p !== previous && (Math.floor(p / size) === Math.floor(empty / size) || p % size === empty % size),
        );
        const place = options[Math.floor(random() * options.length)];
        previous = empty;
        tiles = slide(tiles, size, place).tiles;
    }
    return tiles;
}

/** Can this board be solved? (Inversion parity, with the empty row on even sizes.) */
export function solvable(tiles: readonly number[], size: number): boolean {
    const numbers = tiles.filter(Boolean);
    let inversions = 0;
    for (let i = 0; i < numbers.length; i++) for (let j = i + 1; j < numbers.length; j++) if (numbers[i] > numbers[j]) inversions++;
    if (size % 2) return inversions % 2 === 0;
    const rowFromBottom = size - Math.floor(tiles.indexOf(0) / size);
    return (inversions + rowFromBottom) % 2 === 1;
}
