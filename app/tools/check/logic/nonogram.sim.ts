/** „Японски кръстословици“: runs, the line solver, our pictures, made puzzles, marking, hints, a win. Run with `node tools/check/logic.mjs nonogram`. */
import { NonogramLogic } from '../../../src/game/nonogram/NonogramLogic';
import { createContext, doneLines, hint, mark, undo } from '../../../src/game/nonogram/moves';
import { LEVELS, PICTURES, cluesOf, lineSolve, makeNonogram, runsOf } from '../../../src/game/nonogram/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

check('runs of a line', runsOf([true, true, false, true, false, false, true, true, true]).join() === '2,1,3' && runsOf([false, false]).length === 0);
{
    const bad: string[] = [];
    for (const [size, list] of Object.entries(PICTURES))
        for (const p of list) {
            const n = Number(size);
            const sol = p.rows.join('').split('').map((c) => c === '#');
            const cl = cluesOf(sol, n);
            if (p.rows.length !== n || p.rows.some((r) => r.length !== n) || lineSolve(n, cl.rows, cl.cols)?.join() !== sol.join()) bad.push(p.name);
        }
    check('our pictures are square and solved by lines alone (so unique)', bad.length === 0, bad.join(', '));
}
for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 11);
    let ok = 0;
    for (let i = 0; i < 20; i++) {
        const p = makeNonogram(level, random);
        const solved = lineSolve(p.size, p.rows, p.cols);
        if (solved?.join() === p.solution.join() && p.rows.every((r) => r.length <= LEVELS[level].slots) && p.cols.every((c) => c.length <= LEVELS[level].slots)) ok++;
    }
    check(`${level}: 20 puzzles, each solved by lines to its picture, numbers fit the strips`, ok === 20, `${ok}/20`);
}
{
    const p = makeNonogram('easy', seeded(3));
    let ctx = createContext({ puzzle: p, now: 0 });
    const filled = p.solution.flatMap((on, i) => (on ? [i] : []));
    ctx = mark(ctx, [filled[0]], 1).context;
    check('a mark goes on; undo takes it back', ctx.marks[filled[0]] === 1 && undo(ctx).context.marks[filled[0]] === 0);
    ctx = mark(ctx, filled, 1, 9000).context;
    check('all the picture\'s squares filled: solved, every line done', ctx.finishedAt === 9000 && doneLines(ctx).rows.every(Boolean) && doneLines(ctx).cols.every(Boolean));
    let h = createContext({ puzzle: p, now: 0 });
    for (let k = 0; k < 40 && !h.finishedAt; k++) h = hint(h).context;
    check('hints alone finish the picture', h.finishedAt !== null);
}
{
    const p = makeNonogram('medium', seeded(5));
    const logic = new NonogramLogic();
    logic.start({ puzzle: p, level: 'medium' });
    logic.send({ type: 'MARK', cells: p.solution.flatMap((on, i) => (on ? [i] : [])), mark: 1 });
    check('the machine wins when the picture is filled', logic.snapshot?.hasTag('won') === true);
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    check('a new game of hard: 12 × 12', logic.snapshot?.context.size === 12 && logic.snapshot.hasTag('playing'));
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
