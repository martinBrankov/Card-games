/** „Шоги“: perft from the start, drops and their limits, promotion, mate, the bot's levels and speed, the machine. Run with `node tools/check/logic.mjs shogi`. */
import { ShogiLogic } from '../../../src/game/shogi/ShogiLogic';
import { botMove } from '../../../src/game/shogi/bot';
import { createContext, move } from '../../../src/game/shogi/moves';
import { GOLD, KING, KNIGHT, PAWN, PROMOTED, SIZE, legalMoves, perft, startPosition, type ShogiPosition } from '../../../src/game/shogi/rules';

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
const sq = (rank: number, file: number) => rank * SIZE + file;
const blank = (): ShogiPosition => ({ board: new Array(81).fill(0), hands: { sente: new Array(9).fill(0), gote: new Array(9).fill(0) } });

{
    const counts = [1, 2, 3].map((d) => perft(startPosition(), 'sente', d));
    check('perft from the start: 30 · 900 · 25 470', counts.join() === '30,900,25470', counts.join(' · '));
}
{
    const p = blank();
    p.board[sq(8, 4)] = KING;
    p.board[sq(0, 0)] = -KING;
    p.board[sq(6, 3)] = PAWN;
    p.hands.sente[PAWN] = 1;
    const drops = legalMoves(p, 'sente').filter((m) => m.from === null);
    check('no second pawn on a file (nifu)', drops.length > 0 && drops.every((m) => m.to % SIZE !== 3));
    check('no pawn dropped on the last rank', drops.every((m) => Math.floor(m.to / SIZE) !== 0));
    // a pawn may not give mate by a drop: the gote king in a corner, boxed in
    const q = blank();
    q.board[sq(8, 4)] = KING;
    q.board[sq(0, 0)] = -KING;
    q.board[sq(0, 1)] = -KNIGHT;
    q.board[sq(2, 0)] = GOLD;
    q.board[sq(2, 1)] = GOLD;
    q.hands.sente[PAWN] = 1;
    const mateDrop = legalMoves(q, 'sente').some((m) => m.from === null && m.to === sq(1, 0));
    check('a dropped pawn may not mate (uchifuzume)', !mateDrop);
    // a knight must promote on the last two ranks
    const n = blank();
    n.board[sq(8, 4)] = KING;
    n.board[sq(0, 8)] = -KING;
    n.board[sq(3, 2)] = KNIGHT;
    const kn = legalMoves(n, 'sente').filter((m) => m.from === sq(3, 2));
    check('a knight on rank 2 must promote', kn.length === 2 && kn.every((m) => m.promote), JSON.stringify(kn.map((m) => [m.to, m.promote])));
    // a mate with a gold supported by a pawn
    const m = blank();
    m.board[sq(8, 4)] = KING;
    m.board[sq(0, 4)] = -KING;
    m.board[sq(2, 4)] = PAWN + PROMOTED;
    m.hands.sente[GOLD] = 1;
    let ctx = createContext({ pos: m, turn: 'sente' });
    ctx = move(ctx, 'sente', { from: null, to: sq(1, 4), drop: GOLD, promote: false }).context;
    check('a gold dropped on the head mates', ctx.result === 'won', String(ctx.result));
}
{
    const random = seeded(19);
    const game = (senteLevel: string, goteLevel: string, limit = 240) => {
        let ctx = createContext({ level: goteLevel, random });
        while (!ctx.result && ctx.plies < limit) {
            const side = ctx.turn;
            const mv = botMove(ctx.pos, side, side === 'sente' ? senteLevel : goteLevel, random);
            if (!mv) break;
            ctx = move(ctx, side, mv).context;
        }
        return ctx;
    };
    const tally = (a: string, b: string, games: number, limit = 240) => {
        const r = { won: 0, lost: 0, draw: 0, plies: 0 };
        for (let i = 0; i < games; i++) {
            const ctx = game(a, b, limit);
            r[ctx.result ?? 'draw']++;
            r.plies += ctx.plies;
        }
        return { ...r, plies: Math.round(r.plies / games) };
    };
    const me = tally('easy', 'medium', 4);
    check('medium beats easy', me.lost >= 3, JSON.stringify(me));
    const t0 = Date.now();
    const hm = tally('easy', 'hard', 2, 160);
    check('hard beats easy', hm.lost === 2, `${JSON.stringify(hm)} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const start = Date.now();
    botMove(startPosition(), 'gote', 'hard', random);
    const opening = Date.now() - start;
    check('a hard move in the opening takes under 3 s here', opening < 3000, `${opening} ms`);
}
async function machine(): Promise<void> {
    const logic = new ShogiLogic();
    logic.start({ level: 'easy', botDelay: 0, random: seeded(4) });
    check('sente (the player) moves first', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'MOVE', move: { from: sq(6, 2), to: sq(5, 2), promote: false } });
    await sleep(300);
    check('Георги answers', logic.snapshot?.context.plies === 2 && logic.snapshot.hasTag('playerTurn') === true, String(logic.snapshot?.context.plies));
    logic.send({ type: 'MOVE', move: { from: sq(2, 2), to: sq(3, 2), promote: false } });
    check('his pieces are not the player\'s', logic.snapshot?.context.plies === 2);
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
