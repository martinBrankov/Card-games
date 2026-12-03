import { CELLS, SIZE, cellOf, colOf, rowOf, shipCells, type Placement, type Shots } from './rules';

/** Cells above, below, left and right of a cell. */
function orthogonal(cell: number): number[] {
    const row = rowOf(cell);
    const col = colOf(cell);
    const out: number[] = [];
    if (row > 0) out.push(cellOf(row - 1, col));
    if (row < SIZE - 1) out.push(cellOf(row + 1, col));
    if (col > 0) out.push(cellOf(row, col - 1));
    if (col < SIZE - 1) out.push(cellOf(row, col + 1));
    return out;
}

const pick = <T>(list: T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * Georgi's shot, chosen from the history of his own shots only (never from the player's ships):
 * `sunk` are the cells of ships he has already sunk (the game announces those publicly).
 * With open hits he tries the cells next to them – along the line when two hits show a direction;
 * otherwise he hunts on a chessboard pattern. Never a cell already fired at.
 */
export function chooseShot(shots: Shots, sunk: ReadonlySet<number>, random: () => number = Math.random): number {
    const free = Array.from({ length: CELLS }, (_, c) => c).filter((c) => shots[c] === null);
    if (!free.length) return -1;
    const open = Array.from({ length: CELLS }, (_, c) => c).filter((c) => shots[c] === 'hit' && !sunk.has(c));
    if (open.length) {
        const around = [...new Set(open.flatMap(orthogonal))].filter((c) => shots[c] === null);
        const aligned = around.filter((c) => open.some((h) => orthogonal(h).includes(c) && open.some((o) => o !== h && (rowOf(o) === rowOf(h) ? rowOf(c) === rowOf(h) : colOf(o) === colOf(h) && colOf(c) === colOf(h)))));
        if (aligned.length) return pick(aligned, random);
        if (around.length) return pick(around, random);
    }
    const hunt = free.filter((c) => (rowOf(c) + colOf(c)) % 2 === 0);
    return pick(hunt.length ? hunt : free, random);
}

/** All cells of the ships at these indices. */
export function cellsOf(ships: readonly Placement[], indices: readonly number[]): Set<number> {
    return new Set(indices.flatMap((i) => shipCells(ships[i]) ?? []));
}
