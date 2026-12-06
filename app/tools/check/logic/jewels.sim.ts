/** „Скъпоценности“ logic: lines, swaps, cascades, refills, reshuffles, levels, whole games. Run with `node tools/check/logic.mjs jewels`. */
import { JewelsLogic } from '../../../src/game/jewels/JewelsLogic';
import { createContext, swap } from '../../../src/game/jewels/moves';
import { SHAPE, findMove, freshBoard, levelGoal, linePoints, lines, makesLine, reshuffle, resolve, type Board } from '../../../src/game/jewels/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** A board from kinds (64 digits); ids 1… in reading order. */
const boardOf = (kinds: string): Board => [...kinds].map((k, i) => ({ id: i + 1, kind: Number(k) }));
const full = (b: Board) => b.length === 64 && b.every(Boolean) && new Set(b.map((g) => g!.id)).size === 64;

check('points: 3 → 30, 4 → 60, 5 → 100, round 2 doubles', linePoints(3, 1) === 30 && linePoints(4, 1) === 60 && linePoints(5, 1) === 100 && linePoints(3, 2) === 60);
{
    const fresh = Array.from({ length: 50 }, (_, i) => freshBoard(seeded(i + 1)));
    check('50 new boards: full, no lines, a move each', fresh.every((f) => full(f.board) && !lines(f.board).length && findMove(f.board) !== null));
}
{
    // row 0: 0 0 1 0 … → swapping (0,2) with (1,2) where (1,2) is 0 makes 0 0 0 in row 0
    const rows = ['00120345', '34052134', '12345012', '45123450', '23451234', '51234512', '34512345', '12345123'];
    const b = boardOf(rows.join(''));
    check('a line across is found', lines(boardOf('00012345' + rows.slice(1).join(''))).some((l) => l.join() === '0,1,2'));
    check('a swap that makes a line', makesLine(b, 2, 10));
    check('a swap that does not', !makesLine(b, 3, 4) && !makesLine(b, 0, 9) && !makesLine(b, 0, 2));
    const ctx = createContext({ board: b });
    const bad = swap(ctx, 3, 4);
    check('a swap without a line goes back and uses no move', bad.events[0]?.type === 'rejected' && bad.context.movesLeft === ctx.movesLeft && bad.context.board === ctx.board);
    const good = swap(ctx, 2, 10, seeded(3));
    const e = good.events[0];
    check('a good swap: points, a move used, the board full again', e?.type === 'swapped' && e.gained >= 30 && good.context.movesLeft === ctx.movesLeft - 1 && full(good.context.board) && !lines(good.context.board).length);
    check('the stages burst 3+ gems and fill the gaps', e?.type === 'swapped' && e.stages[0].clear!.length >= 3 && e.stages.every((s) => s.spawn!.length === s.clear!.length));
}
{
    // cascades: resolve many random boards, the result is always full and calm
    let cascades = 0;
    let ok = true;
    for (let i = 0; i < 300; i++) {
        const random = seeded(1000 + i);
        const { board, nextId } = freshBoard(random);
        const move = findMove(board)!;
        const swapped = [...board];
        [swapped[move[0]], swapped[move[1]]] = [swapped[move[1]], swapped[move[0]]];
        const r = resolve(swapped, random, nextId);
        if (r.chains > 1) cascades++;
        ok &&= full(r.board) && !lines(r.board).length && r.gained >= 30 && r.stages.length === r.chains;
        // ids that fall / spawn are ids on the final board
        const finalIds = new Set(r.board.map((g) => g!.id));
        ok &&= r.stages[r.stages.length - 1].spawn!.every((s) => finalIds.has(s.id));
    }
    check('300 resolutions: full, calm, scored, one stage per round', ok, `${cascades} with cascades`);
}
{
    const stuck = boardOf('0123401234'.repeat(7).slice(0, 64));
    const mixed = reshuffle(stuck, seeded(9), 100);
    check('a reshuffle: no lines, a move', !lines(mixed.board).length && findMove(mixed.board) !== null);
}
{
    // whole games: a player who always takes the first move
    const results: number[] = [];
    let level1 = 0;
    for (let g = 0; g < 120; g++) {
        const random = seeded(7000 + g);
        let ctx = createContext({ level: 1 }, random);
        for (let m = 0; m < 40 && ctx.movesLeft > 0 && ctx.score < ctx.target; m++) {
            const move = findMove(ctx.board);
            if (!move) break;
            ctx = swap(ctx, move[0], move[1], random).context;
        }
        results.push(ctx.score);
        if (ctx.score >= ctx.target) level1++;
    }
    const avg = results.reduce((a, b) => a + b, 0) / results.length;
    check('120 games of level 1 with a simple player: most reach the target', level1 > 60, `${level1}/120 won, average ${avg.toFixed(0)} points (target ${levelGoal(1).target})`);
}
{
    const logic = new JewelsLogic();
    const seen: string[] = [];
    for (const type of ['started', 'swapped', 'rejected', 'won', 'lost'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ level: 1, random: seeded(5) });
    const tag = () => (['playing', 'won', 'lost'] as const).find((t) => logic.snapshot?.hasTag(t));
    check('starts at level 1 with 20 moves', tag() === 'playing' && logic.snapshot!.context.movesLeft === 20 && seen[0] === 'started');
    for (let i = 0; i < 60 && tag() === 'playing'; i++) {
        const move = findMove(logic.snapshot!.context.board)!;
        logic.send({ type: 'SWAP', a: move[0], b: move[1] });
    }
    check('a level ends won or lost', tag() === 'won' || tag() === 'lost', tag());
    if (tag() === 'won') {
        logic.send({ type: 'NEXT' });
        check('NEXT: level 2, a higher target', logic.snapshot!.context.level === 2 && logic.snapshot!.context.target === levelGoal(2).target && tag() === 'playing');
    }
    logic.send({ type: 'RETRY' });
    check('RETRY: the same level from 0', logic.snapshot!.context.score === 0 && tag() === 'playing');
    logic.send({ type: 'NEW_GAME' });
    check('NEW_GAME: level 1', logic.snapshot!.context.level === 1);
    logic.stop();
}
check('shape is 8 × 8 with 6 kinds', SHAPE.rows === 8 && SHAPE.cols === 8 && SHAPE.kinds === 6);

if (failures) {
    console.error(`✗ jewels.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ jewels.sim.ts: all passed');
