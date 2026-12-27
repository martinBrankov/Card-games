/** „Бутни сандъците“: every room solvable (fewest moves rising by level), moving and pushing, walking, undo, hints, the machine. Run with `node tools/check/logic.mjs crates`. */
import { CratesLogic } from '../../../src/game/crates/CratesLogic';
import { ROOMS } from '../../../src/game/crates/levels';
import { createContext, hint, move, reset, undo, walk } from '../../../src/game/crates/moves';
import { parseRoom, solve, tryMove } from '../../../src/game/crates/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

const irregular = parseRoom(['  ###', '###@#', '#   #', '#####']);
check('Outside padding is blocked, connected floor remains open', irregular.walls[0] && irregular.walls[1] && !irregular.walls[11]);

const fewest: Record<string, number[]> = {};
for (const [level, rooms] of Object.entries(ROOMS)) {
    fewest[level] = rooms.map((rows) => {
        const r = parseRoom(rows);
        const ok = r.player >= 0 && r.crates.length === r.goals.length && r.crates.length > 0;
        return ok ? solve(r, r.crates, r.player)?.length ?? -1 : -1;
    });
    check(`${level}: every room has a worker, as many crates as goals, and a way`, fewest[level].every((n) => n > 0), fewest[level].join(' · '));
}
check('the levels get harder (fewest moves)', Math.max(...fewest.easy) <= Math.min(...fewest.hard) && Math.max(...fewest.medium) <= Math.max(...fewest.hard));
{
    const room = parseRoom(['#####', '#@$.#', '#####']);
    check('a push moves the crate on', tryMove(room, room.crates, room.player, 'right')?.crates.join() === '8');
    check('two crates cannot be pushed at once', tryMove(parseRoom(['######', '#@$$.#', '######']), [8, 9], 7, 'right') === null);
    let ctx = createContext({ level: 'easy', index: 0 });
    const way = solve(ctx.room, ctx.crates, ctx.player) ?? [];
    for (const d of way) ctx = move(ctx, d).context;
    check('following the solver wins the first room', ctx.won && ctx.moves === way.length);
    let h = createContext({ level: 'medium', index: 1 });
    for (let k = 0; k < 80 && !h.won; k++) {
        const step = hint(h);
        const e = step.events[0];
        h = e?.type === 'hinted' ? move(step.context, e.dir).context : h;
    }
    check('hints alone win a medium room', h.won);
    let u = createContext({ level: 'easy', index: 1 });
    const before = u.player;
    u = move(u, 'left').context;
    check('undo goes back a move', undo(u).context.player === before && undo(u).context.moves === 0);
    const far = createContext({ level: 'hard', index: 0 });
    const target = far.room.walls.findIndex((w, i) => !w && !far.crates.includes(i) && i !== far.player && i > far.player + 1);
    const walked = walk(far, target);
    check('a tap walks the shortest way', walked.context.player === target && walked.context.moves > 0);
    check('„Отначало“ puts the room back', reset(walked.context).context.player === far.player);
}
{
    const logic = new CratesLogic();
    logic.start({ level: 'easy', index: 0 });
    const c = logic.snapshot!.context;
    for (const d of solve(c.room, c.crates, c.player) ?? []) logic.send({ type: 'MOVE', dir: d });
    check('the machine wins', logic.snapshot?.hasTag('won') === true);
    logic.send({ type: 'NEXT' });
    check('… and goes to the next room', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.index === 1);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
