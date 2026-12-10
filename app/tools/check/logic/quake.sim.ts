/** „Земетресение“: the levels' data, a reference tower that stands through the quake and the wind on every level within its budget, and towers that must fall. Run with `node tools/check/logic.mjs quake`. */
import { costOf, type Blueprint } from '../../../src/game/build-kit/blueprint';
import { addStructure, breakOverloaded } from '../../../src/game/build-kit/structure';
import { GROUND, LEVELS, type QuakeLevel } from '../../../src/game/quake/levels';
import { END_S, MIN_PLATFORM, Shake, platform, quakeStrength, spanOf, topJoint, topOf, type ShakeResult } from '../../../src/game/quake/shake';
import { Truss } from '../../../src/game/truss';
import type { MaterialId } from '../../../src/game/build-kit/materials';
import { design, tower, type BeamSpec } from './build-designs';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('the quake grows, then calms, and is still before and after', quakeStrength(0.5) === 0 && quakeStrength(3) > 0.4 && Math.abs(quakeStrength(1 + 6 * 0.67) - 1) < 0.02 && quakeStrength(7.5) === 0);

/** Runs a tower's test; how it ended, the highest stress, beams broken. */
function shake(level: QuakeLevel, bp: Blueprint): { result: ShakeResult; stress: number; broken: number; top: number } {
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
        if (result) return { result, stress, broken, top: test.tank.y };
    }
    return { result: null, stress, broken, top: test.tank.y };
}

const G = GROUND;
/** A 40 px wide panel on the columns `a` and `a` + 40, from the row `below` up to `y`: a top for the tank. */
const cap = (below: number, y: number, m: MaterialId, a = 160): BeamSpec[] => [
    [a, below, a, y, m],
    [a + 40, below, a + 40, y, m],
    [a, y, a + 40, y, m],
    [a, below, a + 40, y, m],
];

/** Flat tops, at least `MIN_PLATFORM` wide (the tank stands on its legs). */
const GOOD: BeamSpec[][] = [
    [...tower(G, [140, 220], [140, 180, 220], [340], 'wood'), [140, 340, 160, 300, 'wood'], [180, 340, 160, 300, 'wood'], [180, 340, 200, 300, 'wood'], [220, 340, 200, 300, 'wood'], [160, 300, 200, 300, 'wood']],
    tower(G, [140, 220], [140, 180, 220], [340, 280, 240], 'wood'),
    tower(G, [160, 200], [160, 200], [340, 280, 240], 'wood'),
    [...tower(G, [120, 180, 240], [120, 160, 200, 240], [340, 280, 220], 'wood'), ...cap(220, 160, 'wood')],
    [...tower(G, [160, 200], [160, 200], [340, 280, 220, 160], 'wood'), [60, 400, 160, 280, 'cable'], [300, 400, 200, 280, 'cable']],
    tower(G, [140, 220], [140, 180, 220], [340, 280, 220, 160, 100], 'steel'),
];

const BAD: { level: number; beams: BeamSpec[]; why: string }[] = [
    { level: 0, beams: [[140, 400, 140, 340, 'wood'], [220, 400, 220, 340, 'wood'], [140, 340, 180, 340, 'wood'], [180, 340, 220, 340, 'wood'], [180, 340, 180, 300, 'wood'], [220, 340, 220, 300, 'wood'], [180, 300, 220, 300, 'wood']], why: 'posts without diagonals' },
    { level: 3, beams: tower(G, [180], [180, 220], [340, 280, 220, 160], 'wood'), why: 'a tower on one anchor' },
    { level: 4, beams: tower(G, [160, 200], [160, 200], [340, 280, 220, 160], 'wood'), why: 'the narrow tower without ropes' },
    { level: 5, beams: tower(G, [140, 220], [140, 180, 220], [340, 280, 220, 160, 100], 'wood'), why: 'a wooden skyscraper' },
];

for (const [i, level] of LEVELS.entries()) {
    const bp = design(level.anchors, GOOD[i]);
    const cost = costOf(bp);
    const top = topJoint(addStructure(new Truss(), bp), 180);
    check(`level ${i + 1} (${level.name}): the reference tower reaches the line`, !!top && top.y <= level.mark, `top ${top?.y}`);
    const seat = spanOf(platform(addStructure(new Truss(), bp)));
    check(`…its top is wide enough for the tank's legs`, seat >= MIN_PLATFORM, `${seat} px (at least ${MIN_PLATFORM})`);
    const run = shake(level, bp);
    check(`…stands through the quake and the wind`, run.result === 'stood' && run.broken === 0, `${run.result}, broken ${run.broken}, stress ${run.stress.toFixed(2)}, tank at ${run.top.toFixed(0)} (line ${level.mark})`);
    check(`…and costs ${cost} of the budget ${level.budget} (≤ 95 %)`, cost <= level.budget * 0.95, `${Math.round((cost / level.budget) * 100)} %`);
}

const spire = design(LEVELS[0].anchors, tower(G, [140, 220], [140, 180, 220], [340], 'wood', 300));
const spireTop = topOf(spire.joints.filter((j) => !j.anchor));
check('a tower ending in one joint has too narrow a top for the tank', spireTop.length === 1 && spanOf(spireTop) < MIN_PLATFORM, `${spireTop.length} joint(s), ${spanOf(spireTop)} px`);
check('the platform: the highest joints, 3 px deep', topOf([{ x: 0, y: 100 }, { x: 40, y: 102 }, { x: 80, y: 104 }]).length === 2 && spanOf([{ x: 20 }, { x: 60 }]) === 40);

for (const bad of BAD) {
    const level = LEVELS[bad.level];
    const run = shake(level, design(level.anchors, bad.beams));
    check(`level ${bad.level + 1}: ${bad.why} falls`, run.result === 'fell', `${run.result}, broken ${run.broken}, stress ${run.stress.toFixed(2)}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
