/** „Балони“ logic: spawns per level, right and wrong taps, numbers in order, escapes, rounds, the machine. Run with `node tools/check/logic.mjs balloons`. */
import { BalloonsLogic } from '../../../src/game/balloons/BalloonsLogic';
import { createContext, escaped, newRound, spawn, tap } from '../../../src/game/balloons/moves';
import { COLORS, LEVELS, pickTarget } from '../../../src/game/balloons/rules';
import type { BalloonsContext } from '../../../src/game/balloons/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

/** Lets balloons go until the sky is full. */
function fill(ctx: BalloonsContext): BalloonsContext {
    for (let k = 0; k < 20; k++) ctx = spawn(ctx).context;
    return ctx;
}

for (const [level, rules] of Object.entries(LEVELS)) {
    const ctx = fill(createContext({ level, seed: 17 }));
    check(`${level}: at most ${rules.max} balloons in the sky`, ctx.sky.length <= rules.max && ctx.sky.length > 0);
    check(`${level}: they start inside and rise at the level's speed`, ctx.sky.every((b) => b.x >= 0.1 && b.x <= 0.9 && b.speed >= rules.speed[0] && b.speed <= rules.speed[1]));
}

{
    let ctx = fill(createContext({ level: 'easy', seed: 3 }));
    let pops = 0;
    for (let k = 0; k < 40 && !ctx.done; k++) {
        const b = ctx.sky[0] ?? spawn(ctx).context.sky[0];
        if (!ctx.sky.length) ctx = spawn(ctx).context;
        const s = tap(ctx, ctx.sky[0].id);
        if (s.events.some((e) => e.type === 'popped')) pops++;
        ctx = spawn(s.context).context;
        void b;
    }
    check('easy: every balloon counts, 10 finish the round', ctx.done && pops === 10 && ctx.wins === 1 && ctx.mistakes === 0);
}

{
    let ctx = createContext({ level: 'medium', seed: 21 });
    check('medium: a colour to pop', ctx.target !== null && (COLORS as readonly string[]).includes(ctx.target));
    let wanted = 0;
    let all = 0;
    for (let k = 0; k < 400; k++) {
        ctx = spawn({ ...ctx, sky: [] }).context;
        all++;
        if (ctx.sky[0].kind === ctx.target) wanted++;
    }
    check('medium: the wanted colour comes often (≈ 45 %)', wanted / all > 0.35 && wanted / all < 0.6, `(${Math.round((wanted / all) * 100)} %)`);
    const sky = [{ id: 1, kind: ctx.target!, x: 0.5, speed: 60 }, { id: 2, kind: COLORS.find((c) => c !== ctx.target)!, x: 0.5, speed: 60 }];
    const base = { ...ctx, sky, count: 0 };
    const no = tap(base, 2);
    check('medium: another colour only shakes (a mistake)', no.events[0]?.type === 'wrong' && no.context.count === 0 && no.context.sky.length === 2 && no.context.mistakes === 1);
    const yes = tap(base, 1);
    check('medium: the colour bursts and counts', yes.events[0]?.type === 'popped' && yes.context.count === 1 && yes.context.sky.length === 1);
    const targets = new Set<string>();
    let last = ctx;
    for (let k = 0; k < 30; k++) {
        const next = newRound(last, 'medium').context;
        if (next.target === last.target) targets.add('same');
        targets.add(next.target!);
        last = next;
    }
    check('medium: a new round never asks for the same colour again', !targets.has('same') && targets.size >= 4);
    check('pickTarget never repeats', COLORS.every((c) => [0, 0.3, 0.6, 0.99].every((r) => pickTarget(c, r) !== c)));
}

{
    let ctx = fill(createContext({ level: 'hard', seed: 8 }));
    check('hard: numbered balloons, each number once in the sky', ctx.sky.every((b) => b.label) && new Set(ctx.sky.map((b) => b.label)).size === ctx.sky.length);
    const two = ctx.sky.find((b) => b.label !== '1');
    if (two) check('hard: a number out of order only shakes', tap(ctx, two.id).events[0]?.type === 'wrong');
    let order: string[] = [];
    for (let k = 0; k < 200 && !ctx.done; k++) {
        const want = ctx.sky.find((b) => b.label === String(ctx.next));
        if (want) {
            ctx = tap(ctx, want.id).context;
            order.push(want.label!);
        } else if (ctx.sky.length) {
            ctx = escaped(ctx, ctx.sky[0].id).context; // the others fly away
        }
        ctx = spawn(ctx).context;
    }
    check('hard: 1 to 5 in order finish the round (flown numbers come again)', ctx.done && order.join() === '1,2,3,4,5', order.join());
    order = [];
}

{
    const logic = new BalloonsLogic();
    let rounds = 0;
    logic.on$('roundDone').subscribe(() => rounds++);
    logic.start({ level: 'easy', seed: 4 });
    for (let k = 0; k < 60 && !logic.snapshot?.hasTag('done'); k++) {
        logic.send({ type: 'SPAWN' });
        const b = logic.snapshot!.context.sky[0];
        if (b) logic.send({ type: 'TAP', id: b.id });
    }
    check('the machine: a round → done', logic.snapshot?.hasTag('done') === true && rounds === 1);
    logic.send({ type: 'SPAWN' });
    check('no balloons while „Браво!“ shows', logic.snapshot!.context.sky.length === 0);
    logic.send({ type: 'NEXT' });
    check('NEXT: a new round, the wins kept', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.count === 0 && logic.snapshot.context.wins === 1);
    logic.send({ type: 'NEW_GAME', level: 'medium' });
    check('another level: a colour to pop', logic.snapshot!.context.target !== null && logic.snapshot!.context.goal === 8);
    logic.stop();
}

if (failures) {
    console.error(`✗ balloons.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ balloons.sim.ts: all passed');
