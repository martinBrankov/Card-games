/** „Го“ logic: captures, suicide, ko, area score, passes, the bot (speed and strength), the machine. Run with `node tools/check/logic.mjs go`. */
import { GoLogic } from '../../../src/game/go/GoLogic';
import { botMove } from '../../../src/game/go/bot';
import { createContext, move, pass } from '../../../src/game/go/moves';
import { KOMI, SIZE, emptyBoard, isEye, play, score, sensibleMoves, type Board } from '../../../src/game/go/rules';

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
const board = (stones: [number, number, 1 | 2][]): Board => {
    const b = emptyBoard();
    for (const [r, c, s] of stones) b[at(r, c)] = s;
    return b;
};

{
    // white stone in the corner, black takes it
    const b = board([[0, 0, 2], [0, 1, 1]]);
    const r = play(b, at(1, 0), 1)!;
    check('a stone without a free point is taken', r.captured.join() === String(at(0, 0)) && r.board[at(0, 0)] === 0);
    check('suicide is not allowed', play(board([[0, 1, 1], [1, 0, 1]]), at(0, 0), 2) === null);
    check('…unless it takes stones', play(board([[0, 1, 1], [1, 0, 1], [0, 2, 2], [1, 1, 2], [2, 0, 2]]), at(0, 0), 2) !== null);
    // ko setup: classic shape
    const ko = board([[0, 1, 1], [1, 0, 1], [2, 1, 1], [0, 2, 2], [1, 3, 2], [2, 2, 2], [1, 1, 2]]);
    const take = play(ko, at(1, 2), 1)!;
    check('ko: black takes', take.captured.join() === String(at(1, 1)));
    check('ko: white may not take back at once', play(take.board, at(1, 1), 2, ko) === null);
    check('…but may elsewhere', play(take.board, at(5, 5), 2, ko) !== null);
}
{
    const s = score(board([[4, 0, 1], [4, 1, 1], [4, 2, 1], [4, 3, 1], [4, 4, 1], [4, 5, 1], [4, 6, 1], [4, 7, 1], [4, 8, 1]]));
    check('a wall across the board: all territory is black', s.black === 81 && s.white === 0);
    const split = score(board([...Array.from({ length: 9 }, (_, c) => [3, c, 1] as [number, number, 1]), ...Array.from({ length: 9 }, (_, c) => [5, c, 2] as [number, number, 2])]));
    check('two walls: each owns its side, the middle row nobody', split.black === 36 && split.white === 36);
    check('an eye is recognised', isEye(board([[0, 1, 1], [1, 0, 1]]), at(0, 0), 1));
}
{
    let ctx = createContext({ level: 'easy' });
    ctx = pass(ctx).context;
    check('one pass: the other plays', ctx.turn === 2 && ctx.result === null);
    const end = pass(ctx);
    check('two passes end the game (komi to white)', end.context.result === 'lost' && end.events.some((e) => e.type === 'over' && e.white === KOMI));
}
{
    // speed of the bot on an opening and a middle position
    const random = seeded(5);
    let b = emptyBoard();
    for (let i = 0; i < 20; i++) {
        const options = sensibleMoves(b, (i % 2 ? 2 : 1) as 1 | 2, null);
        b = play(b, options[Math.floor(random() * options.length)], (i % 2 ? 2 : 1) as 1 | 2)!.board;
    }
    for (const level of ['easy', 'medium', 'hard']) {
        const t0 = Date.now();
        const m = botMove(b, 2, level, null, false, random);
        check(`${level} answers in time`, m !== null && Date.now() - t0 < 3000, `${Date.now() - t0} ms`);
    }
}
{
    // strength: medium against a random player, a few games
    let wins = 0;
    const games = 4;
    for (let g = 0; g < games; g++) {
        const random = seeded(300 + g);
        let ctx = createContext({ level: 'medium', random });
        for (let n = 0; n < 160 && ctx.result === null; n++) {
            if (ctx.turn === 1) {
                const options = sensibleMoves(ctx.board, 1, ctx.ko);
                ctx = (options.length && random() > 0.03 ? move(ctx, options[Math.floor(random() * options.length)]) : pass(ctx)).context;
            } else {
                const m = botMove(ctx.board, 2, 'medium', ctx.ko, ctx.passed === 1, random);
                ctx = (m === null ? pass(ctx) : move(ctx, m)).context;
            }
        }
        if (ctx.result === 'lost') wins++;
    }
    check('medium beats a random player', wins >= 3, `${wins}/${games}`);
}

async function main(): Promise<void> {
    const logic = new GoLogic();
    const seen: string[] = [];
    for (const type of ['played', 'illegal', 'passed', 'over'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ level: 'easy', botDelay: 1, random: seeded(8) });
    logic.send({ type: 'PLAY', point: at(4, 4) });
    await sleep(30);
    check('player then Георги', seen.filter((s) => s === 'played').length === 2 && logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', point: at(4, 4) });
    check('an occupied point is illegal', seen.includes('illegal') && logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'NEW_GAME', level: 'medium' });
    logic.send({ type: 'PASS' });
    await sleep(2000);
    logic.send({ type: 'PASS' });
    await sleep(50);
    check('passes end the game', logic.snapshot?.hasTag('over') === true || seen.filter((s) => s === 'passed').length >= 2, seen.join(','));
    logic.stop();

    if (failures) {
        console.error(`✗ go.sim.ts: ${failures} failed`);
        process.exit(1);
    }
    console.log('✓ go.sim.ts: all passed');
}

void main();
