/** Cells in face-major order. Directions are right, down, left, up. */
export const EMPTY = -1;
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

/** The ray ends at this face's edge, never at the next row or face. */
export function blocker(cells: readonly number[], n: number, id: number, dir = cells[id]): number {
    if (!Number.isInteger(dir) || dir < 0 || dir > 3) return EMPTY;
    const base = id - id % (n * n);
    let x = id % n, y = Math.floor((id - base) / n);
    while (true) {
        x += DX[dir];
        y += DY[dir];
        if (x < 0 || x >= n || y < 0 || y >= n) return EMPTY;
        const next = base + y * n + x;
        if (cells[next] !== EMPTY) return next;
    }
}

/** Record a legal removal order on a full cube. Prefer rays through vacated
 * cells so later moves depend on earlier ones. Removal can only open paths. */
export function generate(n: number, level: number): number[] {
    let seed = Math.imul(level, 0x9e3779b1);
    const pick = (count: number) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return Math.floor(seed / 4294967296 * count);
    };
    const cells = Array(6 * n * n).fill(0) as number[];
    const working = cells.slice();
    for (let face = 0; face < 6; face++) {
        const first = face * n * n;
        for (let left = n * n; left > 0; left--) {
            const edge: number[] = [], opened: number[] = [];
            for (let id = first; id < first + n * n; id++) {
                if (working[id] === EMPTY) continue;
                for (let d = 0; d < 4; d++) {
                    if (blocker(working, n, id, d) !== EMPTY) continue;
                    const x = id % n + DX[d], y = Math.floor((id - first) / n) + DY[d];
                    const choices = x >= 0 && x < n && y >= 0 && y < n ? opened : edge;
                    choices.push(id * 4 + d);
                }
            }
            const choices = opened.length && (!edge.length || pick(5) !== 0) ? opened : edge;
            const move = choices[pick(choices.length)];
            const id = Math.floor(move / 4);
            cells[id] = move % 4;
            working[id] = EMPTY;
        }
    }
    return cells;
}
