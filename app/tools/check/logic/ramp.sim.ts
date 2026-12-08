/** „Рампа“: the levels' data, a reference ramp that gets the car over on every level within its budget, and runs that must fail. Run with `node tools/check/logic.mjs ramp`. */
import { costOf, type Blueprint } from '../../../src/game/build-kit/blueprint';
import { addStructure, breakOverloaded } from '../../../src/game/build-kit/structure';
import { Jump, addCar, type JumpResult } from '../../../src/game/ramp/jump';
import { LEVELS, type RampLevel } from '../../../src/game/ramp/levels';
import { Truss, vehiclePose } from '../../../src/game/truss';
import { design, type BeamSpec } from './build-designs';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

function run(level: RampLevel, bp: Blueprint): { result: JumpResult; time: number; stress: number; broken: number; x: number } {
    const truss = new Truss();
    truss.ground = level.rock.flatMap((poly) => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] })));
    const s = addStructure(truss, bp);
    const jump = new Jump(addCar(truss), level);
    let stress = 0;
    let broken = 0;
    let time = 0;
    for (let i = 0; i < 60 * 14; i++) {
        const events = truss.step(1 / 60);
        time += 1 / 60;
        for (const link of s.links.values()) if (!link.broken) stress = Math.max(stress, link.stress);
        broken += breakOverloaded(truss, events.overloaded).length;
        const result = jump.update(1 / 60, time);
        if (result) return { result, time, stress, broken, x: vehiclePose(jump.car).x };
    }
    return { result: null, time, stress, broken, x: vehiclePose(jump.car).x };
}

/** A gentle ramp (lip at 200, 220) and a steep one (lip at 200, 200), from the road anchor at x = 120 (low anchor at 320). */
const GENTLE: BeamSpec[] = [
    [120, 260, 160, 240, 'road'],
    [160, 240, 200, 220, 'road'],
    [120, 320, 160, 280, 'wood'],
    [120, 260, 160, 280, 'wood'],
    [160, 280, 160, 240, 'wood'],
    [160, 280, 200, 220, 'wood'],
];
const STEEP: BeamSpec[] = [
    [120, 260, 160, 240, 'road'],
    [160, 240, 200, 220, 'road'],
    [200, 220, 220, 200, 'road'],
    [120, 320, 160, 280, 'steel'],
    [120, 260, 160, 280, 'wood'],
    [160, 280, 160, 240, 'wood'],
    [160, 280, 200, 220, 'steel'],
    [160, 280, 200, 260, 'wood'],
    [200, 260, 200, 220, 'wood'],
    [200, 260, 220, 200, 'wood'],
];
/** From the island (anchors at 260): a small kicker. */
const KICKER: BeamSpec[] = [
    [260, 260, 280, 240, 'road'],
    [280, 240, 300, 240, 'road'],
    [260, 320, 280, 280, 'wood'],
    [260, 260, 280, 280, 'wood'],
    [280, 280, 280, 240, 'wood'],
    [280, 280, 300, 240, 'wood'],
];

const GOOD: BeamSpec[][] = [GENTLE, GENTLE, STEEP, STEEP, GENTLE, [[120, 260, 160, 240, 'road'], [120, 320, 160, 280, 'wood'], [120, 260, 160, 280, 'wood'], [160, 280, 160, 240, 'wood'], ...KICKER]];
const BAD: { level: number; beams: BeamSpec[]; why: string }[] = [
    { level: 0, beams: [[120, 260, 160, 260, 'road']], why: 'a flat piece of road' },
    { level: 3, beams: GENTLE, why: 'the gentle ramp against the wall' },
    { level: 4, beams: STEEP, why: 'the steep ramp under the low ceiling' },
    { level: 2, beams: GENTLE, why: 'the gentle ramp to the higher bank' },
    { level: 2, beams: [[120, 260, 180, 260, 'road'], [120, 320, 180, 260, 'steel']], why: 'a flat piece held up' },
];

for (const [i, level] of LEVELS.entries()) {
    let bp: Blueprint;
    try {
        bp = design(level.anchors, GOOD[i]);
    } catch (e) {
        check(`level ${i + 1} (${level.name}): the reference ramp can be built`, false, String(e));
        continue;
    }
    const cost = costOf(bp);
    const r = run(level, bp);
    check(`level ${i + 1} (${level.name}): the reference ramp gets the car over`, r.result === 'landed' && r.broken === 0, `${r.result} in ${r.time.toFixed(1)} s at x ${r.x.toFixed(0)}, broken ${r.broken}, stress ${r.stress.toFixed(2)}`);
    check(`…and costs ${cost} of the budget ${level.budget} (≤ 95 %)`, cost <= level.budget * 0.95, `${Math.round((cost / level.budget) * 100)} %`);
}

for (const bad of BAD) {
    const level = LEVELS[bad.level];
    const r = run(level, design(level.anchors, bad.beams));
    check(`level ${bad.level + 1}: ${bad.why} fails`, r.result !== 'landed', `${r.result} at x ${r.x.toFixed(0)}`);
}
{
    const r = run(LEVELS[0], design(LEVELS[0].anchors, []));
    check('nothing built: the car falls', r.result === 'fell', `${r.result}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
