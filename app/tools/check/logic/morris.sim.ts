/** „Дама“ (nine men's morris) logic: the board, placing / moving / flying, mills and taking, the end, the bot, full games. Run with `node tools/check/logic.mjs morris`. */
import { MorrisLogic } from '../../../src/game/morris/MorrisLogic';
import { chooseMove } from '../../../src/game/morris/bot';
import { createContext, playerRemoves, playerSteps } from '../../../src/game/morris/moves';
import { ADJACENT, COUNT, MILLS, POINTS, initialPosition, legalMoves, makeMove, outcome, removable, stage, type Board, type Color, type Position } from '../../../src/game/morris/rules';
import type { MorrisEmitted } from '../../../src/game/morris/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const p = (name: string) => POINTS.indexOf(name as (typeof POINTS)[number]);
function board(white: string[], black: string[]): Board {
    const b: Board = Array(COUNT).fill(null);
    for (const x of white) b[p(x)] = 'w';
    for (const x of black) b[p(x)] = 'b';
    return b;
}
const pos = (white: string[], black: string[], turn: Color = 'w', hand = { w: 0, b: 0 }): Position => ({ board: board(white, black), turn, hand, quiet: 0 });

// ---- the board
check('24 points, 16 lines', COUNT === 24 && MILLS.length === 16);
check('corners have 2 neighbours, middles 3 or 4', ADJACENT[p('a1')].length === 2 && ADJACENT[p('d2')].length === 4 && ADJACENT[p('d1')].length === 3 && ADJACENT[p('b4')].length === 4);
check('neighbours go both ways', ADJACENT.every((list, a) => list.every((b) => ADJACENT[b].includes(a))));

// ---- placing, moving, flying
{
    const start = initialPosition();
    check('placing first: 24 places', stage(start) === 'place' && legalMoves(start).length === 24);
    const moving = pos(['a1', 'd2', 'g4', 'b6'], ['d1', 'c3', 'e5', 'f6'], 'w');
    check('moving: along the lines to empty neighbours', stage(moving) === 'move' && legalMoves(moving).every((m) => m.from !== null && ADJACENT[m.from].includes(m.to)), `${legalMoves(moving).length}`);
    const flying = pos(['a1', 'd2', 'g4'], ['d1', 'c3', 'e5', 'f6'], 'w');
    check('three pieces fly to any empty point', stage(flying) === 'fly' && legalMoves(flying).length === 3 * 17);
}

// ---- mills and taking
{
    const before = pos(['a1', 'd1'], ['b2', 'd2', 'f2', 'c3'], 'w', { w: 7, b: 5 });
    const moves = legalMoves(before).filter((m) => m.to === p('g1'));
    check('closing a mill takes a piece – not one in a mill', moves.length === 1 && moves[0].remove === p('c3'), moves.map((m) => POINTS[m.remove ?? 0]).join(' '));
    const allInMills = pos(['a1', 'd1'], ['b2', 'd2', 'f2'], 'w', { w: 7, b: 6 });
    check('… unless all are in mills', legalMoves(allInMills).filter((m) => m.to === p('g1')).length === 3);
    check('removable = outside mills', removable(board([], ['b2', 'd2', 'f2', 'a7']), 'b').join() === String(p('a7')));
}

// ---- the logic's two steps: your mill waits for the piece you take
{
    let ctx = createContext();
    ctx = { ...ctx, position: pos(['a1', 'd1'], ['b2', 'c3'], 'w', { w: 7, b: 7 }) };
    const step = playerSteps(ctx, null, p('g1'));
    check('a mill waits for the taking', step.context.pending !== null && step.context.position.turn === 'w');
    const done = playerRemoves(step.context, p('c3'));
    check('… then the piece goes and the turn passes', done.context.position.board[p('c3')] === null && done.context.position.turn === 'b' && done.context.position.hand.w === 6);
}

// ---- the end
check('two pieces → loses', outcome(pos(['a1', 'g7'], ['d1', 'c3', 'e5'], 'w'), [])?.reason === 'fewPieces');
check('blocked → loses', outcome(pos(['a1', 'd1', 'g1', 'a7'], ['a4', 'd2', 'g4', 'd7', 'b6'], 'w'), [])?.reason === 'blocked');
check('still 3 with pieces in hand → goes on', outcome(pos(['a1'], ['d1'], 'w', { w: 2, b: 2 }), []) === null);

// ---- the bot
{
    const p1 = pos(['b2', 'c3', 'a7'], ['d1', 'g1', 'e5'], 'b', { w: 6, b: 6 });
    // two plies deep it closes the mill now (deeper it may first make a double threat: d2 → a1 or d3)
    const m = chooseMove(p1, 2, () => 0);
    check('bot closes a mill when it can (a1)', !!m && m.to === p('a1') && m.remove !== null, m ? POINTS[m.to] : 'none');
    const p2 = pos(['a1', 'd1'], ['b6', 'c5'], 'b', { w: 7, b: 7 });
    const m2 = chooseMove(p2, 3, () => 0);
    check('bot blocks your mill (g1)', !!m2 && m2.to === p('g1'), m2 ? POINTS[m2.to] : 'none');
    const t0 = Date.now();
    chooseMove(initialPosition(), 4);
    check('bot depth 4 at the start is fast (< 1.5 s)', Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
}

// ---- whole games: you play at random, the bot answers
async function playGame(seed: number) {
    let rnd = seed;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const logic = new MorrisLogic();
    const events: MorrisEmitted[] = [];
    for (const t of ['moved', 'removed', 'gameOver'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { botDelay: 0, botDepth: 3 } });
    for (let guard = 0; guard < 4000; guard++) {
        await sleep(1);
        const s = logic.snapshot!;
        if (s.hasTag('over')) break;
        if (s.hasTag('playerTurn')) {
            const moves = legalMoves(s.context.position);
            const m = moves[Math.floor(random() * moves.length)];
            logic.send({ type: 'MOVE', from: m.from, to: m.to });
        } else if (s.hasTag('playerRemove')) {
            const b = makeMove(s.context.position, { ...s.context.pending!, remove: null }).board;
            const options = removable(b, 'b');
            logic.send({ type: 'REMOVE', at: options[Math.floor(random() * options.length)] });
        }
    }
    const s = logic.snapshot!;
    const over = events.find((e) => e.type === 'gameOver') as Extract<MorrisEmitted, { type: 'gameOver' }> | undefined;
    const moves = events.filter((e) => e.type === 'moved').length;
    check(`seed ${seed}: game ended`, !!over && s.hasTag('over'), `moves=${moves} result=${over?.result.reason} winner=${over?.result.winner ?? 'draw'}`);
    logic.destroy();
    return over?.result.winner;
}

(async () => {
    const winners = [];
    for (let seed = 1; seed <= 4; seed++) winners.push(await playGame(seed * 7919));
    check('the bot beats a random player', winners.every((w) => w === 'b'), winners.join(' '));
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
