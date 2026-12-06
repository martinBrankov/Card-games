/**
 * „Точки и квадратчета“ as pure functions. A board of `rows × cols` boxes; lines are numbered as in
 * `DotsBoard`: first the across lines row by row ((rows + 1) × cols), then the down lines
 * (rows × (cols + 1)). Closing a box (its fourth side) wins it and gives another line.
 */

export interface Grid {
    rows: number;
    cols: number;
}

export const GRID: Grid = { rows: 5, cols: 5 };

export const lineCount = ({ rows, cols }: Grid) => (rows + 1) * cols + rows * (cols + 1);

/** The four lines of a box: top, bottom, left, right. */
export function sides(box: number, { rows, cols }: Grid): [number, number, number, number] {
    const r = Math.floor(box / cols);
    const c = box % cols;
    const across = (rows + 1) * cols;
    const left = across + r * (cols + 1) + c;
    return [r * cols + c, (r + 1) * cols + c, left, left + 1];
}

/** The (one or two) boxes a line borders. */
export function boxesOf(line: number, grid: Grid): number[] {
    const { rows, cols } = grid;
    const across = (rows + 1) * cols;
    if (line < across) {
        const r = Math.floor(line / cols);
        const c = line % cols;
        return [r - 1, r].filter((rr) => rr >= 0 && rr < rows).map((rr) => rr * cols + c);
    }
    const k = line - across;
    const r = Math.floor(k / (cols + 1));
    const c = k % (cols + 1);
    return [c - 1, c].filter((cc) => cc >= 0 && cc < cols).map((cc) => r * cols + cc);
}

/** Drawn sides of a box. */
export const drawnSides = (lines: readonly number[], box: number, grid: Grid) => sides(box, grid).filter((l) => lines[l]).length;

/** Draws a line for `player`; the boxes it closes become theirs. */
export function draw(lines: readonly number[], boxes: readonly number[], line: number, player: 1 | 2, grid: Grid): { lines: number[]; boxes: number[]; closed: number[] } {
    const nextLines = [...lines];
    nextLines[line] = player;
    const nextBoxes = [...boxes];
    const closed = boxesOf(line, grid).filter((b) => !nextBoxes[b] && drawnSides(nextLines, b, grid) === 4);
    for (const b of closed) nextBoxes[b] = player;
    return { lines: nextLines, boxes: nextBoxes, closed };
}
