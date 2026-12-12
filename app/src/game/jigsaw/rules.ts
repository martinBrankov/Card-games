/**
 * Rules of „Пъзел с парчета“: a square picture cut into cols × rows pieces with tabs. Each inner edge is a tab on
 * one side and the matching blank on the other; a piece is placed when it is dropped on its own slot.
 */

export interface Level {
    cols: number;
    rows: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { cols: 3, rows: 3 },
    medium: { cols: 4, rows: 4 },
    hard: { cols: 6, rows: 6 },
};

/** Pictures to choose from (roles `jigsawPicture1` …). */
export const PICTURES = 8;

/** A piece's edges [top, right, bottom, left]: 0 flat (the border), 1 a tab out, −1 a blank in. */
export type Edges = [number, number, number, number];

const sign = (random: () => number) => (random() < 0.5 ? 1 : -1);

/** Random tabs: each inner edge is out on one piece and in on its neighbour. */
export function makeEdges(cols: number, rows: number, random: () => number = Math.random): Edges[] {
    // between row r and r + 1 (the upper piece's bottom), between column c and c + 1 (the left piece's right)
    const across = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, () => sign(random)));
    const down = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, () => sign(random)));
    return Array.from({ length: cols * rows }, (_, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        return [r === 0 ? 0 : -across[r - 1][c], c === cols - 1 ? 0 : down[r][c], r === rows - 1 ? 0 : across[r][c], c === 0 ? 0 : -down[r][c - 1]];
    });
}

/** Every inner edge has a tab on one side and a blank on the other; the border is flat. */
export function edgesFit(edges: Edges[], cols: number, rows: number): boolean {
    return edges.every((e, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const right = c < cols - 1 ? e[1] + edges[i + 1][3] === 0 && e[1] !== 0 : e[1] === 0;
        const bottom = r < rows - 1 ? e[2] + edges[i + cols][0] === 0 && e[2] !== 0 : e[2] === 0;
        return right && bottom && (r > 0 || e[0] === 0) && (c > 0 || e[3] === 0);
    });
}
