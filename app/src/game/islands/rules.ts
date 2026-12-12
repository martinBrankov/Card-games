/**
 * Rules of „Мостове между острови“: islands with numbers on a square grid; bridges go straight across (up to two
 * between the same pair), never cross, and each island has as many bridges as its number; all islands are joined.
 * Puzzles are grown at random (islands joined one by one, some loops), numbered from the bridges and kept only
 * when the solver finds exactly one way.
 */

export interface Level {
    size: number;
    /** How many islands, at least / at most. */
    islands: [number, number];
}

export const LEVELS: Record<string, Level> = {
    easy: { size: 7, islands: [9, 11] },
    medium: { size: 9, islands: [15, 19] },
    hard: { size: 11, islands: [22, 28] },
};

export interface Island {
    cell: number;
    n: number;
}

/** A pair of islands that see each other (no island between them) – where bridges may go. */
export interface Edge {
    a: number;
    b: number;
    horizontal: boolean;
    /** The cells between them. */
    cells: number[];
}

export interface Puzzle {
    size: number;
    islands: Island[];
    edges: Edge[];
    /** For each edge, the edges crossing it. */
    crossings: number[][];
    /** Bridges on each edge in the (only) solution. */
    solution: number[];
}

/** The nearest island to the right and below each island. */
export function edgesOf(size: number, islands: Island[]): Edge[] {
    const at = new Map(islands.map((island, i) => [island.cell, i]));
    const edges: Edge[] = [];
    islands.forEach((island, a) => {
        const r = Math.floor(island.cell / size);
        const c = island.cell % size;
        for (const horizontal of [true, false]) {
            const cells: number[] = [];
            for (let k = 1; ; k++) {
                const rr = horizontal ? r : r + k;
                const cc = horizontal ? c + k : c;
                if (rr >= size || cc >= size) break;
                const cell = rr * size + cc;
                const b = at.get(cell);
                if (b !== undefined) {
                    if (cells.length) edges.push({ a, b, horizontal, cells });
                    break;
                }
                cells.push(cell);
            }
        }
    });
    return edges;
}

export function crossingsOf(edges: Edge[]): number[][] {
    return edges.map((e, i) => {
        const mine = new Set(e.cells);
        return edges.flatMap((f, j) => (j !== i && f.horizontal !== e.horizontal && f.cells.some((cell) => mine.has(cell)) ? [j] : []));
    });
}

