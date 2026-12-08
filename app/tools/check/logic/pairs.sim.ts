/** „Двойки“ logic: deals, flips, pairs, the turn back, stars, the machine, whole games. Run with `node tools/check/logic.mjs pairs`. */
import { PairsLogic } from '../../../src/game/pairs/PairsLogic';
import { close, createContext, flip } from '../../../src/game/pairs/moves';
import { FACES, LAYOUTS, deal, starsFor } from '../../../src/game/pairs/rules';
import type { PairsContext } from '../../../src/game/pairs/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

for (const [level, { cols, rows }] of Object.entries(LAYOUTS)) {
    const deals = Array.from({ length: 60 }, (_, i) => deal(cols, rows, i * 977 + 3).faces);
    const twice = deals.every((faces) => faces.length === cols * rows && faces.every((f) => f >= 0 && f < FACES && faces.filter((x) => x === f).length === 2));
    check(`${level} (${cols} × ${rows}): every picture exactly twice`, twice);
    check(`${level}: deals differ by seed`, new Set(deals.map((d) => d.join())).size > 50);
}
check('the same seed deals the same', deal(4, 4, 42).faces.join() === deal(4, 4, 42).faces.join());

{
    const ctx = createContext({ faces: [0, 1, 0, 1, 2, 2] });
    let s = flip(ctx, 0);
    check('one card opens', s.events[0]?.type === 'opened' && s.context.open.join() === '0');
    check('the same card again does nothing', flip(s.context, 0).events.length === 0);
    s = flip(s.context, 1);
    check('two different cards: missed, both stay open', s.events.some((e) => e.type === 'missed') && s.context.open.length === 2 && s.context.tries === 1);
    const shut = close(s.context);
    check('CLOSE turns them back', shut.events[0]?.type === 'closed' && shut.context.open.length === 0);
    const early = flip(s.context, 2);
    check('a tap while two lie open turns them back first', early.events[0]?.type === 'closed' && early.events[1]?.type === 'opened' && early.context.open.join() === '2');
    s = flip(early.context, 0);
    check('a pair stays (matched)', s.events.some((e) => e.type === 'matched') && s.context.matched[0] && s.context.matched[2] && s.context.open.length === 0);
    check('a found card cannot be turned', flip(s.context, 0).events.length === 0);
    s = flip(flip(s.context, 1).context, 3);
    s = flip(flip(s.context, 4).context, 5);
    const won = s.events.find((e) => e.type === 'won');
    check('the last pair wins with stars', s.context.finished && won?.type === 'won' && won.tries === 4 && won.stars === 3 && won.wins === 1);
    check('nothing after the end', flip(s.context, 1).events.length === 0);
}
check('stars: a perfect memory 3, average 2, many tries still 1', starsFor(3, 3) === 3 && starsFor(8, 6) === 3 && starsFor(13, 6) === 2 && starsFor(30, 6) === 1);

/** A child that remembers everything it has seen (or nothing): every game ends. */
function play(level: string, seed: number, remembers: boolean): PairsContext {
    let ctx = createContext({ level, seed });
    const seen = new Map<number, number>();
    for (let turn = 0; turn < 400 && !ctx.finished; turn++) {
        const hidden = ctx.faces.map((_, i) => i).filter((i) => !ctx.matched[i]);
        const known = remembers ? [...seen.entries()].filter(([i]) => !ctx.matched[i]) : [];
        const pair = known.find(([i, f]) => known.some(([j, g]) => j !== i && g === f));
        const a = pair ? pair[0] : hidden.find((i) => !seen.has(i)) ?? hidden[(turn * 7) % hidden.length];
        let s = flip(ctx, a);
        seen.set(a, ctx.faces[a]);
        const match = remembers ? [...seen.entries()].find(([j, f]) => j !== a && f === ctx.faces[a] && !s.context.matched[j]) : undefined;
        const rest = hidden.filter((i) => i !== a);
        const b = match ? match[0] : rest.find((i) => !seen.has(i)) ?? rest[(turn * 3) % rest.length];
        s = flip(s.context, b);
        seen.set(b, ctx.faces[b]);
        ctx = close(s.context).context;
    }
    return ctx;
}
for (const level of Object.keys(LAYOUTS)) {
    const smart = Array.from({ length: 30 }, (_, i) => play(level, i + 11, true));
    const random = Array.from({ length: 30 }, (_, i) => play(level, i + 11, false));
    const pairs = smart[0].faces.length / 2;
    check(`${level}: a child with a good memory always finishes`, smart.every((c) => c.finished), `(tries ${Math.min(...smart.map((c) => c.tries))}–${Math.max(...smart.map((c) => c.tries))} for ${pairs} pairs)`);
    check(`${level}: one who only guesses finishes too`, random.every((c) => c.finished));
}

{
    const logic = new PairsLogic();
    let wins = 0;
    logic.on$('won').subscribe(() => wins++);
    logic.start({ faces: [0, 0, 1, 1, 2, 2] });
    for (const index of [0, 1, 2, 3, 4, 5]) logic.send({ type: 'FLIP', index });
    check('the machine: a whole table → won', logic.snapshot?.hasTag('won') === true && wins === 1);
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    check('a new table of 16, the wins kept', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.faces.length === 16 && logic.snapshot.context.wins === 1);
    logic.stop();
}

if (failures) {
    console.error(`✗ pairs.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ pairs.sim.ts: all passed');
