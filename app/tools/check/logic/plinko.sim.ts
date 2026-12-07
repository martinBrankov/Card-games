/** „Плинко“: the bank rules, the machine, and thousands of balls through the real board (slot spread, return per risk). Run with `node tools/check/logic.mjs plinko`. */
import { World } from '../../../src/game/physics';
import { BOARD, LANDED_DEPTH, buildBoard, dropBall, nudgeBalls, slotOf } from '../../../src/game/plinko/board';
import { PlinkoLogic } from '../../../src/game/plinko/PlinkoLogic';
import { betStep, createContext, drop, land, refill } from '../../../src/game/plinko/moves';
import { BETS, MULTIPLIERS, RISKS, SLOTS, START_BALANCE, payout } from '../../../src/game/plinko/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

for (const risk of RISKS) {
    const table = MULTIPLIERS[risk];
    check(`${risk}: ${SLOTS} symmetric slots`, table.length === SLOTS && table.every((m, i) => m === table[SLOTS - 1 - i]));
}

{
    let ctx = createContext({ balance: 100, bet: 50 });
    let step = drop(ctx);
    check('a drop takes the bet', step.context.balance === 50 && step.context.inFlight === 1 && step.events[0].type === 'dropped');
    ctx = drop(step.context).context;
    step = drop(ctx);
    check('no drop without chips for the bet', step.events[0].type === 'denied' && step.context === ctx);
    step = land(ctx, 0, 50, 'high');
    check('a ball pays its bet × its slot (with the risk it was dropped with)', step.context.balance === 0 + payout(50, 'high', 0) && step.context.inFlight === 1);
    const poor = land({ ...ctx, balance: 0, inFlight: 1 }, 6, 10, 'high');
    check('a bank under the smallest bet, no ball falling → broke', poor.events.some((e) => e.type === 'broke'));
    check('refill gives the start bank back', refill(poor.context).context.balance === START_BALANCE);
    check('refill only when broke', refill(createContext()).events.length === 0);
    check('bets step up and down and stop at the ends', betStep(createContext({ bet: BETS[0] }), -1).events.length === 0 && betStep(createContext({ bet: BETS[0] }), 1).context.bet === BETS[1]);
    let max = createContext({ balance: 100000, bet: 10 });
    for (let i = 0; i < 12; i++) max = drop(max).context;
    check('at most 10 balls in the air', max.inFlight === 10);
}
{
    const logic = new PlinkoLogic();
    const seen: string[] = [];
    logic.on$('broke').subscribe(() => seen.push('broke'));
    logic.on$('refilled').subscribe(() => seen.push('refilled'));
    logic.start({ balance: 10, bet: 10 });
    logic.send({ type: 'DROP' });
    logic.send({ type: 'LANDED', slot: 6, bet: 10, risk: 'high' });
    check('the machine goes broke after the last chips are lost', logic.snapshot?.hasTag('broke') === true && seen.includes('broke'), `balance ${logic.snapshot?.context.balance}`);
    logic.send({ type: 'REFILL' });
    check('… and plays again after a refill', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.balance === START_BALANCE);
    logic.destroy();
}
{
    // the real board: balls one after another (they pass through each other, so several at once is the same)
    const counts = new Array(SLOTS).fill(0);
    const random = seeded(7);
    const world = new World({ hz: BOARD.hz });
    buildBoard(world);
    const BALLS = 8000;
    let lost = 0;
    let stuck = 0;
    for (let batch = 0; batch < BALLS / 50; batch++) {
        const balls = Array.from({ length: 50 }, () => dropBall(world, random));
        for (let s = 0; s < BOARD.hz * 9 && balls.some((b) => !b.removed); s++) {
            nudgeBalls(world.run(1), random);
            for (const b of balls) {
                if (b.removed) continue;
                if (b.y > BOARD.slotTop + LANDED_DEPTH) {
                    counts[slotOf(b.x)]++;
                    world.remove(b);
                } else if (b.y > BOARD.height + 40 || b.x < -20 || b.x > BOARD.width + 20) {
                    lost++;
                    world.remove(b);
                }
            }
        }
        for (const b of balls)
            if (!b.removed) {
                stuck++;
                world.remove(b);
            }
    }
    check('every ball lands in a slot (none lost, none stuck)', lost === 0 && stuck === 0, `lost ${lost}, stuck ${stuck}`);
    const landed = counts.reduce((s, c) => s + c, 0) || 1;
    const spread = counts.map((c) => ((c / landed) * 100).toFixed(1)).join(' ');
    const mean = counts.reduce((s, c, i) => s + c * i, 0) / landed;
    check('the spread is centred', Math.abs(mean - (SLOTS - 1) / 2) < 0.25, `mean slot ${mean.toFixed(2)} · % per slot: ${spread}`);
    // the edges of „high“ pay 170× and fall ≈ 1 in 4000: its sample return is noisy
    const band: Record<string, [number, number]> = { low: [0.93, 1.0], medium: [0.9, 1.02], high: [0.8, 1.12] };
    for (const risk of RISKS) {
        const back = counts.reduce((s, c, i) => s + c * MULTIPLIERS[risk][i], 0) / landed;
        const [lo, hi] = band[risk];
        check(`${risk}: return with the real physics ${Math.round(lo * 100)}…${Math.round(hi * 100)} %`, back > lo && back <= hi, `${(back * 100).toFixed(1)} %`);
    }
    const middle = counts[(SLOTS - 1) / 2] / landed;
    check('the middle slot gets ≈ the share of fair coins (22.6 %)', middle > 0.19 && middle < 0.26, `${(middle * 100).toFixed(1)} %`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