/** The islands joined by bridges (edges with at least one). */
export function connected(islands: number, edges: Edge[], bridges: number[]): boolean {
    const parent = Array.from({ length: islands }, (_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    edges.forEach((e, i) => bridges[i] > 0 && (parent[find(e.a)] = find(e.b)));
    return parent.every((_, i) => find(i) === find(0));
}

/** Every island has its number of bridges, none cross, all joined. */
export function solved(p: { islands: Island[]; edges: Edge[]; crossings: number[][] }, bridges: number[]): boolean {
    const counts = p.islands.map(() => 0);
    p.edges.forEach((e, i) => {
        counts[e.a] += bridges[i];
        counts[e.b] += bridges[i];
    });
    if (counts.some((n, i) => n !== p.islands[i].n)) return false;
    if (p.edges.some((_, i) => bridges[i] > 0 && p.crossings[i].some((j) => bridges[j] > 0))) return false;
    return connected(p.islands.length, p.edges, bridges);
}

/**
 * Counts the ways to bridge the islands, up to `limit` (depth-first with interval domains per edge: island
 * sums narrow them, a bridge clears the edges crossing it, a group of islands that can no longer reach the rest
 * is a dead end). Gives up (as „too many“) after `budget` steps.
 */
export function countSolutions(islands: Island[], edges: Edge[], crossings: number[][], limit = 2, budget = 60_000): { count: number; first: number[] | null } {
    const of = islands.map(() => [] as number[]);
    edges.forEach((e, i) => {
        of[e.a].push(i);
        of[e.b].push(i);
    });
    let count = 0;
    let first: number[] | null = null;
    let steps = 0;

    const propagate = (lo: number[], hi: number[]): boolean => {
        for (let changed = true; changed; ) {
            changed = false;
            for (let i = 0; i < islands.length; i++) {
                const n = islands[i].n;
                let sumLo = 0;
                let sumHi = 0;
                for (const e of of[i]) {
                    sumLo += lo[e];
                    sumHi += hi[e];
                }
                if (sumLo > n || sumHi < n) return false;
                for (const e of of[i]) {
                    const newLo = Math.max(lo[e], n - (sumHi - hi[e]));
                    const newHi = Math.min(hi[e], n - (sumLo - lo[e]));
                    if (newLo > newHi) return false;
                    if (newLo !== lo[e] || newHi !== hi[e]) {
                        sumLo += newLo - lo[e];
                        sumHi += newHi - hi[e];
                        lo[e] = newLo;
                        hi[e] = newHi;
                        changed = true;
                    }
                }
            }
            for (let e = 0; e < edges.length; e++) {
                if (lo[e] < 1) continue;
                for (const f of crossings[e]) {
                    if (lo[f] >= 1) return false;
                    if (hi[f] > 0) {
                        hi[f] = 0;
                        changed = true;
                    }
                }
            }
        }
        return true;
    };

    /** False when some group of joined islands has no way left to the others. */
    const canJoin = (lo: number[], hi: number[]): boolean => {
        const parent = islands.map((_, i) => i);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
        edges.forEach((e, i) => lo[i] >= 1 && (parent[find(e.a)] = find(e.b)));
        const open = new Set<number>();
        edges.forEach((e, i) => {
            if (hi[i] < 1) return;
            const x = find(e.a);
            const y = find(e.b);
            if (x !== y) open.add(x).add(y);
        });
        const groups = new Set(islands.map((_, i) => find(i)));
        if (groups.size === 1) return true;
        for (const g of groups) if (!open.has(g)) return false;
        return true;
    };

    const search = (lo: number[], hi: number[]): void => {
        if (count >= limit || ++steps > budget) return;
        if (!propagate(lo, hi) || !canJoin(lo, hi)) return;
        let pick = -1;
        for (let e = 0; e < edges.length; e++) if (lo[e] < hi[e] && (pick < 0 || hi[e] - lo[e] < hi[pick] - lo[pick])) pick = e;
        if (pick < 0) {
            if (!connected(islands.length, edges, lo)) return;
            count++;
            first ??= [...lo];
            return;
        }
        for (let v = hi[pick]; v >= lo[pick]; v--) {
            const l = [...lo];
            const h = [...hi];
            l[pick] = v;
            h[pick] = v;
            search(l, h);
        }
    };

    search(edges.map(() => 0), edges.map(() => 2));
    if (steps > budget) return { count: limit, first };
    return { count, first };
}

const pick = <T>(list: T[], random: () => number): T => list[Math.floor(random() * list.length)];

const DIRS = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
];

/** One grown network of islands and bridges, or null. */
function grow(level: Level, random: () => number): { islands: Island[]; links: Map<string, number> } | null {
    const { size } = level;
    const target = level.islands[0] + Math.floor(random() * (level.islands[1] - level.islands[0] + 1));
    const cells: number[] = [Math.floor(random() * size) * size + Math.floor(random() * size)];
    const isle = new Set(cells);
    const used = new Set<number>();
    const links = new Map<string, number>();
    const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
    const near = (cell: number) => {
        const r = Math.floor(cell / size);
        const c = cell % size;
        return DIRS.some(([dr, dc]) => r + dr >= 0 && r + dr < size && c + dc >= 0 && c + dc < size && isle.has((r + dr) * size + c + dc));
    };
    for (let tries = 0; tries < 3000 && cells.length < target; tries++) {
        const from = pick(cells, random);
        const [dr, dc] = pick(DIRS, random);
        const length = 2 + Math.floor(random() * (size / 2));
        const r = Math.floor(from / size);
        const c = from % size;
        const path: number[] = [];
        let end = -1;
        for (let k = 1; k <= length; k++) {
            const rr = r + dr * k;
            const cc = c + dc * k;
            if (rr < 0 || rr >= size || cc < 0 || cc >= size) break;
            const cell = rr * size + cc;
            if (isle.has(cell) || used.has(cell)) break;
            if (k === length) end = cell;
            else path.push(cell);
        }
        if (end < 0 || !path.length || near(end)) continue;
        cells.push(end);
        isle.add(end);
        for (const cell of path) used.add(cell);
        links.set(key(from, end), random() < 0.35 ? 2 : 1);
    }
    if (cells.length < level.islands[0]) return null;
    // a few loops: islands that already see each other across free water
    const islands: Island[] = cells.map((cell) => ({ cell, n: 0 }));
    for (const e of edgesOf(size, islands)) {
        const k = key(islands[e.a].cell, islands[e.b].cell);
        if (links.has(k) || random() > 0.3 || e.cells.some((cell) => used.has(cell))) continue;
        for (const cell of e.cells) used.add(cell);
        links.set(k, random() < 0.3 ? 2 : 1);
    }
    return { islands, links };
}

/** A new puzzle of a level with exactly one solution. */
export function makePuzzle(level: string, random: () => number = Math.random): Puzzle {
    const lv = LEVELS[level] ?? LEVELS.easy;
    let last: Puzzle | null = null;
    for (let attempt = 0; attempt < 200; attempt++) {
        const grown = grow(lv, random);
        if (!grown) continue;
        const islands = [...grown.islands].sort((x, y) => x.cell - y.cell);
        const edges = edgesOf(lv.size, islands);
        const key = (e: Edge) => {
            const a = islands[e.a].cell;
            const b = islands[e.b].cell;
            return a < b ? `${a}-${b}` : `${b}-${a}`;
        };
        const solution = edges.map((e) => grown.links.get(key(e)) ?? 0);
        edges.forEach((e, i) => {
            islands[e.a].n += solution[i];
            islands[e.b].n += solution[i];
        });
        const crossings = crossingsOf(edges);
        const puzzle = { size: lv.size, islands, edges, crossings, solution };
        last = puzzle;
        if (countSolutions(islands, edges, crossings).count === 1) return puzzle;
    }
    return last as Puzzle;
}
