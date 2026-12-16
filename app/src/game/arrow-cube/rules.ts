import { advance, EXIT, exitRoute, faceOfCell, heading } from '../../components/CubeSurface';

export const EMPTY = -1;

export function routeFor(path: readonly number[], n: number) {
    return exitRoute(path[0], (heading(path[0], path[1], n) + 2) % 4, n);
}

/** Check the whole journey, including hidden faces and the last yellow square. */
export function blocker(cells: readonly number[], n: number, path: readonly number[]): number {
    const route = routeFor(path, n);
    if (!route.length) return path[0];
    return route.find(id => cells[id] !== EMPTY) ?? EMPTY;
}

type PickIndex = (count: number) => number;
interface Lane { head: number; back: number; route: number[]; across: boolean }

/** Every lane ends with a complete row or column of the exit face. */
function lanesFor(n: number) {
    const lanes: Lane[] = [];
    for (let head = 0; head < 6 * n * n; head++) {
        const face = faceOfCell(head, n);
        if (face === EXIT) continue;
        for (const dir of face === 5 ? [0, 1, 2, 3] : [1, 3]) {
            const back = (dir + 2) % 4;
            if (faceOfCell(advance(head, back, n).id, n) === EXIT) continue;
            const route = exitRoute(head, dir, n).slice(0, -n);
            lanes.push({ head, back, route, across: route.some(id => faceOfCell(id, n) !== face) });
        }
    }
    return lanes;
}

/** Trace backwards from the head, keeping the approach to the exit clear.
 * Each accepted arrow has a continuous body on at least two faces. */
function trace(lane: Lane, n: number, used: Uint8Array, pick: PickIndex): number[] {
    let cursor = advance(lane.head, lane.back, n);
    const path = [lane.head, cursor.id];
    const limit = n + 4 + pick(n + 3);
    const face = faceOfCell(lane.head, n);
    let run = 1, turns = 0, folded = faceOfCell(cursor.id, n) !== face;
    while (path.length < limit) {
        const first = pick(2) ? 1 : 3;
        const straight = run < 5 && pick(10) < (run === 1 ? 8 : 5);
        const choices = straight ? [0, first, 4 - first] : [first, 4 - first, 0];
        let advanced = false;
        for (const turn of choices) {
            const next = advance(cursor.id, (cursor.dir + turn) % 4, n);
            if (used[next.id] || path.includes(next.id) || lane.route.includes(next.id)) continue;
            if (turn) turns++;
            run = turn ? 1 : run + 1;
            path.push(next.id);
            folded ||= faceOfCell(next.id, n) !== face;
            cursor = next;
            advanced = true;
            break;
        }
        if (!advanced) break;
    }
    return folded && turns >= 2 && path.length >= 8 ? path : [];
}

/** Reserve each route before placing subsequent arrows. Its only possible
 * blockers are earlier paths, so placement order is a solution. */
function layout(n: number, lanes: Lane[], pick: PickIndex) {
    const used = new Uint8Array(6 * n * n);
    used.fill(1, EXIT * n * n, (EXIT + 1) * n * n);
    const paths: number[][] = [];
    let score = 0;
    while (true) {
        const choices: Lane[][] = [[], [], [], []];
        const cross: Lane[] = [];
        for (const lane of lanes) {
            if (used[lane.head] || used[advance(lane.head, lane.back, n).id]) continue;
            let gaps = 0;
            for (const id of lane.route) if (!used[id]) gaps++;
            const rank = !lane.route.length ? 1 : gaps === 0 ? 0 : gaps <= 2 ? 1 : gaps <= n ? 2 : 3;
            choices[rank].push(lane);
            if (lane.across && gaps <= n) cross.push(lane);
        }
        let placed = false;
        for (let attempt = 0; attempt < 110; attempt++) {
            let options = choices.find(bucket => bucket.length);
            if (!options) break;
            if (!paths.length && attempt < 30) {
                options = choices[1].filter(l => faceOfCell(l.head, n) === 0 && l.back === 1 && l.route.length > 0 && l.head % n >= n / 2);
            } else if (paths.length > 1 && pick(3) === 0) {
                if (cross.length) options = cross;
            }
            if (!options.length) continue;
            const index = pick(options.length);
            const lane = options[index];
            const path = trace(lane, n, used, pick);
            // The first move is visible across the two sides facing the player.
            if (!paths.length && attempt < 30 && !path.some(id => faceOfCell(id, n) === 1)) continue;
            if (!path.length) {
                if (attempt % 3 === 0) options.splice(index, 1);
                continue;
            }
            if (lane.across && lane.route.some(id => used[id] === 2 && faceOfCell(id, n) !== faceOfCell(lane.head, n))) score += n;
            for (const id of lane.route) if (!used[id]) used[id] = 1;
            for (const id of path) used[id] = 2;
            paths.push(path);
            score += path.length;
            placed = true;
            break;
        }
        if (!placed) break;
    }
    return { paths, score };
}

export function generate(n: number, level: number) {
    let seed = Math.imul(level, 0x9e3779b1);
    const pick = (count: number) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return Math.floor(seed / 4294967296 * count);
    };
    const lanes = lanesFor(n);
    let best = layout(n, lanes, pick);
    for (let i = 1; i < 4; i++) {
        const candidate = layout(n, lanes, pick);
        if (candidate.score > best.score) best = candidate;
    }
    const cells = Array<number>(6 * n * n).fill(EMPTY);
    best.paths.forEach((path, i) => { for (const id of path) cells[id] = i; });
    return { cells, paths: best.paths };
}
