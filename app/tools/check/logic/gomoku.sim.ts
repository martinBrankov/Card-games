/** „Пет в редица“ logic: five in a line, the bot wins / blocks, whole games, the machine. Run with `node tools/check/logic.mjs gomoku`. */
import { GomokuLogic } from '../../../src/game/gomoku/GomokuLogic';
import { botMove } from '../../../src/game/gomoku/bot';
import { createContext, move } from '../../../src/game/gomoku/moves';
import { SIZE, emptyBoard, winningLine, type Stone } from '../../../src/game/gomoku/rules';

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
const at = (r: number, c: number) => r * SIZE + c;

{
    const b = emptyBoard();
    for (let c = 2; c < 7; c++) b[at(6, c)] = 1;
    check('five across wins', winningLine(b, at(6, 4)).length === 5);
    const d = emptyBoard();
    for (let k = 0; k < 4; k++) d[at(k, k)] = 2;
    check('four diagonal is not yet a win', winningLine(d, at(2, 2)).length === 0);
    d[at(4, 4)] = 2;
    check('…five is', winningLine(d, at(0, 0)).length === 5);
}
for (const level of ['easy', 'medium', 'hard']) {
    // the bot completes its own four
    const b = emptyBoard();
    for (let c = 3; c < 7; c++) b[at(5, c)] = 2;
    b[at(9, 9)] = 1;
    const m = botMove(b, 2, level, seeded(1));
    check(`${level}: takes its own five`, m === at(5, 2) || m === at(5, 7));
}
for (const level of ['medium', 'hard']) {
    // the bot blocks the player's open four
    const b = emptyBoard();
    for (let c = 3; c < 7; c++) b[at(8, c)] = 1;
    b[at(2, 2)] = 2;
    const m = botMove(b, 2, level, seeded(2));
    check(`${level}: blocks an open four`, m === at(8, 2) || m === at(8, 7));
}
{
    let wins = 0;
    for (let g = 0; g < 12; g++) {
        const random = seeded(50 + g);
        let ctx = createContext({ level: 'medium', random });
        for (let n = 0; n < 169 && ctx.result === null; n++) {
            if (ctx.turn === 1) {
                const free = ctx.board.flatMap((s: Stone, i: number) => (s ? [] : [i]));
                ctx = move(ctx, free[Math.floor(random() * free.length)]).context;
            } else ctx = move(ctx, botMove(ctx.board, 2, 'medium', random)).context;
        }
        if (ctx.result === 'lost') wins++;
    }
    check('medium beats a random player', wins >= 11, `${wins}/12`);
}
async function main(): Promise<void> {
    const logic = new GomokuLogic();
    const seen: string[] = [];
    for (const type of ['played', 'over'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ level: 'hard', botDelay: 1, random: seeded(4) });
    logic.send({ type: 'PLAY', cell: at(6, 6) });
    await sleep(20);
    check('player then Георги', seen.filter((s) => s === 'played').length === 2 && logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', cell: at(6, 6) });
    check('an occupied place is ignored', logic.snapshot?.context.moves === 2);
    logic.send({ type: 'NEW_GAME', level: 'easy' });
    check('NEW_GAME clears the board', logic.snapshot!.context.board.every((s) => !s));
    logic.stop();

    if (failures) {
        console.error(`✗ gomoku.sim.ts: ${failures} failed`);
        process.exit(1);
    }
    console.log('✓ gomoku.sim.ts: all passed');
}

void main();
