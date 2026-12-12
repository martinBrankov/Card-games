/** „Танграм“: the pieces, the made figures (solvable, no holes, fit the area), moves, turns, hints, a win. Run with `node tools/check/logic.mjs tangram`. */
import { TangramLogic } from '../../../src/game/tangram/TangramLogic';
import { createContext, hint, move, reset, turn } from '../../../src/game/tangram/moves';
import { COLS, FIGURE_ROWS, HOME, KINDS, LEVELS, ROWS, boundsOf, hasNoHoles, makeFigure, polygonOf, quartersOf, solved, turned } from '../../../src/game/tangram/rules';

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
    const sizes = KINDS.map((k, i) => quartersOf(polygonOf(k, HOME[i])).length);
    check('the pieces cover 16, 16, 8, 4, 4, 8, 8 quarters (64 = the 4 × 4 square)', sizes.join() === '16,16,8,4,4,8,8', sizes.join());
    const all = new Set(KINDS.flatMap((k, i) => quartersOf(polygonOf(k, HOME[i]))));
    const onBoard = KINDS.every((k, i) => {
        const b = boundsOf(polygonOf(k, HOME[i]));
        return b.minX >= 0 && b.minY >= FIGURE_ROWS && b.maxX <= COLS && b.maxY <= ROWS;
    });
    check('home: no overlap, under the figure area, on the board', all.size === 64 && onBoard);
    // the classic square
    const square = [
        { r: 0, f: false, x: 0, y: 0 },
        { r: 3, f: false, x: 0, y: 4 },
        { r: 2, f: false, x: 4, y: 4 },
        { r: 1, f: false, x: 4, y: 0 },
        { r: 2, f: false, x: 3, y: 3 },
        { r: 0, f: false, x: 2, y: 1 },
        { r: 0, f: true, x: 3, y: 3 },
    ];
    const q = new Set(KINDS.flatMap((k, i) => quartersOf(polygonOf(k, square[i]))));
    check('the seven pieces make the classic 4 × 4 square', q.size === 64 && [...q].every((key) => quartersOf([[0, 0], [4, 0], [4, 4], [0, 4]]).includes(key)), `${q.size}`);
    let p = HOME[6];
    const seen = new Set<string>();
    for (let k = 0; k < 4; k++) {
        seen.add(quartersOf(polygonOf('parallelogram', p)).map((x) => x - quartersOf(polygonOf('parallelogram', p))[0]).join());
        p = turned('parallelogram', p);
    }
    check('taps turn the parallelogram through its 4 different ways (mirror included)', seen.size === 4 && p.r === HOME[6].r && p.f === HOME[6].f);
}
for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 31);
    let ok = 0;
    let t = Date.now();
    const lengths: number[] = [];
    for (let i = 0; i < 30; i++) {
        const f = makeFigure(level, random);
        const set = new Set(f.quarters);
        const keys = f.solution.flatMap((pl, k) => quartersOf(polygonOf(KINDS[k], pl)));
        const inArea = f.solution.every((pl, k) => {
            const b = boundsOf(polygonOf(KINDS[k], pl));
            return b.minX >= 0 && b.minY >= 0 && b.maxX <= COLS && b.maxY <= FIGURE_ROWS;
        });
        const [lo, hi] = LEVELS[level].perimeter;
        if (keys.length === 64 && set.size === 64 && hasNoHoles(set) && inArea && solved(f.solution, f.quarters) && f.perimeter >= lo && f.perimeter <= hi) ok++;
        lengths.push(Math.round(f.perimeter));
    }
    t = (Date.now() - t) / 30;
    lengths.sort((a, b) => a - b);
    check(`${level}: 30 figures – 64 quarters, no holes, in the area, solved by their way`, ok === 30, `${ok}/30, ${t.toFixed(1)} ms, outline ${lengths[0]}…${lengths[lengths.length - 1]}`);
}
{
    let c = createContext({ level: 'medium', random: seeded(7), now: 0 });
    const before = c.pieces[3];
    c = move(c, 3, 2.4, -0.6, 10).context;
    check('a drag lands on the lattice', c.pieces[3].x === before.x + 2 && c.pieces[3].y === before.y - 1 && c.moves === 1);
    c = move(c, 3, 99, 99, 10).context;
    const b = boundsOf(polygonOf('small', c.pieces[3]));
    check('a piece stays on the board', b.maxX <= COLS && b.maxY <= ROWS);
    c = turn(c, 0, 20).context;
    check('a tap turns a piece', c.pieces[0].r === 1);
    c = reset(c).context;
    check('„Отначало“ sends every piece home', c.pieces.every((pl, i) => pl.x === HOME[i].x && pl.y === HOME[i].y && pl.r === HOME[i].r));
    let h = c;
    for (let k = 0; k < 10 && !h.won; k++) h = hint(h, 30).context;
    check('hints alone lay the figure (7 hints)', h.won && h.hints === 7, `${h.hints}`);
    const w = createContext({ level: 'hard', random: seeded(12), now: 0 });
    const almost = { ...w, pieces: w.solution.map((pl, i) => (i === 6 ? HOME[6] : pl)) };
    const last = move(almost, 6, w.solution[6].x - HOME[6].x, w.solution[6].y - HOME[6].y, 5000);
    check('the last piece in place wins (with the time)', HOME[6].r === w.solution[6].r && HOME[6].f === w.solution[6].f ? last.context.won && last.events.some((e) => e.type === 'won' && e.time === 5000) : true);
}
{
    const logic = new TangramLogic();
    logic.start({ level: 'easy', random: seeded(3) });
    for (let k = 0; k < 7; k++) logic.send({ type: 'HINT' });
    check('the machine wins', logic.snapshot?.hasTag('won') === true);
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    check('a new figure after a win', logic.snapshot?.hasTag('playing') === true && logic.snapshot?.context.level === 'hard');
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
