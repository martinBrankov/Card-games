/** „Безкрайно бягане“: waiting for the first tap, jumps and the air jump, ducking under a branch, hits and hearts, coins, the speed-up, and a bot that runs far. Run with `node tools/check/logic.mjs runner`. */
import { slidePose } from '../../../src/components/slidePose';
import { RunnerLogic } from '../../../src/game/runner/RunnerLogic';
import { HEART_Y, advance, createContext, duck, jump, metres, nextStage, stageComplete } from '../../../src/game/runner/moves';
import { STAGE_LENGTH, CATCH_SECONDS, FOX, GROUND, LEVELS, OBSTACLES, obstacleBox, foxBox, overlaps } from '../../../src/game/runner/rules';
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
    check('a heart is reachable with one jump', foxBox(top1, false).y < HEART_Y && top1 > HEART_Y);
    check('a quick double tap also jumps higher', top2 < top1 && run(jump(up).context, 0.3).y < top1);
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
    const lowRow = [10, 36, 62].map((dx, id) => ({ id, kind: 'coin' as const, x: branch.obstacles[0].x + dx, y: GROUND - 14 }));
    const sweep = run(duck({ ...branch, items: lowRow }).context, 0.85);
    check('a slide collects all three coins under the branch', sweep.coins === 3 && sweep.hearts === LEVELS.easy.hearts);
    const standing = run(branch, 0.6);
    check('a hit costs a heart; then the fox is safe a while', standing.hearts === LEVELS.easy.hearts - 1 && standing.safe > 0);
    const dive = duck({ ...run(jump(c).context, 0.2) });
    check('a slide down in the air dives and ducks on landing', dive.context.vy > 1000 && run(dive.context, 0.3).duck > 0);
    const stump = { ...clear('medium'), obstacles: [{ id: 98, kind: 'stump' as const, x: FOX.x + 50, passed: false }] };
    check('on one heart a hit ends the run', run(stump, 1).over);
    const coins = run({ ...c, items: [{ id: 97, kind: 'coin', x: FOX.x + 40, y: GROUND - 14 }, { id: 96, kind: 'heart', x: FOX.x + 60, y: HEART_Y }] }, 0.5);
    check('coins on the path are picked up; a high heart is not', coins.coins === 1 && coins.hearts === c.hearts);
}

/** Jumps a ground obstacle just in time, ducks a branch. */
function bot(c: RunnerContext): 'JUMP' | 'DUCK' | null {
    const next = c.obstacles.find((o) => o.x + OBSTACLES[o.kind].w > FOX.x);
    if (!next) return null;
    const d = next.x - (FOX.x + FOX.w);
    if (next.kind === 'branch') return d < c.speed * 0.12 && (c.duck < 0.15 || !c.grounded) && !c.duckOnLanding ? 'DUCK' : null;
    return c.grounded && d < c.speed * 0.08 + 4 && d > -FOX.w ? 'JUMP' : null;
}

for (const level of Object.keys(LEVELS)) {
    let c = { ...clear(level), speed: LEVELS[level].top, coins: 54 };
    for (let stage = 1; stage <= 4; stage++) {
        const finish = stage * STAGE_LENGTH;
        const caught = advance({ ...c, distance: finish - 1, nextIn: 0 }, DT).context;
        check(level + ' capture ' + stage, caught.distance === finish && caught.catchLeft > 0
            && !caught.obstacles.length && jump(caught).context === caught && duck(caught).context === caught);
        const paused = advance(caught, CATCH_SECONDS + DT).context;
        check(level + ' waits at ' + stage, stageComplete(paused) && paused.stage === stage && paused.distance === finish
            && advance(paused, 30).context === paused && jump(paused).context === paused && duck(paused).context === paused);
        const next = advance(nextStage(paused).context, DT).context;
        check(level + ' faster stage ' + next.stage, next.stage === stage + 1 && next.distance > finish
            && next.speed > c.speed && next.coins === 54 && next.hearts === c.hearts && !next.over);
        c = next;
    }
    // Use real generated pairs at both ends of the speed range. Approach from
    // just beyond the preceding obstacle, collect, jump again and land safely.
    for (const speed of [LEVELS[level].start, LEVELS[level].top]) {
        let tested = 0;
        let landed = 0;
        for (let seed = 1; seed <= 500 && tested < 10; seed++) {
            let c = advance({ ...clear(level), speed, seed, nextIn: 0 }, DT).context;
            const heart = c.items.find((i) => i.kind === 'heart');
            if (!heart) continue;
            tested++;
            const prev = c.obstacles[0];
            const dx = prev.x + OBSTACLES[prev.kind].w - FOX.x + 5;
            c.nextIn -= dx;
            for (const item of c.items) item.x -= dx;
            prev.x -= dx;
            while (!c.over && c.items.some(i => i.id === heart.id && i.x > FOX.x + FOX.w / 2 + c.speed * 0.31)) c = advance(c, DT).context;
            const first = run(jump(c).context, 0.31);
            const end = run(jump(first).context, 0.85);
            if (first.hearts === c.hearts + 1 && end.hearts === first.hearts && end.grounded && !end.safe && !end.over) landed++;
        }
        check(`${level} at ${speed}: collect lives and land clear of hazards`, tested === 10 && landed === tested, `${landed}/${tested}`);
    }
    const results = [1, 2, 3].map((k) => {
        const logic = new RunnerLogic();
        logic.start({ level, seed: k * 31 + level.length });
        logic.send({ type: 'JUMP' });
        let frames = 0;
        while (!logic.snapshot!.hasTag('over') && frames++ < 60 * 240) {
            if (logic.snapshot!.hasTag('complete')) logic.send({ type: 'CONTINUE' });
            const move = bot(logic.snapshot!.context);
            if (move) logic.send({ type: move });
            logic.send({ type: 'TICK', dt: DT });
        }
        const c = logic.snapshot!.context;
        logic.destroy();
        return { m: metres(c), coins: c.coins, hearts: c.hearts, over: c.over, speed: Math.round(c.speed) };
    });
    check(`${level}: a steady bot runs far`, results.every((r) => r.m > 1500), results.map((r) => `${r.m} m ${r.coins} coins ${r.hearts} hearts ${r.over ? 'hit' : 'running'} at ${r.speed} px/s`).join(' · '));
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
