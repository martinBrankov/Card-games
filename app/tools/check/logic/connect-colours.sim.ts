/** „Свържи цветовете“: full random paths, made puzzles, drawing (cutting, going back, joining), hints, a win. Run with `node tools/check/logic.mjs connect-colours`. */
import { ConnectColoursLogic } from '../../../src/game/connect-colours/ConnectColoursLogic';
import { createContext, down, enter, hint, up } from '../../../src/game/connect-colours/moves';
import { LEVELS, adjacent, makePuzzle, randomFullPath, solved } from '../../../src/game/connect-colours/rules';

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
    let ok = 0;
    for (let i = 0; i < 30; i++) {
        const n = 5 + (i % 5);
        const p = randomFullPath(n, random);
        if (new Set(p).size === n * n && p.every((c, k) => k === 0 || adjacent(n, p[k - 1], c))) ok++;
    }
    check('a random path goes through every square, step by step', ok === 30, `${ok}/30`);
}
for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 9);
    let ok = 0;
    let t = Date.now();
    for (let i = 0; i < 30; i++) {
        const p = makePuzzle(level, random);
        const [lo, hi] = LEVELS[level].colours;
        const fits = p.pairs.length >= lo && p.pairs.length <= hi && p.solution.every((s) => s.length >= 3) && solved(p.size, p.pairs, p.solution);
        if (fits && p.pairs.every((q) => !adjacent(p.size, q.a, q.b))) ok++;
    }
    t = (Date.now() - t) / 30;
    check(`${level}: 30 puzzles, the made way fills the board, no pair side by side`, ok === 30, `${ok}/30, ${t.toFixed(1)} ms each`);
}
{
    const p = makePuzzle('easy', seeded(5));
    let ctx = createContext({ puzzle: p });
    // draw every line as it was made
    for (const [c, path] of p.solution.entries()) {
        ctx = down(ctx, path[0]).context;
        for (const cell of path.slice(1)) ctx = enter(ctx, cell).context;
        ctx = up(ctx).context;
        check(`line ${c + 1} joins`, ctx.lines[c].length === path.length);
    }
    check('all lines drawn: won', ctx.won && ctx.moves === p.pairs.length);
    let cut = createContext({ puzzle: p });
    const [first, second] = p.solution;
    cut = down(cut, second[0]).context;
    for (const cell of second.slice(1, -1)) cut = enter(cut, cell).context;
    cut = up(cut).context;
    // a line back over its own squares gets shorter
    cut = down(cut, second[0]).context;
    cut = enter(cut, second[1]).context;
    cut = enter(cut, second[2]).context;
    cut = enter(cut, second[1]).context;
    check('going back shortens the line', cut.lines[1].length === 2);
    cut = up(cut).context;
    let h = createContext({ puzzle: p });
    for (let k = 0; k < 20 && !h.won; k++) h = hint(h).context;
    check('hints alone fill the board', h.won);
    void first;
}
{
    const p = makePuzzle('medium', seeded(8));
    const logic = new ConnectColoursLogic();
    logic.start({ puzzle: p, level: 'medium' });
    for (const path of p.solution) {
        logic.send({ type: 'DOWN', cell: path[path.length - 1] });
        for (const cell of [...path].reverse().slice(1)) logic.send({ type: 'ENTER', cell });
        logic.send({ type: 'UP' });
    }
    check('the machine wins (lines drawn from either dot)', logic.snapshot?.hasTag('won') === true);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
