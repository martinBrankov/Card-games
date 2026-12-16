import { change, start } from '../../../src/game/arrow-cube/moves';
import { blocker, EMPTY } from '../../../src/game/arrow-cube/rules';

function check(ok: boolean, what: string) {
    if (!ok) throw Error(what);
}

// The first head faces right across two gaps. Only the middle of path 1 is in its way.
const board = start(1);
board.paths = [[18, 17, 9, 8, 16, 24], [5, 13, 21, 29, 28, 36], [26, 27, 35, 43, 42, 34]];
board.cells.fill(EMPTY);
board.paths.forEach((path, i) => path.forEach(id => board.cells[id] = i));
board.remaining = board.paths.length;
for (const id of board.paths[0]) {
    const blocked = change(board, { type: 'tap', id });
    check(blocked.cells === board.cells && blocked.remaining === 3 && blocked.effect.kind === 'blocked'
        && blocked.effect.obstacle === 21, 'a distant body stops the whole path');
}
const open = change(board, { type: 'tap', id: 36 });
check(open.remaining === 2 && board.paths[1].every(id => open.cells[id] === EMPTY), 'tap tail to remove entire arrow');
check(change(open, { type: 'tap', id: 9 }).remaining === 1, 'bend unlocked after obstacle leaves');
check(change(open, { type: 'tap', id: 36 }) === open, 'empty square');
check(change(open, { type: 'next' }) === open, 'no level skip');
const edge = Array<number>(384).fill(0);
check(blocker(edge, 8, [7, 6]) === EMPTY && blocker(edge, 8, [8, 9]) === EMPTY, 'no row wrap');
check(blocker(edge, 8, [64, 72]) === EMPTY && blocker(edge, 8, [56, 48]) === EMPTY, 'no face wrap');

for (let level = 1; level <= 150; level++) {
    let state = start(level);
    const { paths, size } = state;
    check(size === (level < 4 ? 8 : level < 8 ? 10 : 12), 'grid progression');
    check(JSON.stringify(paths) === JSON.stringify(change(state, { type: 'restart' }).paths), 'repeatable');
    const seen = new Set<number>();
    for (const [i, path] of paths.entries()) {
        let turns = 0;
        for (const [j, id] of path.entries()) {
            check(!seen.has(id) && state.cells[id] === i, 'unique cell owner');
            seen.add(id);
            check(Math.floor(id / (size * size)) === Math.floor(path[0] / (size * size)), 'one face per path');
            if (j === 0) continue;
            const prev = path[j - 1];
            check(Math.abs(id % size - prev % size) + Math.abs(Math.floor(id / size) - Math.floor(prev / size)) === 1, 'adjacent');
            if (j > 1 && id - prev !== prev - path[j - 2]) turns++;
        }
        check(path.length >= 6 && turns >= 2, 'long and bent');
    }
    for (let face = 0; face < 6; face++) {
        const local = paths.filter(([head]) => Math.floor(head / (size * size)) === face);
        check(local.some(p => blocker(state.cells, size, p) === EMPTY), 'each face has an exit');
        check(local.some(p => blocker(state.cells, size, p) !== EMPTY), 'each face has a dependency');
    }
    while (state.remaining) {
        const { cells, remaining } = state;
        const legal = paths.filter(path => cells[path[0]] >= 0 && blocker(cells, size, path) === EMPTY);
        check(legal.length > 0, 'solvable');
        const { effect } = change(state, { type: 'hint', face: remaining % 6 });
        check(effect.kind === 'hint' && legal.some(p => p[0] === effect.id), 'legal hint');
        const path = legal[(level * remaining) % legal.length];
        state = change(state, { type: 'tap', id: path[(level + remaining) % path.length] });
        check(state.remaining === remaining - 1 && path.every(id => state.cells[id] === EMPTY), 'one complete path removed');
    }
    check(state.cells.every(d => d === EMPTY) && change(state, { type: 'next' }).level === level + 1, 'next level');
}
console.log('✓ Arrow cube: multi-cell path geometry, obstacles, borders, hints and complete play through 150 levels');
