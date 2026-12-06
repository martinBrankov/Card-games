/** „Реверси“ logic: flips, legal moves, passes, the end, the bot's levels, the machine. Run with `node tools/check/logic.mjs reversi`. */
import { ReversiLogic } from '../../../src/game/reversi/ReversiLogic';
import { botMove } from '../../../src/game/reversi/bot';
import { createContext, move } from '../../../src/game/reversi/moves';
import { count, flips, legalMoves, play, startBoard, type Disc } from '../../../src/game/reversi/rules';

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

const start = startBoard();
check('black has 4 opening moves', legalMoves(start, 1).sort((a, b) => a - b).join() === '19,26,37,44');
check('d3 turns one disc', flips(start, 19, 1).join() === '27');
check('a move must turn something', flips(start, 0, 1).length === 0);
{
    // no wrap-around: a white line at the end of row 0 does not reach row 1
    const b = new Array<Disc>(64).fill(0);
    b[7] = 2;
    b[8] = 1;
    check('lines do not wrap around the edge', flips(b, 6, 1).length === 0);
}

/** One game; returns the counts. */
function game(levelBlack: string | null, levelWhite: string | null, random: () => number) {
    let board = startBoard();
    let player: 1 | 2 = 1;
    for (let n = 0; n < 200; n++) {
        const moves = legalMoves(board, player);
        if (!moves.length) {
            if (!legalMoves(board, player === 1 ? 2 : 1).length) break;
            player = player === 1 ? 2 : 1;
            continue;
        }
        const level = player === 1 ? levelBlack : levelWhite;
        const cell = level ? botMove(board, player, level, random)! : moves[Math.floor(random() * moves.length)];
        board = play(board, cell, player);
        player = player === 1 ? 2 : 1;
    }
    return count(board);
}
{
    const random = seeded(3);
    let sane = true;
    for (let g = 0; g < 20; g++) {
        const c = game(null, null, random);
        sane &&= c.black + c.white <= 64 && c.black + c.white >= 5;
    }
    check('20 random games end with sane counts', sane);
    let mediumWins = 0;
    for (let g = 0; g < 16; g++) {
        const c = game(null, 'medium', seeded(100 + g));
        if (c.white > c.black) mediumWins++;
    }
    check('medium beats a random player', mediumWins >= 13, `${mediumWins}/16`);
    let hardWins = 0;
    for (let g = 0; g < 8; g++) {
        const c = g % 2 ? game('easy', 'hard', seeded(200 + g)) : game('hard', 'easy', seeded(200 + g));
        if ((g % 2 ? c.white > c.black : c.black > c.white)) hardWins++;
    }
    check('hard beats easy', hardWins >= 6, `${hardWins}/8`);
    const t0 = Date.now();
    botMove(play(start, 19, 1), 2, 'hard', random);
    check('hard thinks quickly', Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
}
{
    // a pass: white has no move after black's move → black again
    const b = new Array<Disc>(64).fill(0);
    b[0] = 1;
    b[1] = 2;
    b[9] = 2; // black at 2 takes 1 (row); white then has no disc that can move… 
    const ctx = createContext({ board: b });
    const step = move(ctx, 2);
    check('a move that leaves the other without a move ends or passes', step.events.some((e) => e.type === 'passed' || e.type === 'over'), step.events.map((e) => e.type).join(','));
}

async function main(): Promise<void> {
    const logic = new ReversiLogic();
    const seen: string[] = [];
    for (const type of ['started', 'played', 'over'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ level: 'easy', botDelay: 1, random: seeded(9) });
    check('starts on the player', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', cell: 0 });
    check('an illegal place is ignored', logic.snapshot?.hasTag('playerTurn') === true && !seen.includes('played'));
    logic.send({ type: 'PLAY', cell: 19 });
    check('a legal move → Георги thinks', logic.snapshot?.hasTag('botTurn') === true);
    await sleep(30);
    check('…and plays', seen.filter((s) => s === 'played').length === 2 && logic.snapshot?.hasTag('playerTurn') === true);
    for (let i = 0; i < 80 && !logic.snapshot?.hasTag('over'); i++) {
        const ctx = logic.snapshot!.context;
        if (logic.snapshot!.hasTag('playerTurn')) logic.send({ type: 'PLAY', cell: legalMoves(ctx.board, 1)[0] });
        await sleep(8);
    }
    check('a whole game reaches the end', logic.snapshot?.hasTag('over') === true && seen.includes('over'));
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    check('NEW_GAME: a fresh board', logic.snapshot!.context.board.filter(Boolean).length === 4 && logic.snapshot!.context.level === 'hard');
    logic.stop();

    if (failures) {
        console.error(`✗ reversi.sim.ts: ${failures} failed`);
        process.exit(1);
    }
    console.log('✓ reversi.sim.ts: all passed');
}

void main();
