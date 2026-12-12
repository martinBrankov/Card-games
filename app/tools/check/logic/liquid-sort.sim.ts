/** „Сортирай течностите“: pouring, made puzzles (solvable, fast), taps, undo / restart / extra tube, hints, a win. Run with `node tools/check/logic.mjs liquid-sort`. */
import { LiquidSortLogic } from '../../../src/game/liquid-sort/LiquidSortLogic';
import { addTube, createContext, hint, reset, tap, undo } from '../../../src/game/liquid-sort/moves';
import { LEVELS, canPour, complete, makePuzzle, pour, runOf, solve, sorted, type Tubes } from '../../../src/game/liquid-sort/rules';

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
    const tubes: Tubes = [[0, 1, 1], [2, 1], [], [0, 0, 0, 0]];
    check('the top run pours as much as fits', pour(tubes, 0, 1).count === 2 && pour(tubes, 0, 1).tubes[1].join() === '2,1,1,1' && pour(tubes, 0, 1).tubes[0].join() === '0');
    check('onto another colour or a full tube: no', !canPour(tubes, 1, 3) && !canPour([[0], [1]], 0, 1) && canPour(tubes, 1, 2));
    check('run, complete, sorted', runOf([0, 1, 1]) === 2 && complete([3, 3, 3, 3]) && !complete([3, 3, 3]) && sorted([[1, 1, 1, 1], []]) && !sorted([[1, 1, 1], [1]]));
}
for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 13);
    let ok = 0;
    let worst = 0;
    let t = Date.now();
    for (let i = 0; i < 30; i++) {
        const s = Date.now();
        const tubes = makePuzzle(level, random);
        worst = Math.max(worst, Date.now() - s);
        const { colours, empty } = LEVELS[level];
        const counts = new Map<number, number>();
        for (const c of tubes.flat()) counts.set(c, (counts.get(c) ?? 0) + 1);
        const fair = tubes.length === colours + empty && counts.size === colours && [...counts.values()].every((n) => n === 4) && tubes.every((tb) => runOf(tb) < 3);
        let way = tubes;
        const path = solve(tubes) ?? [];
        for (const m of path) way = pour(way, m.from, m.to).tubes;
        if (fair && path.length && sorted(way)) ok++;
    }
    t = (Date.now() - t) / 30;
    check(`${level}: 30 puzzles fair and solved by their way`, ok === 30, `${ok}/30, ${t.toFixed(1)} ms each, worst ${worst} ms`);
}
{
    const tubes: Tubes = [[0, 1, 0, 1], [1, 0, 1, 0], [], []];
    let c = createContext({ tubes });
    c = tap(c, 2).context;
    check('an empty tube is not picked', c.selected === -1);
    c = tap(c, 0).context;
    check('a tap picks a tube', c.selected === 0);
    c = tap(c, 0).context;
    check('a second tap puts it down', c.selected === -1);
    c = tap(tap(c, 0).context, 1).context;
    check('a pour that is not allowed picks the other tube', c.selected === 1 && c.moves === 0);
    const step = tap(c, 2);
    c = step.context;
    check('a pour into an empty tube', c.tubes[2].join() === '0' && c.tubes[1].join() === '1,0,1' && c.moves === 1 && step.events.some((e) => e.type === 'poured'));
    c = undo(c).context;
    check('undo puts it back', c.tubes[1].join() === '1,0,1,0' && c.history.length === 0);
    c = tap(tap(c, 0).context, 2).context;
    c = addTube(c).context;
    check('one extra tube, also in the history and the start', c.tubes.length === 5 && c.history[0].length === 5 && c.start.length === 5 && addTube(c).context.tubes.length === 5);
    c = reset(c).context;
    check('restart goes back to the deal (keeps the extra tube)', c.tubes.length === 5 && c.tubes[0].join() === '0,1,0,1' && c.moves === 0);
    let h = createContext({ tubes: makePuzzle('medium', seeded(4)) });
    for (let k = 0; k < 200 && !h.won; k++) h = hint(h).context;
    check('hints alone sort a medium puzzle', h.won && h.hints === h.moves, `${h.moves} pours`);
    const dead = createContext({ tubes: [[0, 1, 0, 1], [1, 0, 1, 0]] });
    check('no move left → stuck', hint(dead).context.stuck && hint(dead).events.some((e) => e.type === 'stuck'));
    const last = createContext({ tubes: [[0, 0, 0], [0], [1, 1, 1, 1]] });
    const win = tap(tap(last, 1).context, 0);
    check('the last pour fills a tube and wins', win.context.won && win.events.some((e) => e.type === 'filled') && win.events.some((e) => e.type === 'won'));
}
{
    const tubes = makePuzzle('hard', seeded(21));
    const way = solve(tubes) ?? [];
    const logic = new LiquidSortLogic();
    logic.start({ tubes, level: 'hard' });
    for (const m of way) {
        logic.send({ type: 'TAP', tube: m.from });
        logic.send({ type: 'TAP', tube: m.to });
    }
    check('the machine wins (the solver\'s way by taps)', logic.snapshot?.hasTag('won') === true, `${way.length} pours`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
