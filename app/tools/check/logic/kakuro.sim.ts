/** „Какуро“: patterns, runs and sums, unique puzzles of every level and their speed, the moves, the machine. Run with `node tools/check/logic.mjs kakuro`. */
import { KakuroLogic } from '../../../src/game/kakuro/KakuroLogic';
import { createContext, peersOf, put } from '../../../src/game/kakuro/moves';
import { LEVELS, countKakuro, makeKakuro, makePattern, runsOf } from '../../../src/game/kakuro/rules';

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
    const random = seeded(2);
    let ok = 0;
    for (let i = 0; i < 50; i++) {
        const size = 8;
        const b = makePattern(size, LEVELS.medium.maxRun, LEVELS.medium.dark, random);
        const firstDark = Array.from({ length: size }, (_, k) => b[k] && b[k * size]).every(Boolean);
        const symmetric = b.every((v, j) => Math.floor(j / size) === 0 || j % size === 0 || v === b[(size - Math.floor(j / size)) * size + (size - (j % size))]);
        if (firstDark && symmetric && runsOf(size, b).every((r) => r.cells.length >= 2)) ok++;
    }
    check('patterns: the first row and column dark, symmetric, no run of one', ok === 50, `${ok}/50`);
}
for (const level of ['easy', 'medium', 'hard']) {
    const random = seeded(level.length * 13);
    let good = 0;
    let slowest = 0;
    let shown = 0;
    const N = 5;
    for (let i = 0; i < N; i++) {
        const t0 = Date.now();
        const p = makeKakuro(level, random);
        slowest = Math.max(slowest, Date.now() - t0);
        shown += p.givens.filter(Boolean).length;
        const sums = p.runs.every((r) => r.sum === r.cells.reduce((s, c) => s + p.solution[c], 0) && new Set(r.cells.map((c) => p.solution[c])).size === r.cells.length);
        const found: number[][] = [];
        if (sums && countKakuro(p, 2, found) === 1 && found[0].every((d, c) => p.blocks[c] || d === p.solution[c])) good++;
    }
    check(`${level}: sums right, no digit twice in a run, exactly one solution`, good === N, `${good}/${N}, ${(shown / N).toFixed(1)} digits shown, slowest ${slowest} ms`);
    check(`${level}: a puzzle is made in under 2 s here`, slowest < 2000);
}
{
    const p = makeKakuro('easy', seeded(5));
    let ctx = createContext({ puzzle: p });
    const cell = ctx.blocks.findIndex((b, i) => !b && !ctx.givens[i]);
    check('the peers of a cell are the cells of its two runs', peersOf(ctx, cell).every((c) => !ctx.blocks[c]) && peersOf(ctx, cell).length >= 2);
    ctx = put(ctx, cell, (p.solution[cell] % 9) + 1).context;
    check('a wrong digit is a mistake', ctx.mistakes === 1);
    const logic = new KakuroLogic();
    logic.start({ puzzle: p, level: 'easy' });
    p.blocks.forEach((b, c) => {
        if (!b && !p.givens[c]) logic.send({ type: 'PUT', cell: c, digit: p.solution[c] });
    });
    check('filling every white cell right wins', logic.snapshot?.hasTag('won') === true);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
