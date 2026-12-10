/** „Земетресение“: the levels' data, a reference tower that holds the tank on its seat and stands through the quake and the wind on every level within its budget, towers that must fall, and towers that are not at the seat (the tank falls). Run with `node tools/check/logic.mjs quake`. */
import { costOf, type Blueprint } from '../../../src/game/build-kit/blueprint';
import { addStructure, breakOverloaded } from '../../../src/game/build-kit/structure';
import { GROUND, LEVELS, type QuakeLevel } from '../../../src/game/quake/levels';
import { CALM_S, END_S, Shake, holders, quakeStrength, seatOf, topJoint, topOf, type ShakeResult } from '../../../src/game/quake/shake';
import { Truss } from '../../../src/game/truss';
import type { MaterialId } from '../../../src/game/build-kit/materials';
import { design, tower, type BeamSpec } from './build-designs';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('the quake grows, then calms, and is still before and after', quakeStrength(0.5) === 0 && quakeStrength(3) > 0.4 && Math.abs(quakeStrength(1 + 6 * 0.67) - 1) < 0.02 && quakeStrength(7.5) === 0);

type Run = { result: ShakeResult; stress: number; broken: number; top: number; missed: boolean; time: number };

/** Runs a tower's test; how it ended, the highest stress, beams broken, where the tank is, whether it missed its seat. */
function shake(level: QuakeLevel, bp: Blueprint): Run {
    const truss = new Truss();
    truss.ground = level.rock.flatMap((poly) => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] })));
    const s = addStructure(truss, bp, { jointRadius: 3 });
    const test = new Shake(truss, s, level);
    let stress = 0;
    let broken = 0;
    for (let i = 0; i < 60 * (END_S + 1); i++) {
        const events = truss.step(1 / 60);
        for (const link of s.links.values()) if (!link.broken) stress = Math.max(stress, link.stress);
        broken += breakOverloaded(truss, events.overloaded).length;
        const result = test.update(truss.time);
        if (result) return { result, stress, broken, top: test.tank.y, missed: test.missed, time: truss.time };
    }
    return { result: null, stress, broken, top: test.tank.y, missed: test.missed, time: truss.time };
}

const G = GROUND;
/** A 40 px wide panel on the columns `a` and `a` + 40, from the row `below` up to `y`: a top for the tank. */
const cap = (below: number, y: number, m: MaterialId, a = 160): BeamSpec[] => [
    [a, below, a, y, m],
    [a + 40, below, a + 40, y, m],
    [a, y, a + 40, y, m],
    [a, below, a + 40, y, m],
];

/** Flat tops over the tank's seat (`SEAT_WIDTH`, the middle of the foundation). */
const GOOD: BeamSpec[][] = [
    [...tower(G, [140, 220], [140, 180, 220], [340], 'wood'), [140, 340, 160, 300, 'wood'], [180, 340, 160, 300, 'wood'], [180, 340, 200, 300, 'wood'], [220, 340, 200, 300, 'wood'], [160, 300, 200, 300, 'wood']],
    tower(G, [140, 220], [140, 180, 220], [340, 280, 240], 'wood'),
    tower(G, [160, 200], [160, 200], [340, 280, 240], 'wood'),
    [...tower(G, [120, 180, 240], [120, 160, 200, 240], [340, 280, 220], 'wood'), ...cap(220, 160, 'wood')],
    [...tower(G, [160, 200], [160, 200], [340, 280, 220, 160], 'wood'), [60, 400, 160, 280, 'cable'], [300, 400, 200, 280, 'cable']],
    tower(G, [140, 220], [140, 180, 220], [340, 280, 220, 160, 100], 'steel'),
];

const BAD: { level: number; beams: BeamSpec[]; why: string }[] = [
    { level: 0, beams: [[140, 400, 140, 340, 'wood'], [220, 400, 220, 340, 'wood'], [140, 340, 180, 340, 'wood'], [180, 340, 220, 340, 'wood'], [140, 340, 140, 300, 'wood'], [180, 340, 180, 300, 'wood'], [220, 340, 220, 300, 'wood'], [140, 300, 180, 300, 'wood'], [180, 300, 220, 300, 'wood']], why: 'posts without diagonals' },
    { level: 3, beams: tower(G, [180], [140, 180, 220], [340, 280, 220, 160], 'wood'), why: 'a tower on one anchor' },
    { level: 4, beams: tower(G, [160, 200], [160, 200], [340, 280, 220, 160], 'wood'), why: 'the narrow tower without ropes' },
    { level: 5, beams: tower(G, [140, 220], [140, 180, 220], [340, 280, 220, 160, 100], 'wood'), why: 'a wooden skyscraper' },
];

for (const [i, level] of LEVELS.entries()) {
    const bp = design(level.anchors, GOOD[i]);
    const cost = costOf(bp);
    const top = topJoint(addStructure(new Truss(), bp), 180);
    check(`level ${i + 1} (${level.name}): the reference tower reaches the line`, !!top && top.y <= level.mark, `top ${top?.y}`);
    const held = holders(bp.joints.filter((j) => !j.anchor), seatOf(level));
    check(`…and holds the tank's seat`, held.length > 1 && held[0].y <= level.mark, held.map((j) => `${j.x},${j.y}`).join(' '));
    const run = shake(level, bp);
    check(`…stands through the quake and the wind`, run.result === 'stood' && !run.missed && run.broken === 0, `${run.result}, broken ${run.broken}, stress ${run.stress.toFixed(2)}, tank at ${run.top.toFixed(0)} (line ${level.mark})`);
    check(`…and costs ${cost} of the budget ${level.budget} (≤ 95 %)`, cost <= level.budget * 0.95, `${Math.round((cost / level.budget) * 100)} %`);
}

check('the platform: the highest joints, 3 px deep', topOf([{ x: 0, y: 100 }, { x: 40, y: 102 }, { x: 80, y: 104 }]).length === 2);
const at = (...xs: number[]) => xs.map((x) => ({ x, y: 300 }));
check('the seat is held by joints from its left end to its right end', holders(at(160, 200), 180).length === 2 && holders(at(140, 180, 220), 180).length === 3 && holders(at(180), 180).length === 0 && holders(at(180, 220), 180).length === 0);

/** Towers that are not at the seat: the tank falls (onto a lower top under the seat, or onto the foundation). */
const MISSED: { beams: BeamSpec[]; why: string; lands: number }[] = [
    { beams: tower(G, [140, 220], [140, 180, 220], [340], 'wood', 300), why: 'a tower ending in one joint', lands: G - 2 },
    { beams: tower(G, [140, 220], [140, 180, 220], [340], 'wood'), why: 'a tower below the line', lands: 340 },
    { beams: tower(G, [220], [220, 260], [340, 300], 'wood'), why: 'a tower beside the seat', lands: G - 2 },
];
for (const miss of MISSED) {
    const run = shake(LEVELS[0], design(LEVELS[0].anchors, miss.beams));
    check(`level 1: ${miss.why} – the tank falls`, run.missed && run.result === 'fell' && Math.abs(run.top - miss.lands) < 6 && run.time < CALM_S, `${run.result}, lands at ${run.top.toFixed(0)} (${miss.lands}) after ${run.time.toFixed(2)} s`);
}

for (const bad of BAD) {
    const level = LEVELS[bad.level];
    const run = shake(level, design(level.anchors, bad.beams));
    check(`level ${bad.level + 1}: ${bad.why} falls`, run.result === 'fell' && !run.missed, `${run.result}, broken ${run.broken}, stress ${run.stress.toFixed(2)}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
