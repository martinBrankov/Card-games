/** „Сливане“: the treasures, points, the machine, and whole games with the real physics (merges, no escapes, overflow). Run with `node tools/check/logic.mjs merge`. */
import { World, type Body } from '../../../src/game/physics';
import { JAR, addTreasure, buildJar, dropX, findMerges, levelOf, merge } from '../../../src/game/merge/jar';
import { MergeLogic } from '../../../src/game/merge/MergeLogic';
import { createContext, drop, merged } from '../../../src/game/merge/moves';
import { LEVELS, RADII, TOP_BONUS, mergePoints, nextRandom, radiusOf, spawnLevel } from '../../../src/game/merge/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('11 levels, each larger than the one before', LEVELS === 11 && RADII.every((r, i) => i === 0 || r > RADII[i - 1]));
check('the largest fits the chest', 2 * RADII[LEVELS - 1] < JAR.width - 2 * JAR.wall);
{
    const counts = [0, 0, 0, 0, 0, 0];
    let seed = 42;
    for (let i = 0; i < 5000; i++) {
        const r = nextRandom(seed);
        seed = r.seed;
        counts[spawnLevel(r.value)]++;
    }
    check('new treasures are levels 1–5, small ones most often', counts[0] === 0 && counts[1] > counts[3] && counts[3] > counts[5] && counts[5] > 0, counts.join(' '));
}
check('points grow with the level; two of the largest give the bonus', mergePoints(1) < mergePoints(5) && mergePoints(LEVELS) === TOP_BONUS);
{
    let ctx = createContext({ seed: 7, best: 10 });
    const first = ctx.current;
    const next = ctx.next;
    ctx = drop(ctx).context;
    check('a drop: the next treasure comes into the claw', ctx.current === next && ctx.dropped === 1, `${first} → ${ctx.current}`);
    const step = merged({ ...ctx, score: 8 }, 3);
    check('a merge adds the points of the next level and can beat the record', step.context.score === 8 + mergePoints(3) && step.events[0].type === 'merged' && step.events[0].record === true);
    check('the same seed deals the same treasures', JSON.stringify(createContext({ seed: 99 })) === JSON.stringify(createContext({ seed: 99 })));
}
{
    const logic = new MergeLogic();
    let overs = 0;
    logic.on$('over').subscribe(() => overs++);
    logic.start({ seed: 5 });
    logic.send({ type: 'DROP' });
    logic.send({ type: 'MERGED', level: 2 });
    logic.send({ type: 'OVERFLOW' });
    check('the machine: drop, merge, overflow → over', logic.snapshot?.hasTag('over') === true && overs === 1 && logic.snapshot.context.score === mergePoints(2));
    logic.send({ type: 'DROP' });
    check('… no drops when over', logic.snapshot?.context.dropped === 1);
    logic.send({ type: 'NEW_GAME', seed: 3 });
    check('… and a new game keeps the record', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.score === 0 && logic.snapshot.context.best === mergePoints(2));
    logic.destroy();
}

/** A whole game with the physics: random places, merges applied, until the chest overflows. */
function play(seed: number): { drops: number; merges: number; top: number; escaped: number; overlap: number; over: boolean } {
    const world = new World({ hz: 120, iterations: 10 });
    buildJar(world);
    let ctx = createContext({ seed });
    let rng = seed;
    const age = new Map<Body, number>();
    let merges = 0;
    let top = 0;
    let above = 0;
    let over = false;
    for (let d = 0; d < 400 && !over; d++) {
        const r = nextRandom(rng);
        rng = r.seed;
        const level = ctx.current;
        ctx = drop(ctx).context;
        const body = addTreasure(world, level, dropX(JAR.wall + r.value * (JAR.width - 2 * JAR.wall), level), JAR.dropY);
        age.set(body, 0);
        for (let s = 0; s < 120 * 0.8 && !over; s++) {
            world.run(1);
            for (const [b, a] of age) age.set(b, a + 1 / 120);
            for (const pair of findMerges(world)) {
                const made = merge(world, pair);
                age.delete(pair.a);
                age.delete(pair.b);
                merges++;
                if (made) {
                    age.set(made, 1.4);
                    top = Math.max(top, levelOf(made));
                }
            }
            const high = [...age].some(([b, a]) => a > 1.4 && b.y - radiusOf(levelOf(b)) < JAR.dangerY && b.speed < 60);
            above = high ? above + 1 / 120 : 0;
            if (above > 2) over = true;
        }
    }
    const items = world.bodies.filter((b) => b.tag === 'treasure');
    const escaped = items.filter((b) => b.x < JAR.wall - 2 || b.x > JAR.width - JAR.wall + 2 || b.y > JAR.floor + 2).length;
    let overlap = 0;
    for (let i = 0; i < items.length; i++)
        for (let j = i + 1; j < items.length; j++) {
            const a = items[i];
            const b = items[j];
            overlap = Math.max(overlap, radiusOf(levelOf(a)) + radiusOf(levelOf(b)) - Math.hypot(a.x - b.x, a.y - b.y));
        }
    for (const b of items) if (b.x < JAR.wall - 2 || b.x > JAR.width - JAR.wall + 2 || b.y > JAR.floor + 2) console.log(`  escaped: level ${levelOf(b)} at ${b.x.toFixed(1)},${b.y.toFixed(1)} v ${b.vx.toFixed(0)},${b.vy.toFixed(0)}`);
    return { drops: ctx.dropped, merges, top, escaped, overlap, over };
}

for (const seed of [11, 23, 37]) {
    const g = play(seed);
    check(`game ${seed}: merges happen, the chest overflows in the end`, g.merges > 10 && g.over, `${g.drops} drops, ${g.merges} merges, up to level ${g.top}`);
    check(`game ${seed}: nothing leaves the chest, no treasure sinks into another`, g.escaped === 0 && g.overlap < 3, `deepest overlap ${g.overlap.toFixed(2)} px`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
