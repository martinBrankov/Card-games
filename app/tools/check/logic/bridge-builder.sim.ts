/** „Мостостроител“: the rules, the levels' data, a reference bridge that carries the truck on every level within its budget, and bridges that must fail. Run with `node tools/check/logic.mjs bridge-builder`. */
import { costOf, type Blueprint } from '../../../src/game/build-kit/blueprint';
import { createContext, passed, refusal, setCost, starsFor, test } from '../../../src/game/build-kit/moves';
import { addStructure, breakOverloaded } from '../../../src/game/build-kit/structure';
import { Crossing, addTruck, type CrossingResult } from '../../../src/game/bridge-builder/crossing';
import { LEVELS, type BridgeLevel } from '../../../src/game/bridge-builder/levels';
import { Truss } from '../../../src/game/truss';
import { chain, design, warren, type BeamSpec } from './build-designs';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    let ctx = createContext({ budgets: [500, 800] });
    check('an empty design cannot be tested', refusal(ctx) === 'empty' && test(ctx).events[0]?.type === 'refused');
    ctx = setCost(ctx, 600).context;
    check('over the budget it cannot be tested', refusal(ctx) === 'budget');
    ctx = setCost(ctx, 340).context;
    const step = test(ctx);
    check('within the budget it is tested', step.events[0]?.type === 'testing');
    const won = passed(step.context);
    check('passed: stars for what is left, the next level opens', won.events[0]?.type === 'won' && won.context.stars[0] === 3 && won.context.opened === 2);
    check('stars: ≤ 70 % → 3, ≤ 85 % → 2, else 1', starsFor(70, 100) === 3 && starsFor(80, 100) === 2 && starsFor(100, 100) === 1);
}

/** Runs a crossing of `bp` on `level`; how it ended, the highest stress of each material, beams broken. */
export function cross(level: BridgeLevel, bp: Blueprint): { result: CrossingResult; time: number; stress: Record<string, number>; broken: number } {
    const truss = new Truss();
    truss.ground = level.rock.flatMap((poly) => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] })));
    const s = addStructure(truss, bp);
    const crossing = new Crossing(addTruck(truss, level), level);
    const stress: Record<string, number> = {};
    let broken = 0;
    let time = 0;
    for (let i = 0; i < 60 * 25; i++) {
        const events = truss.step(1 / 60);
        time += 1 / 60;
        for (const link of s.links.values()) if (!link.broken) stress[link.tag] = Math.max(stress[link.tag] ?? 0, link.stress);
        broken += breakOverloaded(truss, events.overloaded).length;
        const result = crossing.update(1 / 60, time);
        if (result) return { result, time, stress, broken };
    }
    return { result: null, time, stress, broken };
}

const deck = (x0: number, x1: number, step = 40): BeamSpec[] => {
    const pts: [number, number][] = [];
    for (let x = x0; x <= x1; x += step) pts.push([x, 260]);
    return chain(pts, 'road');
};

/** A bridge per level that should carry the truck. */
const GOOD: BeamSpec[][] = [
    [...chain([[120, 260], [180, 260], [240, 260]], 'road'), [120, 260, 180, 300, 'wood'], [180, 300, 240, 260, 'wood'], [180, 260, 180, 300, 'wood'], [120, 320, 180, 300, 'wood'], [240, 320, 180, 300, 'wood']],
    [...warren(100, 260, 40, 260, 300, 'road', 'wood'), [100, 320, 120, 300, 'wood'], [260, 320, 240, 300, 'wood']],
    [...warren(80, 280, 40, 260, 320, 'road', 'wood'), [80, 360, 100, 320, 'wood'], [280, 360, 260, 320, 'wood']],
    [...warren(60, 300, 40, 260, 300, 'road', 'wood'), [60, 320, 80, 300, 'wood'], [300, 320, 280, 300, 'wood'], [180, 340, 160, 300, 'wood'], [180, 340, 200, 300, 'wood']],
    [...warren(60, 300, 40, 260, 220, 'road', 'wood'), [40, 160, 80, 220, 'cable'], [40, 160, 120, 220, 'cable'], [40, 160, 160, 220, 'cable'], [320, 160, 200, 220, 'cable'], [320, 160, 240, 220, 'cable'], [320, 160, 280, 220, 'cable']],
    [...warren(60, 300, 40, 260, 320, 'road', 'steel'), [60, 340, 80, 320, 'steel'], [300, 340, 280, 320, 'steel']],
];

/** Bridges that must not carry it: a bare road (too long a span), and wood too thin for the heavy truck. */
const BAD: { level: number; beams: BeamSpec[]; why: string }[] = [
    { level: 0, beams: deck(120, 240), why: 'a bare road' },
    { level: 1, beams: deck(100, 260), why: 'a bare road' },
    { level: 3, beams: [...deck(60, 300), [180, 340, 180, 260, 'wood']], why: 'a road on one post' },
    { level: 5, beams: [...warren(60, 300, 40, 260, 300, 'road', 'wood'), [60, 340, 80, 300, 'wood'], [300, 340, 280, 300, 'wood']], why: 'the wooden truss of the light levels' },
];

const fmt = (s: Record<string, number>) => Object.entries(s).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ');

for (const [i, level] of LEVELS.entries()) {
    const bp = design(level.anchors, GOOD[i]);
    const cost = costOf(bp);
    const run = cross(level, bp);
    check(`level ${i + 1} (${level.name}): the reference bridge carries the truck`, run.result === 'crossed' && run.broken === 0, `${run.result} in ${run.time.toFixed(1)} s, broken ${run.broken}, stress ${fmt(run.stress)}`);
    check(`…and costs ${cost} of the budget ${level.budget} (≤ 95 %)`, cost <= level.budget * 0.95, `${Math.round((cost / level.budget) * 100)} %`);
}

for (const bad of BAD) {
    const level = LEVELS[bad.level];
    const run = cross(level, design(level.anchors, bad.beams));
    check(`level ${bad.level + 1}: ${bad.why} fails`, run.result !== 'crossed', `${run.result}, broken ${run.broken}, stress ${fmt(run.stress)}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
