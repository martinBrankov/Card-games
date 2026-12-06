/** „Пъзел 15“ logic: slides, solvable mixes, win, the machine. Run with `node tools/check/logic.mjs fifteen`. */
import { FifteenLogic } from '../../../src/game/fifteen/FifteenLogic';
import { createContext, move } from '../../../src/game/fifteen/moves';
import { SIZES, isSolved, mixed, slide, solvable, solvedBoard } from '../../../src/game/fifteen/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

check('the solved board', solvedBoard(3).join() === '1,2,3,4,5,6,7,8,0' && isSolved(solvedBoard(4)));
{
    const b = solvedBoard(4); // empty at 15
    const one = slide(b, 4, 14);
    check('a neighbour slides into the empty place', one.moved === 1 && one.tiles[15] === 15 && one.tiles[14] === 0);
    const row = slide(b, 4, 12);
    check('a tap at the row end slides three tiles', row.moved === 3 && row.tiles.slice(12).join() === '0,13,14,15');
    const col = slide(b, 4, 3);
    check('a tap up the column slides three tiles', col.moved === 3 && col.tiles[3] === 0 && col.tiles[15] === 12);
    check('a tap elsewhere does nothing', slide(b, 4, 5).moved === 0);
}
check('a known unsolvable board (14 and 15 swapped) is found', !solvable([...solvedBoard(4).slice(0, 13), 15, 14, 0], 4));
for (const [level, size] of Object.entries(SIZES)) {
    const boards = Array.from({ length: 40 }, (_, i) => mixed(size, seeded(i + 1)));
    check(`${level} (${size} × ${size}): mixed boards are solvable and not solved`, boards.every((b) => solvable(b, size) && !isSolved(b)));
    check(`${level}: every number once`, boards.every((b) => [...b].sort((x, y) => x - y).join() === [...solvedBoard(size)].sort((x, y) => x - y).join()));
}
{
    // one slide from solved: the reverse slide wins
    const near = slide(solvedBoard(3), 3, 7).tiles; // 8 moved right → empty at 7
    let ctx = createContext({ tiles: near });
    const step = move(ctx, 8, 5000);
    ctx = step.context;
    check('the last slide wins with moves and time', step.events.some((e) => e.type === 'won' && e.moves === 1 && e.time === 0) && ctx.finishedAt === 5000);
    check('no slides after the win', move(ctx, 7).context === ctx);
    const blocked = move(createContext({ tiles: solvedBoard(4) }), 0);
    check('a blocked tap is announced and changes nothing', blocked.events[0]?.type === 'blocked' && blocked.context.moves === 0);
}
{
    const logic = new FifteenLogic();
    let wins = 0;
    logic.on$('won').subscribe(() => wins++);
    logic.start({ tiles: slide(solvedBoard(4), 4, 11).tiles });
    check('starts playing', logic.snapshot?.hasTag('playing') === true);
    logic.send({ type: 'SLIDE', place: 15 });
    check('a winning slide → won', logic.snapshot?.hasTag('won') === true && wins === 1);
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    check('a new game of 5 × 5', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.size === 5 && logic.snapshot.context.moves === 0);
    logic.stop();
}

if (failures) {
    console.error(`✗ fifteen.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ fifteen.sim.ts: all passed');
