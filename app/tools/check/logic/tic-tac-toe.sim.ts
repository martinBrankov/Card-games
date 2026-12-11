/** „Морски шах“: the rules, Мира's three levels against perfect and random players, the machine. Run with `node tools/check/logic.mjs tic-tac-toe`. */
import { TicTacToeLogic } from '../../../src/game/tic-tac-toe/TicTacToeLogic';
import { bestMoves, botMove } from '../../../src/game/tic-tac-toe/bot';
import { botPlays, createContext, move, newGame } from '../../../src/game/tic-tac-toe/moves';
import { emptyBoard, freeCells, winner, winningLine, type Mark } from '../../../src/game/tic-tac-toe/rules';
import type { TicTacToeContext, TicTacToeResult } from '../../../src/game/tic-tac-toe/types';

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
    const b: Mark[] = [1, 1, 1, 2, 2, 0, 0, 0, 0];
    check('a row of three wins', winner(b) === 1 && winningLine(b).join() === '0,1,2');
    check('a diagonal wins', winner([2, 1, 0, 1, 2, 0, 0, 0, 2]) === 2);
    check('no line, no winner', winner([1, 2, 1, 1, 2, 2, 2, 1, 1]) === 0);
    check('the empty board: every first move keeps the draw', bestMoves(emptyBoard(), 1).length === 9);
    check('a win is taken', bestMoves([2, 2, 0, 1, 1, 0, 0, 0, 0], 2).join() === '2');
    check('a threat is blocked', bestMoves([1, 1, 0, 0, 2, 0, 0, 0, 0], 2).join() === '2');
}

/** A whole game: the player (X) by `player`, the bot (O) through the moves. */
function play(level: string, first: 1 | 2, player: (ctx: TicTacToeContext) => number, random: () => number): TicTacToeResult {
    let ctx = createContext({ level, first, random });
    while (ctx.result === null) ctx = (ctx.turn === 1 ? move(ctx, player(ctx)) : botPlays(ctx)).context;
    return ctx.result;
}
{
    const random = seeded(5);
    const perfect = (ctx: TicTacToeContext) => bestMoves(ctx.board, 1)[Math.floor(random() * 1000) % bestMoves(ctx.board, 1).length];
    const randomPlayer = (ctx: TicTacToeContext) => {
        const free = freeCells(ctx.board);
        return free[Math.floor(random() * free.length)];
    };
    const tally = (level: string, player: (ctx: TicTacToeContext) => number, games = 2000) => {
        const r = { won: 0, lost: 0, draw: 0 };
        for (let i = 0; i < games; i++) r[play(level, i % 2 ? 2 : 1, player, random)]++;
        return r;
    };
    const hardPerfect = tally('hard', perfect, 400);
    check('hard against perfect play: always a draw', hardPerfect.draw === 400, JSON.stringify(hardPerfect));
    const hardRandom = tally('hard', randomPlayer);
    check('hard never loses to a random player', hardRandom.won === 0, JSON.stringify(hardRandom));
    const easy = tally('easy', perfect);
    const medium = tally('medium', perfect);
    check('easy loses often to perfect play', easy.won > 600, JSON.stringify(easy));
    check('medium loses less than easy, but does', medium.won > 100 && medium.won < easy.won, JSON.stringify(medium));
    const mediumRandom = tally('medium', randomPlayer);
    check('medium beats a random player most of the time', mediumRandom.lost > mediumRandom.won * 2, JSON.stringify(mediumRandom));
}
{
    let ctx = createContext({ first: 1, random: seeded(2) });
    ctx = move(ctx, 4).context;
    check('the bot answers on an empty place', botMove(ctx.board, 2, 'hard', seeded(1)) !== 4);
    check('a taken place is refused', move({ ...ctx, turn: 1 }, 4).events.length === 0);
    const won = { ...createContext({ first: 1 }), board: [1, 1, 0, 2, 2, 0, 0, 0, 0] as Mark[] };
    const step = move(won, 2);
    check('the third X wins and counts', step.context.result === 'won' && step.context.score.won === 1 && step.events[1]?.type === 'over');
    const next = newGame(step.context, 'medium').context;
    check('the next game: the bot begins, the score stays', next.first === 2 && next.turn === 2 && next.score.won === 1 && next.board.every((m) => m === 0));
    check('a new level starts the score again', newGame(step.context, 'hard').context.score.won === 0);
}
async function machine(): Promise<void> {
    const logic = new TicTacToeLogic();
    logic.start({ level: 'hard', botDelay: 0, random: seeded(9) });
    check('the player begins the first game', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', cell: 0 });
    await sleep(30);
    const ctx = logic.snapshot!.context;
    check('Мира answers', ctx.board.filter((m) => m === 2).length === 1 && logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', cell: 0 });
    check('a taken place is ignored', logic.snapshot!.context.board.filter((m) => m !== 0).length === 2);
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    await sleep(30);
    check('the next game: Мира begins', logic.snapshot!.context.board.filter((m) => m === 2).length === 1 && logic.snapshot?.hasTag('playerTurn') === true);
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
