/** „Мостове между острови“: edges and crossings, the solver, made puzzles (one solution each), taps, slides, undo, hints, a win. Run with `node tools/check/logic.mjs islands`. */
import { IslandsLogic } from '../../../src/game/islands/IslandsLogic';
import { createContext, hint, reset, swipe, tap, undo } from '../../../src/game/islands/moves';
import { LEVELS, connected, countSolutions, crossingsOf, edgesOf, makePuzzle, solved, type Island } from '../../../src/game/islands/rules';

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
    // 5 × 5: a(0,0) b(0,4) c(2,2)? → a–b across the top, c alone in the middle with d(4,2) below it and e(2,0) left of it
    const islands: Island[] = [
        { cell: 0, n: 2 },
        { cell: 4, n: 1 },
        { cell: 10, n: 2 },
        { cell: 12, n: 2 },
        { cell: 22, n: 1 },
    ];
    const edges = edgesOf(5, islands);
    const pairs = edges.map((e) => `${islands[e.a].cell}-${islands[e.b].cell}`).sort();
    check('edges: the nearest island right and below', pairs.join() === ['0-10', '0-4', '10-12', '12-22'].sort().join(), pairs.join());
    const crossings = crossingsOf(edgesOf(5, [{ cell: 2, n: 1 }, { cell: 10, n: 1 }, { cell: 14, n: 1 }, { cell: 22, n: 1 }]));
    check('a horizontal and a vertical way over the same water cross', crossings.flat().length === 2);
    const result = countSolutions(islands, edges, crossingsOf(edges));
    check('the solver finds the one way', result.count === 1 && result.first !== null && solved({ islands, edges, crossings: crossingsOf(edges) }, result.first), JSON.stringify(result.first));
    check('two islands of 1 joined alone are not all joined', !connected(3, [{ a: 0, b: 1, horizontal: true, cells: [] }], [1]));
}
for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 17);
    let ok = 0;
    let worst = 0;
    let t = Date.now();
    let sizes = '';
    for (let i = 0; i < 20; i++) {
        const s = Date.now();
        const p = makePuzzle(level, random);
        if (p.edges.some((edge) => !edge.cells.length)) check("Each bridge has room for a wooden span", false);
        worst = Math.max(worst, Date.now() - s);
        const count = countSolutions(p.islands, p.edges, p.crossings, 2, 400_000).count;
        const [lo, hi] = LEVELS[level].islands;
        if (count === 1 && solved(p, p.solution) && p.islands.length >= lo && p.islands.length <= hi && p.islands.every((x) => x.n >= 1 && x.n <= 8)) ok++;
        if (i < 5) sizes += `${p.islands.length} `;
    }
    t = (Date.now() - t) / 20;
    check(`${level}: 20 puzzles, one solution each`, ok === 20, `${ok}/20, ${t.toFixed(0)} ms avg, worst ${worst} ms, islands ${sizes}`);
}
{
    let c = createContext({ level: 'medium', random: seeded(5), now: 0 });
    const e = c.edges[0];
    const a = c.islands[e.a].cell;
    const b = c.islands[e.b].cell;
    c = tap(c, a).context;
    check('a tap picks an island', c.selected === e.a);
    let s = tap(c, b);
    c = s.context;
    check('a tap on a neighbour builds a bridge', c.bridges[0] === 1 && s.events[0]?.type === 'built');
    c = tap(c, e.cells[0]).context;
    check('a tap on the water between builds the second', c.bridges[0] === 2);
    c = swipe(c, a, e.horizontal ? 'right' : 'down').context;
    check('a slide from the island goes round to none', c.bridges[0] === 0);
    c = undo(c).context;
    check('undo brings the two back', c.bridges[0] === 2);
    const crossing = c.edges.findIndex((_, i) => c.crossings[i].length > 0);
    if (crossing >= 0) {
        let x = createContext({ level: 'medium', random: seeded(5), now: 0 });
        x = tap(tap(x, x.islands[x.edges[crossing].a].cell).context, x.islands[x.edges[crossing].b].cell).context;
        const other = x.crossings[crossing][0];
        s = tap(tap(x, x.islands[x.edges[other].a].cell).context, x.islands[x.edges[other].b].cell);
        check('a bridge across a built one is refused', s.context.bridges[other] === 0 && s.events.some((ev) => ev.type === 'blocked'));
    }
    c = reset(c).context;
    check('restart clears every bridge', c.bridges.every((x) => x === 0));
    let h = c;
    for (let k = 0; k < 200 && !h.won; k++) h = hint(h, 9000).context;
    check('hints alone solve it', h.won && h.finishedAt === 9000, `${h.hints} hints`);
}
{
    const logic = new IslandsLogic();
    logic.start({ level: 'hard', random: seeded(9) });
    const ctx = logic.snapshot!.context;
    ctx.edges.forEach((e, i) => {
        for (let k = 0; k < ctx.solution[i]; k++) logic.send({ type: 'TAP', cell: e.cells[0] });
    });
    check('the machine wins (the solution by taps on the water)', logic.snapshot?.hasTag('won') === true);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
