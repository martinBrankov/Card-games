/** „Кран“: the rules, blocks that land or tip off, and a robot that drops when the hook is over the tower building a tall tower in every mode. Run with `node tools/check/logic.mjs crane`. */
import { createContext, landed, missed } from '../../../src/game/crane/moves';
import { Drop, MODES, SITE, dropBlock, fixBlock, hook, newSite, type CraneMode } from '../../../src/game/crane/site';
import type { Body, World } from '../../../src/game/physics';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    let ctx = createContext({ mode: 1, record: 50 });
    ctx = landed(ctx, false).context;
    ctx = landed(ctx, true).context;
    const third = landed(ctx, true);
    check('floors and points: 10, a perfect one 10 more per drop in the combo', third.context.floors === 3 && third.context.score === 10 + 20 + 30 && third.context.combo === 2);
    let m = missed(third.context);
    check('a miss takes a life and ends the combo', m.context.lives === 2 && m.context.combo === 0 && m.events.length === 1);
    m = missed(missed(m.context).context);
    check('three misses: over, a new record', m.events.some((e) => e.type === 'over' && e.record) && m.context.record === 60);
}

/** Drops a block from `x` (no sideways speed) onto the tower; how it ended. */
function dropAt(world: World, mode: CraneMode, top: number, centre: number, x: number): { result: ReturnType<Drop['update']>; block: Body } {
    const block = dropBlock(world, mode, { x, y: top - SITE.drop, vx: 0 });
    const drop = new Drop(block, top, centre);
    for (let i = 0; i < 60 * 6; i++) {
        world.step(1 / 60);
        const result = drop.update(1 / 60);
        if (result) return { result, block };
    }
    return { result: null, block };
}

for (const [i, mode] of MODES.entries()) {
    const { world } = newSite();
    const mid = SITE.width / 2;
    const a = dropAt(world, mode, SITE.ground, mid, mid + 2);
    check(`mode ${i + 1}: a block over the foundation lands (perfect)`, !!a.result && a.result.landed && a.result.perfect);
    fixBlock(world, a.block, mode, mid);
    const b = dropAt(world, mode, SITE.ground - SITE.blockH, mid, mid + mode.block * 0.62);
    check(`mode ${i + 1}: a block more than half over the edge tips off (missed)`, !!b.result && !b.result.landed);
    world.remove(b.block);
    const c = dropAt(world, mode, SITE.ground - SITE.blockH, mid, mid + mode.block * 0.3);
    check(`mode ${i + 1}: a block a third over the edge stays (landed, not perfect)`, !!c.result && c.result.landed && !c.result.perfect);
}

/** The robot: lets go when the block would land within `aim` px of the tower's middle (or at random times). */
function build(mode: CraneMode, aim: number | null, seconds = 240): { floors: number; misses: number; perfect: number } {
    const { world } = newSite();
    let top: number = SITE.ground;
    let centre = SITE.width / 2;
    let t = 0;
    let floors = 0;
    let misses = 0;
    let perfect = 0;
    let wait = 0.5;
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    while (t < seconds && misses < 3) {
        t += 1 / 60;
        wait -= 1 / 60;
        const at = hook(mode, t, top);
        const fall = Math.sqrt((2 * SITE.drop) / SITE.gravity);
        const lands = at.x + at.vx * SITE.carry * fall;
        const go = aim === null ? wait <= 0 && rand() < 0.02 : wait <= 0 && Math.abs(lands - centre) < aim;
        world.step(1 / 60);
        if (!go) continue;
        const block = dropBlock(world, mode, at);
        const drop = new Drop(block, top, centre);
        let result = null;
        for (let i = 0; i < 60 * 6 && !result; i++) {
            t += 1 / 60;
            world.step(1 / 60);
            result = drop.update(1 / 60);
        }
        wait = 0.3;
        if (!result || !result.landed) {
            misses++;
            world.remove(block);
            continue;
        }
        const fixed = fixBlock(world, block, mode, result.perfect ? centre : null);
        floors++;
        if (result.perfect) perfect++;
        centre = fixed.x;
        top = Math.min(top, fixed.y - SITE.blockH / 2);
    }
    return { floors, misses, perfect };
}

for (const [i, mode] of MODES.entries()) {
    const good = build(mode, 3);
    check(`mode ${i + 1}: a robot letting go right over the tower builds 30 floors without missing`, good.floors >= 30 && good.misses === 0, `${good.floors} floors, ${good.perfect} perfect, ${good.misses} missed`);
    const random = build(mode, null, 120);
    check(`mode ${i + 1}: letting go at random times misses (3 lives gone)`, random.misses === 3, `${random.floors} floors before`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
