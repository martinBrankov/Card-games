import { boxesOf, draw, drawnSides, lineCount, type Grid } from './rules';

const free = (lines: readonly number[], grid: Grid) => Array.from({ length: lineCount(grid) }, (_, l) => l).filter((l) => !lines[l]);

/** Lines that close a box now. */
export const closing = (lines: readonly number[], grid: Grid) => free(lines, grid).filter((l) => boxesOf(l, grid).some((b) => drawnSides(lines, b, grid) === 3));

/** Lines that do not give the other a box (no box gets its third side). */
export const safe = (lines: readonly number[], grid: Grid) => free(lines, grid).filter((l) => boxesOf(l, grid).every((b) => drawnSides(lines, b, grid) < 2));

/** How many boxes the other takes in a row after this line, taking every box it can. */
function given(lines: readonly number[], boxes: readonly number[], line: number, grid: Grid): number {
    let state = draw(lines, boxes, line, 2, grid);
    let taken = 0;
    for (;;) {
        const take = closing(state.lines, grid);
        if (!take.length) return taken;
        state = draw(state.lines, state.boxes, take[0], 1, grid);
        taken += state.closed.length;
    }
}

/**
 * Георги's line. Easy: closes a box when he can, else anything. Medium: closes boxes, else a line that
 * gives nothing. Hard: like medium, and when every line gives something, the one that gives least.
 */
export function botLine(lines: readonly number[], boxes: readonly number[], level: string, grid: Grid, random: () => number = Math.random): number {
    const pick = (options: number[]) => options[Math.floor(random() * options.length)];
    const take = closing(lines, grid);
    if (take.length && (level !== 'easy' || random() < 0.8)) return pick(take);
    const all = free(lines, grid);
    if (level === 'easy') return pick(all);
    const calm = safe(lines, grid);
    if (calm.length) return pick(calm);
    if (level !== 'hard') return pick(all);
    let best = all[0];
    let least = Infinity;
    for (const line of all) {
        const g = given(lines, boxes, line, grid);
        if (g < least) {
            least = g;
            best = line;
        }
    }
    return best;
}
