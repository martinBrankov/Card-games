/** „Прашка“: rules, the levels' data, standing towers, and a robot shooter clearing every level with its stones. Run with `node tools/check/logic.mjs slingshot`. */
import { World, type Body } from '../../../src/game/physics';
import { LEVELS, type LevelSpec } from '../../../src/game/slingshot/levels';
import { broke, createContext, settle, shot } from '../../../src/game/slingshot/moves';
import { RANGE, breakage, buildLevel, launchStone, materialOf } from '../../../src/game/slingshot/range';
import { POINTS, STONE_BONUS } from '../../../src/game/slingshot/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    let ctx = createContext({ level: 0 });
    const jars = ctx.jarsLeft;
    ctx = shot(ctx).context;
    ctx = broke(ctx, 'glass').context;
    ctx = broke(ctx, 'jar').context;
    check('a shot takes a stone, breaking scores', ctx.stones === LEVELS[0].stones - 1 && ctx.score === POINTS.glass + POINTS.jar && ctx.jarsLeft === jars - 1);
    let won = ctx;
    for (let i = 1; i < jars; i++) won = broke(won, 'jar').context;
    const step = settle(won);
    check('no amphorae left: won, the stones left are a bonus, the next level opens', step.events[0]?.type === 'won' && step.context.score === won.score + won.stones * STONE_BONUS && step.context.opened === 2);
    check('no stones and amphorae left: failed', settle({ ...ctx, stones: 0 }).events[0]?.type === 'failed');
    check('stones and amphorae left: aim again', settle(ctx).events.length === 0);
}

const boxes = (level: LevelSpec) => [...level.blocks.map((b) => ({ ...b })), ...level.jars.map((j) => ({ x: j.x, y: j.y, w: 18, h: 30 }))];
for (const [i, level] of LEVELS.entries()) {
    const all = boxes(level);
    let overlap = 0;
    for (let a = 0; a < all.length; a++)
        for (let b = a + 1; b < all.length; b++) {
            const ox = Math.min(all[a].x + all[a].w / 2, all[b].x + all[b].w / 2) - Math.max(all[a].x - all[a].w / 2, all[b].x - all[b].w / 2);
            const oy = Math.min(all[a].y + all[a].h / 2, all[b].y + all[b].h / 2) - Math.max(all[a].y - all[a].h / 2, all[b].y - all[b].h / 2);
            if (ox > 0.5 && oy > 0.5) overlap++;
        }
    const inRange = all.every((b) => b.x - b.w / 2 > 120 && b.x + b.w / 2 < RANGE.width);
    check(`level ${i + 1} (${level.name}): no pieces inside one another, all on the right side`, overlap === 0 && inRange, `${overlap} overlaps`);
}

/** A level's world; with `from`, the bodies of another world as they are now (for trying a shot). */
function world(level: LevelSpec, from?: World): World {
    const w = new World({ hz: RANGE.hz, iterations: 12 });
    const built = buildLevel(w, level);
    if (from) {
        for (const b of [...built.blocks, ...built.jars]) w.remove(b);
        for (const b of from.bodies) {
            if (b.tag !== 'block' && b.tag !== 'jar') continue;
            const s = b.shape as { width: number; height: number };
            const copy = w.add({ shape: { type: 'box', width: s.width, height: s.height }, x: b.x, y: b.y, angle: b.angle, density: b.tag === 'jar' ? 0.6 : b.data === 'stone' ? 2.4 : b.data === 'glass' ? 0.8 : 1, restitution: 0.05, friction: 0.6, tag: b.tag });
            copy.data = b.data;
        }
    }
    return w;
}

/** Runs a world for `seconds` (with breaking), returns how many amphorae broke. */
function run(w: World, seconds: number): number {
    let jars = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
        for (const body of breakage(w, w.step(1 / 60))) {
            if (materialOf(body) === 'jar') jars++;
            w.remove(body);
        }
    }
    return jars;
}

for (const [i, level] of LEVELS.entries()) {
    const w = world(level);
    const start = new Map<Body, { x: number; y: number }>(w.bodies.map((b) => [b, { x: b.x, y: b.y }]));
    const broken = run(w, 4);
    const moved = Math.max(...w.bodies.filter((b) => b.kind === 'dynamic').map((b) => Math.hypot(b.x - (start.get(b)?.x ?? b.x), b.y - (start.get(b)?.y ?? b.y))));
    check(`level ${i + 1}: left alone, the towers stand (nothing breaks, nothing moves)`, broken === 0 && moved < 3, `moved up to ${moved.toFixed(2)} px`);
}

/** The robot: each stone, 15 angles × 4 pulls tried on a copy, the one breaking most amphorae (ties: most pieces moved) taken. */
function clear(level: LevelSpec): { stones: number; cleared: boolean } {
    let w = world(level);
    let jarsLeft = level.jars.length;
    for (let stone = 1; stone <= level.stones + 3; stone++) {
        let best: { jars: number; pull: { x: number; y: number } } | null = null;
        for (let k = 0; k < 15; k++) {
            const a = Math.PI - 0.05 - (k / 14) * 1.1; // from straight back to steeply down-back
            for (const length of [45, 60, 75, 88]) {
                const pull = { x: Math.cos(a) * length, y: -Math.sin(a) * length * -1 };
                const trial = world(level, w);
                launchStone(trial, pull);
                const jars = run(trial, 4.5);
                if (!best || jars > best.jars) best = { jars, pull };
            }
        }
        if (!best) break;
        const next = world(level, w);
        launchStone(next, best.pull);
        jarsLeft -= run(next, 4.5);
        w = next;
        if (jarsLeft <= 0) return { stones: stone, cleared: true };
    }
    return { stones: level.stones + 3, cleared: false };
}
const results = LEVELS.map((level) => ({ level, ...clear(level) }));
check('the robot clears every level', results.every((r) => r.cleared), results.map((r) => `${r.level.name} ${r.stones}/${r.level.stones}`).join(' · '));
check('… within the stones each level gives', results.every((r) => r.stones <= r.level.stones));
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
