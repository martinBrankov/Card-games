/** A path starts at the arrowhead. Every occupied cell stores the index of its path. */
export const EMPTY = -1;
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

function step(id: number, dir: number, n: number): number {
    const x = id % n + DX[dir], y = Math.floor(id / n) % n + DY[dir];
    return x < 0 || x >= n || y < 0 || y >= n ? EMPTY : id + DX[dir] + n * DY[dir];
}

/** Follow the last straight segment to the edge of this face. Return the first
 * occupied square, whether it belongs to a head, a bend or a tail. */
export function blocker(cells: readonly number[], n: number, path: readonly number[]): number {
    const dir = [1, n, -1, -n].indexOf(path[0] - path[1]);
    if (dir < 0) return EMPTY;
    let id = step(path[0], dir, n);
    while (id !== EMPTY && cells[id] === EMPTY) id = step(id, dir, n);
    return id;
}

type PickIndex = (count: number) => number;

/** Grow from head to tail, favouring runs of two or three squares between turns. */
function trace(head: number, dir: number, n: number, used: Uint8Array, pick: PickIndex): number[] {
    const path = [head, step(head, dir, n)];
    const limit = n + pick(7);
    let run = 1, turns = 0;
    while (path.length < limit) {
        const first = pick(2) ? 1 : 3;
        const straight = run < 4 && pick(10) < (run === 1 ? 8 : 4);
        const choices = straight ? [0, first, 4 - first] : [first, 4 - first, 0];
        let advanced = false;
        for (const turn of choices) {
            const d = (dir + turn) % 4;
            const id = step(path[path.length - 1], d, n);
            if (id === EMPTY || used[id] || path.includes(id)) continue;
            if (turn) turns++;
            run = turn ? 1 : run + 1;
            path.push(id);
            dir = d;
            advanced = true;
            break;
        }
        if (!advanced) break;
    }
    return turns >= 2 && path.length >= 6 ? path : [];
}

/** A head can point only over previously placed paths. Removing them in
 * placement order always works, and every other legal removal is safe. */
function layout(n: number, pick: PickIndex) {
    const used = new Uint8Array(n * n);
    const paths: number[][] = [];
    let coverage = 0, exits = 0;
    while (coverage <= n * n - 6) {
        const unlocked: number[] = [], edge: number[] = [];
        for (let head = 0; head < used.length; head++) {
            if (used[head]) continue;
            for (let d = 0; d < 4; d++) {
                const neck = step(head, d, n);
                if (neck === EMPTY || used[neck]) continue;
                const outward = (d + 2) % 4;
                const front = step(head, outward, n);
                let ray = front;
                while (ray !== EMPTY && used[ray]) ray = step(ray, outward, n);
                if (ray === EMPTY) (front === EMPTY ? edge : unlocked).push(head * 4 + d);
            }
        }
        let path: number[] = [];
        for (let attempt = 0; attempt < 36 && (unlocked.length || edge.length); attempt++) {
            const options = unlocked.length && (!edge.length || pick(7) !== 0) ? unlocked : edge;
            const index = pick(options.length);
            const move = options[index];
            path = trace(Math.floor(move / 4), move % 4, n, used, pick);
            if (path.length) {
                if (options === edge) exits++;
                break;
            }
            options.splice(index, 1);
        }
        if (!path.length) break;
        paths.push(path);
        for (const id of path) used[id] = 1;
        coverage += path.length;
    }
    return { paths, score: coverage + 2 * paths.length - 3 * exits };
}

/** Choose a dense reproducible arrangement independently for each face. */
export function generate(n: number, level: number) {
    let seed = Math.imul(level, 0x9e3779b1);
    const pick = (count: number) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return Math.floor(seed / 4294967296 * count);
    };
    const cells = Array<number>(6 * n * n).fill(EMPTY);
    const paths: number[][] = [];
    for (let face = 0; face < 6; face++) {
        let best = layout(n, pick);
        for (let i = 1; i < 6; i++) {
            const candidate = layout(n, pick);
            if (candidate.score > best.score) best = candidate;
        }
        for (const local of best.paths) {
            const path = local.map(id => id + face * n * n);
            for (const id of path) cells[id] = paths.length;
            paths.push(path);
        }
    }
    return { cells, paths };
}
