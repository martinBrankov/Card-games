/** „Форми“ logic: boards, drops, wrong holes, stars, the machine. Run with `node tools/check/logic.mjs shapes`. */
import { ShapesLogic } from '../../../src/game/shapes/ShapesLogic';
import { createContext, drop } from '../../../src/game/shapes/moves';
import { KINDS, LEVELS, makeRound, starsFor } from '../../../src/game/shapes/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

for (const [level, { count }] of Object.entries(LEVELS)) {
    const rounds = Array.from({ length: 50 }, (_, i) => makeRound(count, i * 131 + 7));
    const ok = rounds.every((r) => {
        const kinds = r.slots.map((s) => s.kind);
        return r.slots.length === count && r.pieces.length === count && new Set(kinds).size === count && [...r.pieces.map((p) => p.kind)].sort().join() === [...kinds].sort().join() && kinds.every((k) => (KINDS as readonly string[]).includes(k));
    });
    check(`${level}: ${count} different shapes, a piece for every hole`, ok);
    const apart = rounds.every((r) => r.slots.every((a, i) => r.slots.every((b, j) => i === j || Math.hypot((a.x - b.x) * 360, (a.y - b.y) * 250) > 90)));
    check(`${level}: holes far enough apart (> 90 px)`, apart);
    check(`${level}: boards differ by seed`, new Set(rounds.map((r) => r.slots.map((s) => s.kind + s.x).join())).size > 30);
}

{
    let ctx = createContext({ level: 'medium', seed: 5 });
    const [first, second] = ctx.pieces;
    const own = ctx.slots.find((s) => s.kind === first.kind)!;
    const other = ctx.slots.find((s) => s.kind !== first.kind)!;
    const wrong = drop(ctx, first.id, other.id);
    check('a piece in another shape’s hole goes back (a mistake)', wrong.events[0]?.type === 'rejected' && wrong.events[0].wrong && wrong.context.mistakes === 1);
    const nowhere = drop(ctx, first.id, null);
    check('a piece let go beside the holes goes back (not a mistake)', nowhere.events[0]?.type === 'rejected' && !nowhere.events[0].wrong && nowhere.context.mistakes === 0);
    ctx = drop(wrong.context, first.id, own.id).context;
    check('the right hole takes it', ctx.placed[first.id] === own.id);
    check('a placed piece cannot be moved again', drop(ctx, first.id, other.id).events.length === 0);
    const twin = { ...ctx, pieces: [...ctx.pieces, { id: 99, kind: first.kind }] };
    check('a full hole takes nothing', drop(twin, 99, own.id).events[0]?.type === 'rejected');
    for (const p of ctx.pieces.filter((x) => x.id !== first.id)) {
        const step = drop(ctx, p.id, ctx.slots.find((s) => s.kind === p.kind)!.id);
        ctx = step.context;
        if (ctx.done) {
            const done = step.events.find((e) => e.type === 'done');
            check('the last piece finishes the board, stars by mistakes', done?.type === 'done' && done.stars === 2 && done.wins === 1);
        }
    }
    check('…and the board is done', ctx.done && second !== undefined);
}
check('stars: 0 → 3, 1–2 → 2, more → 1', starsFor(0) === 3 && starsFor(2) === 2 && starsFor(3) === 1);

{
    const logic = new ShapesLogic();
    let done = 0;
    logic.on$('done').subscribe(() => done++);
    logic.start({ level: 'easy', seed: 9 });
    const ctx = logic.snapshot!.context;
    for (const p of ctx.pieces) logic.send({ type: 'DROP', piece: p.id, slot: ctx.slots.find((s) => s.kind === p.kind)!.id });
    check('the machine: a full board → done', logic.snapshot?.hasTag('done') === true && done === 1);
    logic.send({ type: 'NEXT' });
    const next = logic.snapshot!.context;
    check('NEXT: a new board of the same level, the wins kept', logic.snapshot?.hasTag('playing') === true && next.level === 'easy' && next.pieces.length === 3 && Object.keys(next.placed).length === 0 && next.wins === 1);
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    check('a board of 6 for the big ones, without the colour hint', logic.snapshot!.context.pieces.length === 6 && !logic.snapshot!.context.hint);
    logic.stop();
}

if (failures) {
    console.error(`✗ shapes.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ shapes.sim.ts: all passed');
