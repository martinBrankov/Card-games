/** „Падащи блокчета“: pieces, turning by walls, rows clearing, scoring, speed, the end, and a careful bot that plays long. Run with `node tools/check/logic.mjs falling-blocks`. */
import { FallingBlocksLogic } from '../../../src/game/falling-blocks/FallingBlocksLogic';
import { createContext, down, drop, left, right, tick, turn } from '../../../src/game/falling-blocks/moves';
import { COLS, LEVELS, PIECES, ROWS, bag, cellsOf, dropDistance, fits, lock, shape, spawn, stepMs, turned, type Piece } from '../../../src/game/falling-blocks/rules';
import type { FallingBlocksContext } from '../../../src/game/falling-blocks/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const empty = () => Array(COLS * ROWS).fill(0);

{
    const fourTurns = Object.keys(PIECES).every((k) => JSON.stringify(shape(k, 4)) === JSON.stringify(shape(k, 0)) && shape(k, 1).length === PIECES[k].length);
    check('every piece comes back after four turns', fourTurns);
    const b = bag('medium', 7);
    check('a bag holds each piece of the level once', [...b.kinds].sort().join() === [...LEVELS.medium.pieces].sort().join());
    const p = spawn('I4');
    check('a piece starts at the top in the middle', p.y === 0 && cellsOf(p).every(([x]) => x >= 2 && x <= 6));
    const wall: Piece = { kind: 'I4', turn: 1, x: COLS - 1, y: 4 };
    const t = turned(empty(), wall);
    check('a turn by the wall is nudged inside', t !== null && cellsOf(t).every(([x]) => x >= 0 && x < COLS));
    check('the drop distance reaches the floor', dropDistance(empty(), spawn('O4')) === ROWS - 2);
    const board = empty();
    for (let x = 0; x < COLS - 1; x++) board[(ROWS - 1) * COLS + x] = 1;
    const done = lock(board, { kind: 'I3', turn: 1, x: COLS - 1, y: ROWS - 3 });
    check('a full row clears and the rest falls', done.rows.join() === String(ROWS - 1) && done.board.slice((ROWS - 1) * COLS).filter(Boolean).length === 1);
    check('the fall speeds up and never below 90 ms', stepMs('easy', 1) === 900 && stepMs('easy', 2) === 835 && stepMs('hard', 40) === 90);
}
{
    let c = createContext({ level: 'easy', seed: 11 });
    const x0 = c.piece!.x;
    c = left(c).context;
    c = right(right(c).context).context;
    check('left and right move the piece', c.piece!.x === x0 + 1);
    for (let k = 0; k < 20; k++) c = left(c).context;
    check('the wall stops it', cellsOf(c.piece!).some(([x]) => x === 0) && fits(c.board, c.piece!));
    const before = c.piece!.turn;
    c = turn(c).context;
    check('a turn', c.piece!.turn !== before || c.piece!.kind === 'O4');
    const y0 = c.piece!.y;
    c = tick(c).context;
    check('a fall step moves it down', c.piece!.y === y0 + 1);
    const s0 = c.score;
    c = down(c).context;
    check('a step down by the player scores 1', c.score === s0 + 1);
    const kind = c.piece!.kind;
    const s1 = c.score;
    const d = dropDistance(c.board, c.piece!);
    const step = drop(c);
    check('a drop locks at the bottom (2 points a row) and brings the next piece', step.events.some((e) => e.type === 'locked') && step.context.score === s1 + d * 2 && step.context.piece !== null && step.context.board.some(Boolean), kind);
    let o = createContext({ level: 'hard', seed: 3 });
    let n = 0;
    while (!o.over && n++ < 200) o = drop(o).context;
    check('dropping without moving ends the game', o.over && n < 60, `${n} pieces`);
}

/** A careful player: tries every turn and column, keeps the fewest holes and the lowest stack. */
function best(ctx: FallingBlocksContext): { turns: number; x: number } {
    let pick = { turns: 0, x: ctx.piece!.x, score: -Infinity };
    for (let turns = 0; turns < 4; turns++) {
        for (let x = -2; x < COLS; x++) {
            const p: Piece = { ...ctx.piece!, turn: (ctx.piece!.turn + turns) % 4, x };
            if (!fits(ctx.board, p)) continue;
            const landed = { ...p, y: p.y + dropDistance(ctx.board, p) };
            const done = lock(ctx.board, landed);
            const heights = Array.from({ length: COLS }, (_, cx) => {
                const top = Array.from({ length: ROWS }, (_, y) => y).find((y) => done.board[y * COLS + cx] > 0);
                return top === undefined ? 0 : ROWS - top;
            });
            let holes = 0;
            for (let cx = 0; cx < COLS; cx++) for (let y = ROWS - heights[cx] + 1; y < ROWS; y++) if (!done.board[y * COLS + cx]) holes++;
            const bump = heights.slice(1).reduce((s, h, i) => s + Math.abs(h - heights[i]), 0);
            const score = done.rows.length * 8 - holes * 7 - heights.reduce((a, b) => a + b, 0) * 0.5 - bump * 0.4;
            if (score > pick.score) pick = { turns, x, score };
        }
    }
    return pick;
}

for (const level of Object.keys(LEVELS)) {
    const logic = new FallingBlocksLogic();
    logic.start({ level, seed: 5 + level.length });
    let pieces = 0;
    let cleared = 0;
    logic.on$('cleared').subscribe(() => cleared++);
    while (!logic.snapshot!.context.over && pieces < 400) {
        const ctx = logic.snapshot!.context;
        const plan = best(ctx);
        for (let k = 0; k < plan.turns; k++) logic.send({ type: 'TURN' });
        for (let k = 0; k < 12 && logic.snapshot!.context.piece!.x > plan.x; k++) logic.send({ type: 'LEFT' });
        for (let k = 0; k < 12 && logic.snapshot!.context.piece!.x < plan.x; k++) logic.send({ type: 'RIGHT' });
        logic.send({ type: 'TICK' });
        logic.send({ type: 'DROP' });
        pieces++;
    }
    const ctx = logic.snapshot!.context;
    check(`${level}: a careful bot plays 400 pieces through the machine`, pieces >= 400 && ctx.lines >= 100, `${pieces} pieces, ${ctx.lines} rows, ${cleared} clears, score ${ctx.score}, speed ${ctx.speed}`);
    logic.send({ type: 'NEW_GAME', level });
    check(`${level}: a new game starts empty`, logic.snapshot!.context.board.every((c) => c === 0) && logic.snapshot!.hasTag('playing'));
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
