/** „Четири в редица“: the rules, Георги's levels against each other and a random player, his speed, the machine. Run with `node tools/check/logic.mjs connect-four`. */
import { ConnectFourLogic } from '../../../src/game/connect-four/ConnectFourLogic';
import { LEVELS, bestColumns, botColumn, winningColumn } from '../../../src/game/connect-four/bot';
import { createContext, drop, newGame } from '../../../src/game/connect-four/moves';
import { COLUMNS, emptyBoard, isFull, landing, openColumns, other, winningLine, type Disc } from '../../../src/game/connect-four/rules';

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

{
    const b = emptyBoard();
    check('a disc falls to the bottom', landing(b, 3) === 5 * COLUMNS + 3);
    const full = emptyBoard();
    for (let r = 0; r < 6; r++) full[r * COLUMNS] = 1;
    check('a full column takes no disc', landing(full, 0) === -1 && !openColumns(full).includes(0));
    const row = emptyBoard();
    [35, 36, 37, 38].forEach((p) => (row[p] = 1));
    check('four in a row win', winningLine(row, 36).join() === '35,36,37,38');
    const diag = emptyBoard();
    [38, 30, 22, 14].forEach((p) => (diag[p] = 2));
    check('four on a diagonal win', winningLine(diag, 22).length === 4);
    const three = emptyBoard();
    [35, 36, 37].forEach((p) => (three[p] = 1));
    check('three are not enough', winningLine(three, 36).length === 0);
    check('the winning column is seen', winningColumn(three, 1) === 3);
    check('… and blocked at the depth of medium and hard', bestColumns(three, 2, LEVELS.medium.depth).join() === '3' && bestColumns(three, 2, LEVELS.hard.depth).join() === '3' && botColumn(three, 2, 'hard', seeded(1)) === 3);
}

/** A whole game between two players (columns chosen by `a` for disc 1, `b` for disc 2); 1 / 2 the winner, 0 a draw. */
function game(a: (board: Disc[]) => number, b: (board: Disc[]) => number, first: 1 | 2): number {
    let ctx = createContext({ first });
    while (ctx.result === null) {
        const column = ctx.turn === 1 ? a(ctx.board) : b(ctx.board);
        ctx = drop(ctx, column).context;
    }
    return ctx.result === 'won' ? 1 : ctx.result === 'lost' ? 2 : 0;
}
{
    const random = seeded(7);
    const bot = (level: string, me: 1 | 2) => (board: Disc[]) => botColumn(board, me, level, random);
    const randomPlayer = (board: Disc[]) => {
        const open = openColumns(board);
        return open[Math.floor(random() * open.length)];
    };
    const series = (a: (b: Disc[]) => number, b: (b: Disc[]) => number, games: number) => {
        const r = [0, 0, 0];
        for (let i = 0; i < games; i++) r[game(a, b, i % 2 ? 2 : 1)]++;
        return { draws: r[0], first: r[1], second: r[2] };
    };
    const vsRandom = series(randomPlayer, bot('medium', 2), 60);
    check('medium beats a random player', vsRandom.second >= 57, JSON.stringify(vsRandom));
    const hardEasy = series(bot('easy', 1), bot('hard', 2), 16);
    check('hard beats easy nearly always', hardEasy.second >= 14, JSON.stringify(hardEasy));
    const hardMedium = series(bot('medium', 1), bot('hard', 2), 24);
    check('hard beats medium more often than it loses', hardMedium.second > hardMedium.first, JSON.stringify(hardMedium));
    const mediumEasy = series(bot('easy', 1), bot('medium', 2), 24);
    check('medium beats easy most of the time', mediumEasy.second > mediumEasy.first * 2, JSON.stringify(mediumEasy));
    const t0 = Date.now();
    let moves = 0;
    const b = emptyBoard();
    for (let i = 0; i < 6; i++) {
        botColumn(b, 2, 'hard', random);
        moves++;
        b[landing(b, [3, 2, 4, 3, 1, 5][i])] = (i % 2 ? 2 : 1) as Disc;
    }
    const ms = (Date.now() - t0) / moves;
    check('a hard move takes well under a second', ms < 700, `${ms.toFixed(0)} ms`);
    check('levels exist', Object.keys(LEVELS).join() === 'easy,medium,hard');
    check('a full board is a draw', isFull(new Array(42).fill(1)) && other(1) === 2);
}
{
    const won = createContext({ first: 1, board: (() => { const b = emptyBoard(); [35, 36, 37].forEach((p) => (b[p] = 1)); [28, 29, 30].forEach((p) => (b[p] = 2)); return b; })() });
    const step = drop(won, 3);
    check('the fourth disc wins and counts', step.context.result === 'won' && step.context.score.won === 1 && step.context.line.length === 4);
    const next = newGame(step.context, 'medium').context;
    check('the next game: Георги begins, the score stays', next.first === 2 && next.turn === 2 && next.score.won === 1 && next.board.every((d) => d === 0));
    check('a new level starts the score again', newGame(step.context, 'hard').context.score.won === 0);
}
async function machine(): Promise<void> {
    const logic = new ConnectFourLogic();
    logic.start({ level: 'easy', botDelay: 0, random: seeded(4) });
    check('the player begins the first game', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', column: 3 });
    await sleep(30);
    const board = logic.snapshot!.context.board;
    check('Георги answers', board.filter((d) => d === 2).length === 1 && board[38] === 1 && logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', column: 9 });
    check('a column off the board is ignored', logic.snapshot!.context.board.filter((d) => d !== 0).length === 2);
    logic.send({ type: 'NEW_GAME', level: 'easy' });
    await sleep(30);
    check('the next game: Георги begins', logic.snapshot!.context.board.filter((d) => d === 2).length === 1 && logic.snapshot?.hasTag('playerTurn') === true);
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
