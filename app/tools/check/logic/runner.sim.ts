/** „Безкрайно бягане“: waiting for the first tap, jumps and the air jump, ducking under a branch, hits and hearts, acorns, the speed-up, and a bot that runs far. Run with `node tools/check/logic.mjs runner`. */
import { slidePose } from '../../../src/components/slidePose';
import { RunnerLogic } from '../../../src/game/runner/RunnerLogic';
import { LEAF_Y, advance, createContext, duck, jump, metres } from '../../../src/game/runner/moves';
import { FOX, GROUND, LEVELS, OBSTACLES, obstacleBox, foxBox, overlaps } from '../../../src/game/runner/rules';
import type { RunnerContext } from '../../../src/game/runner/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const DT = 1 / 60;
const run = (c: RunnerContext, seconds: number) => {
    for (let k = 0; k < seconds * 60 && !c.over; k++) c = advance(c, DT).context;
    return c;
};
/** A run with nothing coming. */
const clear = (level = 'easy'): RunnerContext => ({ ...jump(createContext({ level, seed: 4 })).context, y: GROUND, vy: 0, grounded: true, nextIn: 1e9 });

{
    const start = duck(run(clear(), .25)).context;
    const low = run(start, .2);
    const depth = (s: RunnerContext) => slidePose(s.time - s.slideSince, s.duck);
    check('slide crouches, holds on repeated swipe, and rises', depth(start) === 0 && depth(low) === 1 && depth(duck(low).context) === 1 && depth(run(low, .8)) === 0);
    check('jump interrupts slide', depth(jump(low).context) === 0);
}
{
    const c = run(createContext({ seed: 3 }), 2);
    check('before the first tap the fox waits', c.distance === 0 && c.obstacles.length === 0);
    const up = jump(c).context;
    const mid = run(up, 0.3);
    check('a tap starts the run and jumps', !up.waiting && mid.y < GROUND - 80 && mid.distance > 0);
    const twice = jump(mid);
    check('one more jump in the air, not two', twice.context.airJump && twice.context.vy < 0 && jump(twice.context).events.length === 0);
    const landed = run(twice.context, 1.5);
    let top1 = GROUND;
    let top2 = GROUND;
    let a = jump(clear()).context;
    let b = a;
    for (let k = 0; k < 90; k++) {
        a = advance(a, DT).context;
        top1 = Math.min(top1, a.y);
        b = advance(b, DT).context;
        if (b.vy >= 0 && !b.airJump && !b.grounded) b = jump(b).context;
        top2 = Math.min(top2, b.y);
    }
    check('a gold leaf is above one jump and within two', foxBox(top1, false).y > LEAF_Y + 9 && foxBox(top2, false).y < LEAF_Y - 9, `one ${Math.round(GROUND - top1)} px, two ${Math.round(GROUND - top2)} px, leaf ${GROUND - LEAF_Y}`);
    check('it lands and can jump again', landed.grounded && landed.y === GROUND && !landed.airJump);
    const faster = run(clear(), 10);
    check('the run gets faster', faster.speed > LEVELS.easy.start + 20);
}
{
    const c = clear();
    const branch = { ...c, obstacles: [{ id: 99, kind: 'branch' as const, x: FOX.x + 60, passed: false }] };
    check('standing, the fox hits a branch; ducking it passes under', overlaps(foxBox(GROUND, false), obstacleBox('branch', FOX.x + 10)) && !overlaps(foxBox(GROUND, true), obstacleBox('branch', FOX.x + 10)));
    const ducked = run(duck(branch).context, 0.85);
    check('ducking in time passes a branch', ducked.hearts === LEVELS.easy.hearts && ducked.obstacles[0].x + OBSTACLES.branch.w < FOX.x);
    const lowRow = [10, 36, 62].map((dx, id) => ({ id, kind: 'acorn' as const, x: branch.obstacles[0].x + dx, y: GROUND - 14 }));
    const sweep = run(duck({ ...branch, items: lowRow }).context, 0.85);
    check('a slide collects all three acorns under the branch', sweep.acorns === 3 && sweep.hearts === LEVELS.easy.hearts);
    const standing = run(branch, 0.6);
    check('a hit costs a heart; then the fox is safe a while', standing.hearts === LEVELS.easy.hearts - 1 && standing.safe > 0);
    const dive = duck({ ...run(jump(c).context, 0.2) });
    check('a slide down in the air dives and ducks on landing', dive.context.vy > 1000 && run(dive.context, 0.3).duck > 0);
    const stump = { ...clear('medium'), obstacles: [{ id: 98, kind: 'stump' as const, x: FOX.x + 50, passed: false }] };
    check('on one heart a hit ends the run', run(stump, 1).over);
    const acorns = run({ ...c, items: [{ id: 97, kind: 'acorn', x: FOX.x + 40, y: GROUND - 14 }, { id: 96, kind: 'leaf', x: FOX.x + 60, y: LEAF_Y }] }, 0.5);
    check('acorns on the path are picked up; a high leaf is not', acorns.acorns === 1 && acorns.leaves === 0);
}

/** Jumps a ground obstacle just in time, ducks a branch; jumps for a high leaf when the way is free. */
function bot(c: RunnerContext): 'JUMP' | 'DUCK' | null {
    const next = c.obstacles.find((o) => o.x + OBSTACLES[o.kind].w > FOX.x);
    if (!next) return null;
    const d = next.x - (FOX.x + FOX.w);
    if (next.kind === 'branch') return d < c.speed * 0.12 && (c.duck < 0.15 || !c.grounded) && !c.duckOnLanding ? 'DUCK' : null;
    return c.grounded && d < c.speed * 0.08 + 4 && d > -FOX.w ? 'JUMP' : null;
}

for (const level of Object.keys(LEVELS)) {
    const results = [1, 2, 3].map((k) => {
        const logic = new RunnerLogic();
        logic.start({ level, seed: k * 31 + level.length });
        logic.send({ type: 'JUMP' });
        let frames = 0;
        while (logic.snapshot!.hasTag('playing') && frames++ < 60 * 240) {
            const move = bot(logic.snapshot!.context);
            if (move) logic.send({ type: move });
            logic.send({ type: 'TICK', dt: DT });
        }
        const c = logic.snapshot!.context;
        logic.destroy();
        return { m: metres(c), acorns: c.acorns, leaves: c.leaves, over: c.over, speed: Math.round(c.speed) };
    });
    check(`${level}: a steady bot runs far`, results.every((r) => r.m > 1500), results.map((r) => `${r.m} m ${r.acorns} acorns ${r.leaves} leaves ${r.over ? 'hit' : 'running'} at ${r.speed} px/s`).join(' · '));
    const still = new RunnerLogic();
    still.start({ level, seed: 5 });
    still.send({ type: 'JUMP' });
    for (let k = 0; k < 60 * 60 && still.snapshot!.hasTag('playing'); k++) still.send({ type: 'TICK', dt: DT });
    check(`${level}: a fox that never jumps falls soon`, still.snapshot!.context.over, `${metres(still.snapshot!.context)} m`);
    still.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
