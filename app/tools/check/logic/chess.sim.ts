/** Chess logic: move generation (perft against known counts), end rules, and full games bot vs random. Run with `node tools/check/logic.mjs chess`. */
import { ChessLogic } from '../../../src/game/chess/ChessLogic';
import { chooseMove } from '../../../src/game/chess/bot';
import { initialPosition, insufficientMaterial, legalMoves, makeMove, outcome, findMove, type Position } from '../../../src/game/chess/rules';
import { applyMove, createContext, timeLeft } from '../../../src/game/chess/moves';
import { stepBetween } from '../../../src/game/chess/boardMoves';
import type { ChessEmitted } from '../../../src/game/chess/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fen(f: string): Position {
    const [b, t, c, ep] = f.split(' ');
    const board: Position['board'] = Array(64).fill(null);
    let r = 7;
    let file = 0;
    for (const ch of b) {
        if (ch === '/') {
            r--;
            file = 0;
        } else if (/\d/.test(ch)) file += Number(ch);
        else board[r * 8 + file++] = `${ch === ch.toUpperCase() ? 'w' : 'b'}${ch.toUpperCase()}` as Position['board'][number];
    }
    return { board, turn: t as 'w' | 'b', castling: { wK: c.includes('K'), wQ: c.includes('Q'), bK: c.includes('k'), bQ: c.includes('q') }, enPassant: ep === '-' ? null : 'abcdefgh'.indexOf(ep[0]) + 8 * (Number(ep[1]) - 1), halfmove: 0, fullmove: 1 };
}
function perft(p: Position, d: number): number {
    if (d === 0) return 1;
    let n = 0;
    for (const m of legalMoves(p)) n += perft(makeMove(p, m), d - 1);
    return n;
}

// ---- move generation against the standard perft numbers
check('perft start 3 = 8902', perft(initialPosition(), 3) === 8902);
check('perft kiwipete 2 = 2039 (castling, en passant, promotion)', perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), 2) === 2039);
check('perft position 3, 4 = 43238', perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), 4) === 43238);
// ---- the end
check('checkmate (fool’s mate)', outcome(fen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq -'))?.reason === 'checkmate');
check('stalemate', outcome(fen('7k/5Q2/6K1/8/8/8/8/8 b - -'))?.reason === 'stalemate');
check('kings + knight: no mate possible', insufficientMaterial(fen('8/8/4k3/8/8/2N5/4K3/8 w - -').board));
check('bot takes a free queen', (() => { const p = fen('4k3/8/8/3q4/4P3/8/8/4K3 w - -'); const m = chooseMove(p, 2); return !!m && m.to === 35; })());
// ---- the clock: one minute for each move, full again after every move (Martin, 21.12.2026)
(() => {
    const start = createContext({}, 0);
    const ok = start.clocks.w === 60_000 && start.clocks.b === 60_000 && timeLeft(start, 45_000) === 15_000 && timeLeft(start, 61_000) === 0;
    const after = applyMove(start, findMove(start.position, 12, 28)!, 'player', 45_000).context;
    const again = after.clocks.w === 60_000 && after.clocks.b === 60_000 && timeLeft(after, 45_000) === 60_000 && timeLeft(after, 104_000) === 1_000;
    check('clock: 1 minute per move, both clocks full after a move', ok && again);
})();
check('bot mates in one', (() => { const p = fen('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - -'); const m = chooseMove(p, 2); return !!m && m.to === 56; })());

// ---- whole games: the player moves at random, the bot answers
async function playGame(seed: number) {
    let rnd = seed;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const logic = new ChessLogic();
    const events: ChessEmitted[] = [];
    for (const t of ['moved', 'gameOver'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { botDelay: 0, botDepth: 2 } });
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
    const over = events.find((e) => e.type === 'gameOver') as Extract<ChessEmitted, { type: 'gameOver' }> | undefined;
    const moves = events.filter((e) => e.type === 'moved').length;
    check(`seed ${seed}: game ended`, !!over && s.hasTag('over'), `moves=${moves} result=${over?.result.reason} winner=${over?.result.winner ?? 'draw'}`);
    logic.destroy();
}

// Online the server sends whole positions: every legal move must be shown as that move, not as a new board.
{
    const positions = [initialPosition(), fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), fen('4k3/8/8/3pP3/8/8/8/4K3 w - d6'), fen('1r2k3/P7/8/8/8/8/8/4K3 w - -')];
    const kinds = { castle: 0, enPassant: 0, promotion: 0 };
    let wrong = 0;
    for (const pos of positions) {
        for (const m of legalMoves(pos)) {
            const after = makeMove(pos, m).board;
            const step = stepBetween(pos.board, after, m);
            if (!step || step === 'same' || step.piece !== after[m.to]) wrong++;
            else {
                if (step.rook) kinds.castle++;
                if (step.removed !== undefined) kinds.enPassant++;
                if (step.piece !== m.piece) kinds.promotion++;
            }
        }
    }
    check('online: every move is animated', !wrong && kinds.castle === 2 && kinds.enPassant === 1 && kinds.promotion > 0, JSON.stringify(kinds));
    const start = positions[0];
    const [first] = legalMoves(start);
    const one = makeMove(start, first);
    const two = makeMove(one, legalMoves(one)[0]);
    check('online: the same position is left alone, two moves further is set', stepBetween(start.board, [...start.board], first) === 'same' && stepBetween(start.board, two.board, legalMoves(one)[0]) === null);
}

(async () => {
    for (let seed = 1; seed <= 4; seed++) await playGame(seed * 7919);
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
