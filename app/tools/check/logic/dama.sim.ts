/** Дама logic: move generation (perft, scripted capture rules), the end, the bot, and full games bot vs random. Run with `node tools/check/logic.mjs dama`. */
import { DamaLogic } from '../../../src/game/dama/DamaLogic';
import { chooseMove } from '../../../src/game/dama/bot';
import { boardFrom, initialPosition, legalMoves, makeMove, outcome, type Board, type Color, type Position } from '../../../src/game/dama/rules';
import type { DamaEmitted } from '../../../src/game/dama/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pos = (rows: string[], turn: Color = 'w'): Position => ({ board: boardFrom(rows), turn, quiet: 0 });
const sq = (name: string) => 'abcdefgh'.indexOf(name[0]) + 8 * (Number(name[1]) - 1);
const names = (list: number[]) => list.map((s) => `${'abcdefgh'[s % 8]}${Math.floor(s / 8) + 1}`).join(' ');

function perft(p: Position, d: number): number {
    if (d === 0) return 1;
    let n = 0;
    for (const m of legalMoves(p)) n += perft(makeMove(p, m), d - 1);
    return n;
}

// ---- the start
const start = initialPosition();
check('12 men each on the dark squares', start.board.filter((p) => p === 'wM').length === 12 && start.board.filter((p) => p === 'bM').length === 12 && start.board[sq('a1')] === 'wM' && start.board[sq('h8')] === 'bM');
check('perft 1..4 = 7 49 302 1469', [1, 2, 3, 4].map((d) => perft(start, d)).join(' ') === '7 49 302 1469', [1, 2, 3, 4].map((d) => perft(start, d)).join(' '));

// ---- captures
{
    // white man d4, black men c5 and e3 (behind it): both captures, backwards too; plain moves not allowed
    const p = pos(['........', '........', '........', '..b.....', '...w....', '....b...', '........', 'w.......']);
    const moves = legalMoves(p);
    check('capture is compulsory (no plain moves, the a1 man may not move)', moves.every((m) => m.captured.length > 0) && moves.every((m) => m.from === sq('d4')));
    check('a man captures forward and backward', names(moves.map((m) => m.to)).split(' ').sort().join(' ') === 'b6 f2', names(moves.map((m) => m.to)));
}
{
    // chain: c3 takes d4 then f6 → lands g7… then h8? (e5 / g7 empty): c3xe5xg7
    const p = pos(['........', '........', '.....b..', '........', '...b....', '..w.....', '........', '........']);
    const moves = legalMoves(p);
    check('a capture goes on while it can (c3:e5:g7)', moves.length === 1 && moves[0].to === sq('g7') && moves[0].captured.length === 2, names(moves.map((m) => m.to)));
}
{
    // b6 takes c7 and lands on d8 – a king now, so it goes on and takes f6 from a distance (a man could not): b6:d8:g5 / h4
    const p = pos(['........', '..b.....', '.w...b..', '........', '........', '........', '........', '........']);
    const moves = legalMoves(p);
    check('crowned in the middle of a capture, goes on as a king', moves.length > 0 && moves.every((m) => m.promotes && m.captured.length === 2 && m.path[0] === sq('d8')), moves.map((m) => names(m.path)).join(' | '));
}
{
    // flying king a1 takes d4 from far away and may land e5, f6, g7, h8 (nothing further to take)
    const p = pos(['........', '........', '........', '........', '...b....', '........', '........', 'W.......']);
    const moves = legalMoves(p);
    check('a king takes from a distance and lands anywhere behind', names(moves.map((m) => m.to)).split(' ').sort().join(' ') === 'e5 f6 g7 h8', names(moves.map((m) => m.to)));
}
{
    // king must land where it can take again: a1 x c3, then from d4 it can take b6? make: black c3, black b6 (from d4 the diagonal c5 b6 a7)
    const p = pos(['........', '........', '.b......', '........', '........', '..b.....', '........', 'W.......']);
    const moves = legalMoves(p);
    check('a king lands where the capture goes on', moves.length > 0 && moves.every((m) => m.captured.length === 2), moves.map((m) => names(m.path)).join(' | '));
}
{
    // pieces taken stay on the board until the move ends: never two captures of one piece
    const p = pos(['........', '........', '........', '..b.b...', '........', '..b.b...', '........', '........']);
    p.board[sq('d4')] = 'wK';
    const moves = legalMoves(p);
    check('no piece is taken twice', moves.length > 0 && moves.every((m) => new Set(m.captured).size === m.captured.length));
}

// ---- the end
check('no pieces → loses', outcome(pos(['........', '........', '........', '........', '........', '........', '........', 'w.......'], 'b'), [])?.reason === 'noPieces');
{
    const blocked: Board = boardFrom(['........', '........', '........', '........', '........', '..b.....', '.b......', 'w.......']);
    check('a man with no move and no capture → no moves', outcome({ board: blocked, turn: 'w', quiet: 0 }, [])?.reason === 'noMoves');
}

// ---- the bot
{
    // black can take the hanging white man on c3 with b4 (b4:d2) – the bot plays a capture (compulsory anyway) and finishes the chain
    const p = pos(['........', '........', '.b......', '..w.....', '........', '....w...', '........', '........'], 'b');
    const m = chooseMove(p, 4, () => 0);
    check('bot finishes a chain (b6:d4:f2)', !!m && m.captured.length === 2 && m.to === sq('f2'), m ? names(m.path) : 'none');
}
{
    // white to move: g3-h4 gives a man away for nothing, f2-g3 is safe; the bot avoids the free gift
    const p = pos(['........', '........', '........', '......b.', '........', '......w.', '.....w..', '........'], 'w');
    const m = chooseMove(p, 4, () => 0);
    check('bot does not give a man away', !!m && m.to !== sq('h4'), m ? names([m.from, m.to]) : 'none');
}

// ---- whole games: the player moves at random, the bot answers
async function playGame(seed: number) {
    let rnd = seed;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const logic = new DamaLogic();
    const events: DamaEmitted[] = [];
    for (const t of ['moved', 'gameOver'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { botDelay: 0, botDepth: 4 } });
    for (let guard = 0; guard < 3000; guard++) {
        await sleep(1);
        const s = logic.snapshot!;
        if (s.hasTag('over')) break;
        if (s.hasTag('playerTurn')) {
            const moves = legalMoves(s.context.position);
            const m = moves[Math.floor(random() * moves.length)];
            logic.send({ type: 'MOVE', from: m.from, to: m.to });
        }
    }
    const s = logic.snapshot!;
    const over = events.find((e) => e.type === 'gameOver') as Extract<DamaEmitted, { type: 'gameOver' }> | undefined;
    const moves = events.filter((e) => e.type === 'moved').length;
    check(`seed ${seed}: game ended`, !!over && s.hasTag('over'), `moves=${moves} result=${over?.result.reason} winner=${over?.result.winner ?? 'draw'}`);
    logic.destroy();
}

(async () => {
    const t0 = Date.now();
    chooseMove(start, 6);
    const ms = Date.now() - t0;
    check('bot depth 6 from the start is fast (< 1.5 s)', ms < 1500, `${ms} ms`);
    for (let seed = 1; seed <= 4; seed++) await playGame(seed * 7919);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
