/** „Змии и стълби“ logic: steps, bouncing from 100, ladders, snakes, a six, whole games, the machine. Run with `node tools/check/logic.mjs ladders`. */
import { LaddersLogic } from '../../../src/game/ladders/LaddersLogic';
import { createContext, roll } from '../../../src/game/ladders/moves';
import { LINKS, advance } from '../../../src/game/ladders/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

check('links start and end on the board, no square twice', LINKS.every((l) => l.from > 1 && l.from < 100 && l.to >= 1 && l.to <= 100) && new Set(LINKS.map((l) => l.from)).size === LINKS.length);
check('no link ends where another starts', LINKS.every((l) => !LINKS.some((m) => m.from === l.to)));
check('a plain walk', advance(10, 3).path.join() === '11,12,13' && advance(10, 3).ride === 46);
check('a ladder up', advance(1, 3).to === 25);
check('a snake down', advance(95, 4).to === 41);
check('past 100 walks back', advance(98, 4).path.join() === '99,100,99,98' && advance(98, 4).to === 98);
{
    const six = roll(createContext({ squares: [20, 0] }), 6);
    check('a six rolls again', six.context.turn === 0 && six.events.some((e) => e.type === 'moved' && e.again));
    const win = roll(createContext({ squares: [97, 0] }), 3);
    check('exactly 100 wins', win.context.winner === 0 && win.events.some((e) => e.type === 'won'));
    let finished = 0;
    for (let g = 0; g < 200; g++) {
        let ctx = createContext({ random: seeded(g + 1) });
        for (let n = 0; n < 2000 && ctx.winner === null; n++) ctx = roll(ctx).context;
        if (ctx.winner !== null) finished++;
    }
    check('200 games all end', finished === 200);
}

async function main(): Promise<void> {
    const logic = new LaddersLogic();
    const seen: string[] = [];
    for (const type of ['rolled', 'moved', 'won'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ botDelay: 1, random: seeded(3) });
    logic.send({ type: 'ROLL' });
    check('a roll waits to be shown', logic.snapshot?.hasTag('moving') === true && seen.join() === 'rolled,moved');
    logic.send({ type: 'ROLL' });
    check('no second roll while moving', seen.filter((s) => s === 'rolled').length === 1);
    for (let n = 0; n < 3000 && !logic.snapshot?.hasTag('over'); n++) {
        const s = logic.snapshot!;
        if (s.hasTag('moving')) logic.send({ type: 'DONE' });
        else if (s.hasTag('playerTurn')) logic.send({ type: 'ROLL' });
        else await sleep(2);
    }
    if (logic.snapshot?.hasTag('moving')) logic.send({ type: 'DONE' });
    check('a whole game reaches 100', logic.snapshot?.hasTag('over') === true && seen.includes('won'));
    logic.send({ type: 'NEW_GAME' });
    check('NEW_GAME: both at the start', logic.snapshot!.context.squares.join() === '0,0');
    logic.stop();

    if (failures) {
        console.error(`✗ ladders.sim.ts: ${failures} failed`);
        process.exit(1);
    }
    console.log('✓ ladders.sim.ts: all passed');
}

void main();
