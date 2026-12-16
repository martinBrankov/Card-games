import { change, start } from '../../../src/game/arrow-cube/moves';
import { blocker, EMPTY } from '../../../src/game/arrow-cube/rules';

function check(ok: boolean, what: string) {
    if (!ok) throw Error(what);
}

const row = start(1);
row.cells.fill(EMPTY);
row.cells[0] = 0;
row.cells[2] = 0;
row.cells[3] = 2;
row.cells[9] = 0;
row.remaining = 4;
const blocked = change(row, { type: 'tap', id: 0 });
check(blocked.cells === row.cells && blocked.remaining === 4 && blocked.effect.kind === 'blocked'
    && blocked.effect.obstacle === 2, 'a distant arrow blocks through a gap');
const open = change(blocked, { type: 'tap', id: 2 });
check(open.remaining === 3 && open.cells[2] === EMPTY && open.cells[3] === 2, 'no row wrap');
check(change(open, { type: 'tap', id: 0 }).remaining === 2, 'unlocked path');
check(change(open, { type: 'tap', id: 2 }) === open, 'empty cell');
check(blocker(row.cells, 3, 0, 3) === EMPTY && blocker(row.cells, 3, 3, 1) === EMPTY, 'no face wrap');
check(change(open, { type: 'next' }) === open, 'no level skip');

for (let level = 1; level <= 150; level++) {
    let board = start(level);
    check(board.cells.length === board.size ** 2 * 6, 'six full faces');
    check(String(board.cells) === String(change(board, { type: 'restart' }).cells), 'repeatable');
    while (board.remaining) {
        const { cells, size, remaining } = board;
        const legal = cells.map((d, id) => d >= 0 && blocker(cells, size, id) === EMPTY ? id : EMPTY).filter(i => i !== EMPTY);
        check(legal.length > 0, 'solvable');
        const { effect } = change(board, { type: 'hint', face: remaining % 6 });
        check(effect.kind === 'hint' && legal.includes(effect.id), 'legal hint');
        board = change(board, { type: 'tap', id: legal[(level * remaining) % legal.length] });
        check(board.remaining === remaining - 1, 'one removal');
    }
    check(board.cells.every(d => d === EMPTY) && change(board, { type: 'next' }).level === level + 1, 'next level');
}
console.log('✓ Arrow cube: obstacles, borders, hints and complete play through 150 levels');
