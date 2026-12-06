/** „Манкала“ logic: sowing, the extra turn, captures, the end, 48 seeds always, the bot's levels, the machine. Run with `node tools/check/logic.mjs mancala`. */
import { MancalaLogic } from '../../../src/game/mancala/MancalaLogic';
import { botMove } from '../../../src/game/mancala/bot';
import { STORE, canSow, pitsOf, sow, startBoard } from '../../../src/game/mancala/rules';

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
const total = (b: number[]) => b.reduce((a, x) => a + x, 0);

{
    const s = sow(startBoard(), 1, 2);
    check('pit 3 (4 seeds) ends in the store: another turn', s.extra && s.board[STORE[1]] === 1 && s.board[2] === 0);
    check('one frame per seed + the start', s.frames.length === 5);
    const skip = sow([0, 0, 0, 0, 0, 13, 0, 4, 4, 4, 4, 4, 4, 0], 1, 5);
    check('the other store is skipped', skip.board[STORE[2]] === 0 && total(skip.board) === 37);
    const cap = sow([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0], 1, 0);
    check('last seed in an empty own pit takes the pit across', cap.captured === 6 && cap.board[STORE[1]] === 6 && cap.board[11] === 0);
    const end = sow([0, 0, 0, 0, 0, 1, 10, 2, 0, 0, 0, 0, 0, 5], 1, 5);
    check('an empty side ends the game and each side sweeps its seeds', end.over && end.board[STORE[1]] === 11 && end.board[STORE[2]] === 7);
}
/** One game; levels per side (null = random); returns the stores. */
function game(a: string | null, b: string | null, random: () => number) {
    let board = startBoard();
    let player: 1 | 2 = 1;
    let ok = true;
    for (let n = 0; n < 400; n++) {
        const moves = pitsOf(player).filter((p) => canSow(board, player, p));
        if (!moves.length) break;
        const level = player === 1 ? a : b;
        const pit = level ? botMove(board, player, level, random) : moves[Math.floor(random() * moves.length)];
        const s = sow(board, player, pit);
        board = s.board;
        ok &&= total(board) === 48;
        if (s.over) break;
        if (!s.extra) player = player === 1 ? 2 : 1;
    }
    return { you: board[STORE[1]], bot: board[STORE[2]], ok };
}
{
    let ok = true;
    for (let g = 0; g < 50; g++) ok &&= game(null, null, seeded(g + 1)).ok;
    check('50 random games keep 48 seeds', ok);
    let wins = 0;
    for (let g = 0; g < 12; g++) if (game(null, 'medium', seeded(100 + g)).bot > 24) wins++;
    check('medium beats a random player', wins >= 11, `${wins}/12`);
    let hard = 0;
    for (let g = 0; g < 8; g++) {
        const r = g % 2 ? game('easy', 'hard', seeded(200 + g)) : game('hard', 'easy', seeded(200 + g));
        if (g % 2 ? r.bot > r.you : r.you > r.bot) hard++;
    }
    check('hard beats easy', hard >= 6, `${hard}/8`);
    const t0 = Date.now();
    botMove(startBoard(), 2, 'hard');
    check('hard thinks quickly', Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
}

async function main(): Promise<void> {
    const logic = new MancalaLogic();
    const seen: string[] = [];
    for (const type of ['sowed', 'over'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ level: 'easy', botDelay: 1, random: seeded(4) });
    logic.send({ type: 'SOW', pit: 2 });
    check('a sowing waits to be shown', logic.snapshot?.hasTag('sowing') === true);
    logic.send({ type: 'DONE' });
    check('the last seed in the store: the player again', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'SOW', pit: 9 });
    check('Георги\'s pit cannot be chosen', logic.snapshot?.hasTag('playerTurn') === true && seen.length === 1);
    for (let n = 0; n < 300 && !logic.snapshot?.hasTag('over'); n++) {
        const s = logic.snapshot!;
        if (s.hasTag('sowing')) logic.send({ type: 'DONE' });
        else if (s.hasTag('playerTurn')) logic.send({ type: 'SOW', pit: pitsOf(1).find((p) => canSow(s.context.board, 1, p))! });
        await sleep(3);
    }
    if (logic.snapshot?.hasTag('sowing')) logic.send({ type: 'DONE' });
    check('a whole game reaches the end', logic.snapshot?.hasTag('over') === true && seen.includes('over'));
    logic.stop();

    if (failures) {
        console.error(`✗ mancala.sim.ts: ${failures} failed`);
        process.exit(1);
    }
    console.log('✓ mancala.sim.ts: all passed');
}

void main();
