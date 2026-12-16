import { change, start } from '../../../src/game/arrow-cube/moves';
import { blocker, EMPTY, routeFor } from '../../../src/game/arrow-cube/rules';
import { advance, EXIT, exitRoute, faceOfCell, heading } from '../../../src/components/CubeSurface';
import { project } from '../../../src/components/CubeProjection';

function check(ok: boolean, what: string) {
    if (!ok) throw Error(what);
}

// Recover edge length from projected area after removing foreshortening.
// The silhouette may change, but its centre and the cube's scale must not.
for (const [width, height, cx, cy] of [[365, 470, 195, 350], [640, 614, 382, 338]]) {
    const n = 8;
    const side = project(0, 0, width, height, cx, cy, n)[0].u.x * n;
    for (let i = 0; i < 48; i++) {
        for (let j = -12; j <= 12; j++) {
            const faces = project(i * Math.PI / 24, j * Math.PI / 24, width, height, cx, cy, n);
            const xs: number[] = [], ys: number[] = [];
            for (const { origin, u, v, depth } of faces) {
                const edge = n * Math.sqrt((u.x * v.y - u.y * v.x) / depth);
                check(Math.abs(edge - side) < 1e-6, 'fixed scale at every angle');
                for (const x of [0, n]) for (const y of [0, n]) {
                    xs.push(origin.x + x * u.x + y * v.x - cx);
                    ys.push(origin.y + x * u.y + y * v.y - cy);
                }
            }
            check(Math.abs(Math.max(...xs) + Math.min(...xs)) < 1e-6, 'fixed horizontal centre');
            check(Math.abs(Math.max(...ys) + Math.min(...ys)) < 1e-6, 'fixed vertical centre');
            check(Math.max(...xs) <= width / 2 + 1e-6 && Math.max(...ys) <= height / 2 + 1e-6, 'cube fits');
        }
    }
}

for (const n of [8, 10, 12]) {
    const area = n * n;
    for (let id = 0; id < 6 * area; id++) {
        for (let d = 0; d < 4; d++) {
            const next = advance(id, d, n);
            check(next.id >= 0 && next.id < 6 * area && heading(id, next.id, n) === d, 'neighbour heading');
            const reverse = advance(next.id, (next.dir + 2) % 4, n);
            check(reverse.id === id && reverse.dir === (d + 2) % 4, 'seam round trip');
            if (faceOfCell(id, n) === EXIT) continue;
            const route = exitRoute(id, d, n);
            if (faceOfCell(id, n) !== 5 && d % 2 === 0) {
                check(!route.length, 'horizontal loop cannot escape through a wall');
                continue;
            }
            const yellow = route.filter(cell => faceOfCell(cell, n) === EXIT);
            check(yellow.length === n && route.at(-n) === yellow[0], 'all exit cells at the end');
            const stride = yellow[1] - yellow[0];
            check([1, n].includes(Math.abs(stride)) && yellow.every((x, i) => x === yellow[0] + i * stride), 'full straight traversal');
            const beyond = advance(yellow[n - 1], heading(yellow[n - 2], yellow[n - 1], n), n);
            check(faceOfCell(beyond.id, n) !== EXIT, 'exit is at far edge');
        }
    }
}

// A downward arrow crosses the underside, the opposite wall and then all of yellow.
const sample = start(1);
const path = [49, 41, 33, 32, 24, 287, 286, 285];
const route = routeFor(path, 8);
check(new Set(route.map(id => faceOfCell(id, 8))).size === 4, 'four faces on one ray');
for (const id of route) {
    const cells = Array<number>(384).fill(EMPTY);
    cells[id] = 1;
    check(blocker(cells, 8, path) === id, 'every point through the far edge can block');
}
const other = sample.paths.find(p => blocker(sample.cells, 8, p) >= 0)!;
for (const id of other) {
    const stopped = change(sample, { type: 'tap', id });
    check(stopped.effect.kind === 'blocked' && stopped.cells === sample.cells && stopped.remaining === sample.remaining, 'blocked on any segment');
}
check(change(sample, { type: 'next' }) === sample, 'no level skip');

for (let level = 1; level <= 150; level++) {
    let state = start(level);
    const { paths, size } = state;
    check(size === (level < 4 ? 8 : level < 8 ? 10 : 12), 'grid progression');
    check(JSON.stringify(paths) === JSON.stringify(change(state, { type: 'restart' }).paths), 'repeatable');
    const seen = new Set<number>();
    for (const [i, arrow] of paths.entries()) {
        const faces = new Set(arrow.map(id => faceOfCell(id, size)));
        check(faces.size >= 2 && !faces.has(EXIT), 'all arrows wrap, exit stays open');
        let turns = 0, dir = -1;
        for (const [j, id] of arrow.entries()) {
            check(!seen.has(id) && state.cells[id] === i, 'unique cell owner');
            seen.add(id);
            if (!j) continue;
            const prev = arrow[j - 1], d = heading(prev, id, size);
            check(d >= 0 && advance(prev, d, size).id === id, 'connected through folds');
            if (j > 1 && dir !== d) turns++;
            dir = advance(prev, d, size).dir;
        }
        check(arrow.length >= 8 && turns >= 2, 'long and bent');
    }
    check(new Set([...seen].map(id => faceOfCell(id, size))).size === 5, 'all five playable surfaces');
    while (state.remaining) {
        const { cells, remaining } = state;
        const legal = paths.filter(p => cells[p[0]] >= 0 && blocker(cells, size, p) === EMPTY);
        check(legal.length > 0, 'solvable');
        const { effect } = change(state, { type: 'hint', face: remaining % 6 });
        check(effect.kind === 'hint' && legal.some(p => p[0] === effect.id), 'legal hint');
        const chosen = legal[(level * remaining) % legal.length];
        state = change(state, { type: 'tap', id: chosen[(level + remaining) % chosen.length] });
        check(state.remaining === remaining - 1 && chosen.every(id => state.cells[id] === EMPTY), 'entire path removed');
        check(state.effect.kind === 'fly' && state.effect.track.slice(-size).every(id => faceOfCell(id, size) === EXIT), 'full yellow transit');
        check(change(state, { type: 'tap', id: chosen[0] }) === state, 'empty tap');
    }
    check(state.cells.every(d => d === EMPTY) && change(state, { type: 'next' }).level === level + 1, 'win');
}
console.log('✓ Arrow cube: every seam and exit lane, wrapped blockers and 150 solved levels');
