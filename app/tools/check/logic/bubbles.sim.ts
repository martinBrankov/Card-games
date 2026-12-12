/** „Балончета“: the honeycomb, a shot's flight and bounce, sticking, popping, falling, new rows, the win and the end, and an aiming bot. Run with `node tools/check/logic.mjs bubbles`. */
import { BubblesLogic } from '../../../src/game/bubbles/BubblesLogic';
import { createContext, shoot, swap } from '../../../src/game/bubbles/moves';
import { CANNON, COLS, LEVELS, MAX_ANGLE, ROWS, centre, floating, group, inside, lost, makeBoard, neighbours, pushRow, trace, type Board } from '../../../src/game/bubbles/rules';
import type { BubblesContext } from '../../../src/game/bubbles/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const empty = (): Board => Array(ROWS * COLS).fill(-1);

{
    check('a shifted row has one bubble less', inside(1, 10, 0) === false && inside(0, 10, 0) && inside(1, 10, 1));
    const n = neighbours(2, 3, 0).map(([r, c]) => `${r},${c}`).sort();
    check('six neighbours in the honeycomb', n.length === 6 && n.join() === ['1,2', '1,3', '2,2', '2,4', '3,2', '3,3'].sort().join(), n.join());
    const ok = neighbours(2, 3, 0).every(([r, c]) => {
        const [x, y] = centre(r, c, 0);
        const [x0, y0] = centre(2, 3, 0);
        return Math.abs(Math.hypot(x - x0, y - y0) - 1) < 1e-9;
    });
    check('…each exactly one bubble away', ok);
    const up = trace(empty(), 0, 0);
    check('straight up on an empty board sticks to the ceiling in the middle', up.cell === 5 && up.path.length === 2);
    const side = trace(empty(), 0, MAX_ANGLE);
    check('a steep shot bounces off the wall', side.path.length > 2 && side.cell >= 0 && side.cell < COLS, `${side.path.length - 2} bounces, cell ${side.cell}`);
    const b = empty();
    b[5] = 1;
    const under = trace(b, 0, 0);
    check('a shot under a bubble sticks just below it', Math.floor(under.cell / COLS) === 1, `cell ${under.cell}`);
}
{
    const b = empty();
    b[4] = 2;
    b[5] = 2;
    b[COLS + 4] = 3;
    check('a group of one colour', group(b, 0, 4, 0).length === 2);
    const c = createContext({ board: b, current: 2, next: 2 });
    // aim at the gap right of the two (row 0, col 6): from the cannon
    const [tx, ty] = centre(0, 6, 0);
    const angle = Math.atan2(tx - CANNON[0], CANNON[1] - ty);
    const s = shoot(c, angle);
    const shot = s.events.find((e) => e.type === 'shot');
    check('three of a colour pop, the bubble hanging under them falls', shot?.type === 'shot' && shot.popped.length === 3 && shot.dropped.length === 1 && s.context.won, JSON.stringify(shot?.type === 'shot' ? [shot.popped.length, shot.dropped.length] : null));
    check('…and win: 3 × 10 + 20 points', s.context.score === 50);
    const hang = empty();
    hang[COLS + 3] = 1;
    check('a bubble not hanging from the ceiling floats', floating(hang, 0).length === 1);
    const pushed = pushRow(makeBoard('easy', 4).board, 0, [0, 1], 9);
    check('a new row pushes everything down and flips the rows', pushed.parity === 1 && pushed.board.slice(0, COLS - 1).every((v) => v >= 0) && pushed.board[COLS - 1] === -1);
    const low = empty();
    low[(ROWS - 1) * COLS + 2] = 0;
    check('a bubble on the line ends the game', lost(low));
    const sw = swap(createContext({ seed: 3 }));
    check('a swap trades the two bubbles', sw.context.current === createContext({ seed: 3 }).next);
}
{
    let c = createContext({ level: 'hard', seed: 5 });
    let pushes = 0;
    for (let k = 0; k < 30 && !c.over; k++) {
        const s = shoot(c, 0.3 * ((k % 5) - 2));
        if (s.events.some((e) => e.type === 'shot' && e.pushed)) pushes++;
        c = s.context;
    }
    check('careless shots bring new rows and the end', pushes > 0 && (c.over || pushes >= 3), `${pushes} rows, over ${c.over}`);
}

/** Tries every degree and takes the shot that pops the most (or lands next to its colour, highest up). */
function aim(ctx: BubblesContext): number {
    let best = 0;
    let bestScore = -Infinity;
    for (let deg = -78; deg <= 78; deg += 1) {
        const angle = (deg * Math.PI) / 180;
        const s = shoot(ctx, angle);
        const shot = s.events.find((e) => e.type === 'shot');
        if (shot?.type !== 'shot') continue;
        const t = trace(ctx.board, ctx.parity, angle);
        const row = Math.floor(t.cell / COLS);
        const near = neighbours(row, t.cell % COLS, ctx.parity).filter(([r, cc]) => ctx.board[r * COLS + cc] === ctx.current).length;
        const score = shot.popped.length * 10 + shot.dropped.length * 15 + near * 3 - row * 0.5 - (s.context.over ? 1000 : 0);
        if (score > bestScore) {
            bestScore = score;
            best = angle;
        }
    }
    return best;
}

for (const level of Object.keys(LEVELS)) {
    let wins = 0;
    let shots = 0;
    for (let game = 0; game < 4; game++) {
        const logic = new BubblesLogic();
        logic.start({ level, seed: 11 + game * 7 + level.length });
        let k = 0;
        while (logic.snapshot!.hasTag('playing') && k++ < 300) logic.send({ type: 'SHOOT', angle: aim(logic.snapshot!.context) });
        if (logic.snapshot!.hasTag('won')) wins++;
        shots += logic.snapshot!.context.shots;
        logic.destroy();
    }
    check(`${level}: an aiming bot wins some games`, wins >= (level === 'hard' ? 1 : 2), `${wins}/4 won, ${Math.round(shots / 4)} shots a game`);
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
