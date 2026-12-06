/** „Точки и квадратчета“ logic: lines and boxes, closing, the extra line, the bot's levels, whole games, the machine. Run with `node tools/check/logic.mjs dots`. */
import { DotsLogic } from '../../../src/game/dots/DotsLogic';
import { botLine, closing, safe } from '../../../src/game/dots/bot';
import { createContext, drawLine } from '../../../src/game/dots/moves';
import { GRID, boxesOf, draw, lineCount, sides } from '../../../src/game/dots/rules';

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

check('5 × 5 boxes have 60 lines', lineCount(GRID) === 60);
check('every box has 4 sides, each side borders that box', Array.from({ length: 25 }, (_, b) => b).every((b) => sides(b, GRID).every((l) => boxesOf(l, GRID).includes(b))));
check('edge lines border one box, inner lines two', boxesOf(0, GRID).length === 1 && boxesOf(5, GRID).length === 2);
{
    let lines = new Array<number>(60).fill(0);
    let boxes = new Array<number>(25).fill(0);
    const [top, bottom, left, right] = sides(0, GRID);
    for (const l of [top, bottom, left]) ({ lines, boxes } = draw(lines, boxes, l, 1, GRID));
    check('three sides: the fourth closes', closing(lines, GRID).includes(right) && !safe(lines, GRID).includes(right));
    const d = draw(lines, boxes, right, 2, GRID);
    check('closing wins the box', d.closed.join() === '0' && d.boxes[0] === 2);
    let ctx = createContext();
    for (const l of [top, bottom, left]) ctx = { ...ctx, lines: draw(ctx.lines, ctx.boxes, l, 1, GRID).lines };
    const step = drawLine(ctx, right);
    check('closing keeps the turn', step.context.turn === 1 && step.context.boxes[0] === 1);
    for (const level of ['easy', 'medium', 'hard']) check(`${level} takes a box it can close`, Array.from({ length: 10 }, (_, i) => botLine(lines, boxes, level, GRID, seeded(i + 1))).filter((l) => l === right).length >= 7);
}
/** One game: levels per side; returns the boxes. */
function game(a: string, b: string, random: () => number) {
    let ctx = createContext({ random });
    for (let n = 0; n < 60 && ctx.result === null; n++) ctx = drawLine(ctx, botLine(ctx.lines, ctx.boxes, ctx.turn === 1 ? a : b, GRID, random)).context;
    return { one: ctx.boxes.filter((x) => x === 1).length, two: ctx.boxes.filter((x) => x === 2).length, done: ctx.result !== null };
}
{
    let done = 0;
    let medium = 0;
    let hard = 0;
    for (let g = 0; g < 30; g++) {
        const r = game('easy', 'medium', seeded(100 + g));
        if (r.done && r.one + r.two === 25) done++;
        if (r.two > r.one) medium++;
        const h = game('medium', 'hard', seeded(400 + g));
        if (h.two > h.one) hard++;
    }
    check('30 games: every box taken', done === 30);
    check('medium beats easy', medium >= 25, `${medium}/30`);
    check('hard beats medium more often than not', hard >= 16, `${hard}/30`);
}

async function main(): Promise<void> {
    const logic = new DotsLogic();
    const seen: string[] = [];
    for (const type of ['drawn', 'over'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ level: 'medium', botDelay: 1, random: seeded(2) });
    logic.send({ type: 'DRAW', line: 0 });
    await sleep(20);
    check('player then Георги', seen.filter((s) => s === 'drawn').length >= 2 && logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'DRAW', line: 0 });
    check('a drawn line cannot be drawn again', logic.snapshot?.hasTag('playerTurn') === true);
    for (let n = 0; n < 200 && !logic.snapshot?.hasTag('over'); n++) {
        const s = logic.snapshot!;
        if (s.hasTag('playerTurn')) logic.send({ type: 'DRAW', line: s.context.lines.findIndex((l) => !l) });
        await sleep(3);
    }
    check('a whole game reaches the end', logic.snapshot?.hasTag('over') === true && seen.includes('over'));
    logic.stop();

    if (failures) {
        console.error(`✗ dots.sim.ts: ${failures} failed`);
        process.exit(1);
    }
    console.log('✓ dots.sim.ts: all passed');
}

void main();
