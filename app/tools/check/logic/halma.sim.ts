/** „Китайска дама“: the star, steps and jump chains, the win, whole games bot against bot, the machine. Run with `node tools/check/logic.mjs halma`. */
import { HalmaLogic } from '../../../src/game/halma/HalmaLogic';
import { botMove } from '../../../src/game/halma/bot';
import { createContext, move, newGame } from '../../../src/game/halma/moves';
import { HOLES, HOME, LINKS, MOVE_LIMIT, TARGET, destinations, hasWon, holeAt, startBoard, type Board, type Side } from '../../../src/game/halma/rules';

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
    check('121 holes, 10 in each point', HOLES.length === 121 && HOME.player.length === 10 && HOME.bot.length === 10);
    const centre = holeAt(8, 0);
    check('a middle hole has 6 neighbours, the tip 2', LINKS[centre].length === 6 && LINKS[0].length === 2);
    const start = startBoard();
    const front = holeAt(13, -1);
    const steps = destinations(start, front);
    check('a front marble can step out of its point', [...steps.keys()].some((i) => HOLES[i].row === 12));
    const back = holeAt(14, -2);
    const jumps = destinations(start, back);
    check('a second-row marble jumps over the front row', [...jumps.values()].some((p) => p.length >= 2) && [...jumps.keys()].every((i) => start[i] === 0), String(jumps.size));
    // a chain: marbles on every other hole up the middle column
    const b: Board = new Array(121).fill(0);
    const from = holeAt(12, 0);
    b[from] = 1;
    for (const row of [11, 9, 7]) b[holeAt(row, row % 2 === 0 ? 0 : 1)] = 2;
    const chain = destinations(b, from);
    const far = [...chain.entries()].sort((x, y) => y[1].length - x[1].length)[0];
    check('jumps chain on', far !== undefined && far[1].length >= 3, far ? far[1].map((i) => `${HOLES[i].row}/${HOLES[i].x2}`).join(' → ') : 'none');
    const full: Board = new Array(121).fill(0);
    for (const i of TARGET.player) full[i] = 1;
    check('a full target wins', hasWon(full, 'player') && !hasWon(full, 'bot'));
    const spoiled: Board = [...full];
    spoiled[TARGET.player[0]] = 2;
    check('a marble left at home does not block the win', hasWon(spoiled, 'player'));
}

/** A whole game, both sides bots (the player's side by `playerLevel`). */
function game(playerLevel: string, botLevel: string, first: Side, random: () => number) {
    let ctx = createContext({ level: botLevel, first, random });
    while (!ctx.result) {
        const side = ctx.turn;
        const m = botMove(ctx.board, side, side === 'player' ? playerLevel : botLevel, random);
        if (!m) break;
        ctx = move(ctx, side, m.from, m.to).context;
    }
    return ctx;
}
{
    const random = seeded(23);
    const tally = (a: string, b: string, games: number) => {
        const r = { won: 0, lost: 0, draw: 0, moves: 0 };
        for (let i = 0; i < games; i++) {
            const ctx = game(a, b, i % 2 ? 'bot' : 'player', random);
            r[ctx.result ?? 'draw']++;
            r.moves += ctx.moves;
        }
        return { ...r, moves: Math.round(r.moves / games) };
    };
    const mm = tally('medium', 'medium', 10);
    check('medium against medium: games end with a winner', mm.draw <= 1, JSON.stringify(mm));
    const he = tally('easy', 'hard', 10);
    check('hard beats easy', he.lost >= 9, JSON.stringify(he));
    const hm = tally('medium', 'hard', 10);
    check('hard beats medium at least as often', hm.lost >= hm.won, JSON.stringify(hm));
    check('the move limit is far', MOVE_LIMIT >= 300);
}
{
    let ctx = createContext({ first: 'player', random: seeded(3) });
    const from = holeAt(13, -1);
    const to = [...destinations(ctx.board, from).keys()][0];
    const step = move(ctx, 'player', from, to);
    check('a move goes and passes the turn', step.context.board[to] === 1 && step.context.board[from] === 0 && step.context.turn === 'bot');
    check('the bot\'s marbles are not the player\'s', move(ctx, 'player', HOME.bot[0], 60).events[0].type === 'denied');
    ctx = step.context;
    check('the next game: the bot begins', newGame(ctx, 'medium').context.turn === 'bot');
}
async function machine(): Promise<void> {
    const logic = new HalmaLogic();
    logic.start({ level: 'hard', botDelay: 0, random: seeded(8) });
    const board = logic.snapshot!.context.board;
    const from = holeAt(13, -1);
    const to = [...destinations(board, from).keys()][0];
    logic.send({ type: 'MOVE', from, to });
    await sleep(60);
    const after = logic.snapshot!.context;
    check('Георги answers with a move', after.moves === 2 && logic.snapshot?.hasTag('playerTurn') === true, String(after.moves));
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
