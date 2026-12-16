/** Face order is shared with the camera: front, right, top, back, left, bottom. */
export type Vector = [number, number, number];
const X: Vector = [1, 0, 0], Y: Vector = [0, 1, 0], Z: Vector = [0, 0, 1];
const NX: Vector = [-1, 0, 0], NY: Vector = [0, -1, 0], NZ: Vector = [0, 0, -1];
export const AXES = [[Z, X, Y], [X, NZ, Y], [NY, X, Z], [NZ, NX, Y], [NX, Z, Y], [Y, X, NZ]];
export const EXIT = 2;
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export const faceOfCell = (id: number, n: number) => Math.floor(id / (n * n));

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const directions = AXES.map(([, u, v]) => [u, v, u.map(x => -x) as Vector, v.map(x => -x) as Vector]);

/** At a fold the heading becomes the adjacent normal, then turns along
 * the negative old normal. Reverse the edge coordinate for opposing axes. */
const edges = AXES.map(([normal, u, v], face) => directions[face].map((heading, d) => {
    const next = AXES.findIndex(([axis]) => dot(axis, heading) === 1);
    const dir = directions[next].findIndex(axis => dot(axis, normal) === -1);
    const mirror = dot(d % 2 ? u : v, AXES[next][dir % 2 ? 1 : 2]) < 0;
    return { next, dir, mirror };
}));

export function advance(id: number, d: number, n: number) {
    const x = id % n, y = Math.floor(id / n) % n;
    const nx = x + DX[d], ny = y + DY[d];
    if (nx >= 0 && nx < n && ny >= 0 && ny < n) return { id: id + DX[d] + n * DY[d], dir: d };
    const { next, dir, mirror } = edges[faceOfCell(id, n)][d];
    const along = d % 2 ? x : y;
    const t = mirror ? n - 1 - along : along;
    const col = dir % 2 ? t : dir === 0 ? 0 : n - 1;
    const row = dir % 2 ? (dir === 1 ? 0 : n - 1) : t;
    return { id: (next * n + row) * n + col, dir };
}

export function heading(from: number, to: number, n: number): number {
    if (faceOfCell(from, n) === faceOfCell(to, n)) return [1, n, -1, -n].indexOf(to - from);
    return edges[faceOfCell(from, n)].findIndex(edge => edge.next === faceOfCell(to, n));
}

/** Continue straight around folds. Only the edge opposite the entry
 * on yellow is open. An equatorial loop can never reach that face. */
export function exitRoute(head: number, dir: number, n: number): number[] {
    const route: number[] = [];
    let cursor = { id: head, dir };
    for (let i = 0; i < 4 * n; i++) {
        const next = advance(cursor.id, cursor.dir, n);
        if (faceOfCell(cursor.id, n) === EXIT && faceOfCell(next.id, n) !== EXIT) return route;
        if (next.id === head) break;
        route.push(next.id);
        cursor = next;
    }
    return [];
}
