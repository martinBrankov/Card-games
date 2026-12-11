/** „Убийствено судоку“: cages, the sum solver, unique puzzles of every level and their speed, the moves, the machine. Run with `node tools/check/logic.mjs killer-sudoku`. */
import { KillerSudokuLogic } from '../../../src/game/killer-sudoku/KillerSudokuLogic';
import { createContext, put } from '../../../src/game/killer-sudoku/moves';
import { LEVELS, countKiller, makeCages, makeKiller } from '../../../src/game/killer-sudoku/rules';
import { fullGrid, isSolved } from '../../../src/game/sudoku/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

{
    const random = seeded(3);
    const grid = fullGrid(random);
    const cages = makeCages(grid, 'medium', random);
    const cells = cages.flatMap((c) => c.cells);
    check('the cages cover every cell once', cells.length === 81 && new Set(cells).size === 81);
    check('no digit twice in a cage, the sums are right', cages.every((c) => new Set(c.cells.map((i) => grid[i])).size === c.cells.length && c.sum === c.cells.reduce((s, i) => s + grid[i], 0)));
    check('cage sizes keep to the level (a lone cell may join a neighbour)', cages.every((c) => c.cells.length <= LEVELS.medium.max + 1));
    const found: number[][] = [];
    const n = countKiller(grid, cages, 2, found);
    check('the full grid is the only solution of itself', n === 1 && found[0].join() === grid.join());
}
for (const level of ['easy', 'medium', 'hard']) {
    const random = seeded(level.length * 7);
    let unique = 0;
    let slowest = 0;
    let shown = 0;
    const N = level === 'hard' ? 3 : 5;
    for (let i = 0; i < N; i++) {
        const t0 = Date.now();
        const p = makeKiller(level, random);
        slowest = Math.max(slowest, Date.now() - t0);
        shown += p.puzzle.filter(Boolean).length;
        const found: number[][] = [];
        if (countKiller(p.puzzle, p.cages, 2, found) === 1 && found[0].join() === p.solution.join() && isSolved(p.solution)) unique++;
    }
    check(`${level}: every puzzle has exactly one solution`, unique === N, `${unique}/${N}, ${(shown / N).toFixed(1)} digits shown, slowest ${slowest} ms`);
    check(`${level}: a puzzle is made in under 3 s here`, slowest < 3000);
}
{
    const p = makeKiller('easy', seeded(9));
    let ctx = createContext({ puzzle: p, level: 'easy' });
    const empty = ctx.values.findIndex((v) => !v);
    const wrong = (p.solution[empty] % 9) + 1;
    ctx = put(ctx, empty, wrong).context;
    check('a wrong digit is a mistake, the cages stay', ctx.mistakes === 1 && ctx.cages.length === p.cages.length);
    ctx = put(ctx, empty, p.solution[empty]).context;
    check('the right digit stays', ctx.values[empty] === p.solution[empty]);
}
{
    const p = makeKiller('easy', seeded(12));
    const logic = new KillerSudokuLogic();
    logic.start({ puzzle: p, level: 'easy' });
    for (let cell = 0; cell < 81; cell++) if (!p.puzzle[cell]) logic.send({ type: 'PUT', cell, digit: p.solution[cell] });
    check('filling every cell right wins', logic.snapshot?.hasTag('won') === true);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
