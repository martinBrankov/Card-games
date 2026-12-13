/** „Риболов“: casting, nibbles and the bite's window, early strikes, the fight (reeling, snapping, slack), the session, and an angler bot. Run with `node tools/check/logic.mjs fishing`. */
import { FishingLogic } from '../../../src/game/fishing/FishingLogic';
import { advance, cast, createContext, strike } from '../../../src/game/fishing/moves';
import { KINDS, LEVELS, SESSION, SURFACE } from '../../../src/game/fishing/rules';
import type { FishingContext } from '../../../src/game/fishing/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const DT = 1 / 60;

/** Runs frames until `until` holds or `max` s pass. */
function run(c: FishingContext, holding: (c: FishingContext) => boolean, until: (c: FishingContext) => boolean, max: number, seen: string[] = []): FishingContext {
    for (let t = 0; t < max && !until(c); t += DT) {
        const s = advance(c, DT, holding(c));
        for (const e of s.events) seen.push(e.type);
        c = s.context;
    }
    return c;
}

/** A context with one fish of `kind` swimming right at the hook's spot. */
function withFish(kind: number, level = 'easy'): FishingContext {
    const c = createContext({ level, seed: 7 });
    const y = SURFACE + (KINDS[kind].depth[0] + KINDS[kind].depth[1]) / 2;
    return { ...c, fish: [{ id: 999, kind, x: 120, y, dir: 1, baseY: y, phase: 0, shy: 0 }], hook: { x: 170, y, target: y, state: 'waiting' } };
}

{
    let c = createContext({ seed: 3 });
    check('the lake starts full', c.fish.length === LEVELS.easy.fish);
    c = cast(c, 180, 300).context;
    c = run(c, () => false, (x) => x.hook.state === 'waiting', 3);
    check('a cast sinks the hook to its spot', c.hook.state === 'waiting' && Math.abs(c.hook.y - 300) < 1);
    const seen: string[] = [];
    let f = run(withFish(1), () => false, (x) => x.bite !== null && x.bite.nibble <= 0, 8, seen);
    check('a fish near the hook comes, nibbles, then bites', f.bite !== null && seen.includes('nibble') && seen.includes('bite'));
    const early = strike({ ...withFish(1), bite: { fish: 999, nibble: 0.5, window: 0.7 } });
    check('a strike while it only nibbles scares it, the hook comes back', early.context.hook.state === 'none' && early.events.some((e) => e.type === 'missed' && e.early) && early.context.fish[0].shy > 0);
    const hooked = strike(f);
    check('a strike in the window hooks it', hooked.context.fight !== null && hooked.events.some((e) => e.type === 'hooked'));
    const late: string[] = [];
    run(f, () => false, (x) => x.bite === null, 3, late);
    check('waiting past the window loses the bite', late.includes('missed'));
    // the fight
    f = hooked.context;
    const always = run(f, () => true, (x) => x.fight === null, 30);
    check('reeling a perch all the time either lands it or snaps the line – it ends', always.fight === null);
    const never: string[] = [];
    run(f, () => false, (x) => x.fight === null, 30, never);
    check('never reeling: slack, the fish gets away', never.includes('lost'));
    // a careful angler: reels while the fish rests, eases while it pulls or the line is tight
    const careful = run(f, (x) => !!x.fight && x.fight.pulling <= 0 && x.fight.tension < 0.7, (x) => x.fight === null, 40);
    check('a careful angler lands the perch', careful.caught.includes(1) && careful.score === KINDS[1].points, `score ${careful.score}`);
    const catfish = strike(run(withFish(4, 'hard'), () => false, (x) => x.bite !== null && x.bite.nibble <= 0, 10)).context;
    const blunt = run(catfish, () => true, (x) => x.fight === null, 30, never);
    check('reeling a catfish non-stop on hard snaps the line', !blunt.caught.includes(4));
}

// Bait inside the fish's body length must not make it swim in reverse or flip every tick.
for (const dir of [-1, 1]) {
    const c = withFish(3);
    const fish = c.fish[0];
    fish.x = c.hook.x - dir * 5;
    fish.dir = -dir;
    const next = advance(c, DT, false).context;
    check('near bait faces the hook ' + dir, next.bite?.fish === fish.id && next.fish[0].dir === dir);
}

/** An angler bot: casts at the nearest fish's mouth level, strikes at the bite, plays the fish carefully. */
for (const level of Object.keys(LEVELS)) {
    const logic = new FishingLogic();
    logic.start({ level, seed: 21 + level.length });
    let frames = 0;
    while (logic.snapshot!.hasTag('playing') && frames++ < 60 * (SESSION + 40)) {
        const c = logic.snapshot!.context;
        if (c.hook.state === 'none') {
            const target = c.fish.filter((f) => KINDS[f.kind].speed > 0).sort((a, b) => KINDS[b.kind].points - KINDS[a.kind].points)[0];
            if (target) logic.send({ type: 'CAST', x: target.x + target.dir * 70, y: target.y });
        }
        if (c.bite && c.bite.nibble <= 0) logic.send({ type: 'STRIKE' });
        const holding = !!c.fight && c.fight.pulling <= 0 && c.fight.tension < 0.7;
        logic.send({ type: 'TICK', dt: DT, holding });
    }
    const c = logic.snapshot!.context;
    check(`${level}: a session ends with fish caught`, c.over && c.caught.length >= 2, `${c.caught.length} fish, ${c.score} points: ${c.caught.map((k) => KINDS[k].name).join(', ')}`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
