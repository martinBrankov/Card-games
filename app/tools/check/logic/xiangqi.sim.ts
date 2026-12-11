/** „Китайски шах“: perft from the start, the special rules, mate, the bot's levels and speed, the machine. Run with `node tools/check/logic.mjs xiangqi`. */
import { XiangqiLogic } from '../../../src/game/xiangqi/XiangqiLogic';
import { botMove } from '../../../src/game/xiangqi/bot';
import { createContext, move } from '../../../src/game/xiangqi/moves';
import { CANNON, CHARIOT, COLS, ELEPHANT, GENERAL, HORSE, SOLDIER, legalMoves, perft, startBoard, type Board, type Side } from '../../../src/game/xiangqi/rules';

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
const sq = (rank: number, file: number) => rank * COLS + file;
const empty = (): Board => new Array(90).fill(0);
const targets = (b: Board, side: Side, from: number) => legalMoves(b, side).filter((m) => m.from === from).map((m) => m.to).sort((x, y) => x - y);

{
    const start = startBoard();
    const counts = [1, 2, 3].map((d) => perft(start, 'red', d));
    check('perft from the start: 44 · 1 920 · 79 666', counts.join() === '44,1920,79666', counts.join(' · '));
}
{
    // generals on one file with nothing between may not be: the red general cannot step into the open file
    const b = empty();
    b[sq(9, 3)] = GENERAL;
    b[sq(0, 4)] = -GENERAL;
    check('generals never face each other', !targets(b, 'red', sq(9, 3)).includes(sq(9, 4)));
    // a horse with its leg blocked
    const h = empty();
    h[sq(9, 4)] = GENERAL;
    h[sq(0, 3)] = -GENERAL;
    h[sq(5, 4)] = HORSE;
    h[sq(4, 4)] = SOLDIER;
    const horse = targets(h, 'red', sq(5, 4));
    check('a blocked leg stops the horse that way', !horse.includes(sq(3, 3)) && !horse.includes(sq(3, 5)) && horse.includes(sq(7, 3)), horse.join(','));
    // a cannon needs exactly one screen to capture
    const c = empty();
    c[sq(9, 4)] = GENERAL;
    c[sq(0, 3)] = -GENERAL;
    c[sq(7, 0)] = CANNON;
    c[sq(4, 0)] = SOLDIER;
    c[sq(2, 0)] = -CHARIOT;
    const cannon = targets(c, 'red', sq(7, 0));
    check('a cannon captures over one screen only', cannon.includes(sq(2, 0)) && !cannon.includes(sq(4, 0)) && !cannon.includes(sq(3, 0)), cannon.join(','));
    // an elephant stays on its side of the river
    const e = empty();
    e[sq(9, 4)] = GENERAL;
    e[sq(0, 3)] = -GENERAL;
    e[sq(5, 2)] = ELEPHANT;
    const eleph = targets(e, 'red', sq(5, 2));
    check('an elephant does not cross the river', eleph.every((t) => Math.floor(t / COLS) >= 5), eleph.join(','));
    // a soldier goes sideways only across the river
    const p = empty();
    p[sq(9, 4)] = GENERAL;
    p[sq(0, 3)] = -GENERAL;
    p[sq(6, 2)] = SOLDIER;
    p[sq(4, 6)] = SOLDIER;
    check('a soldier goes sideways only past the river', targets(p, 'red', sq(6, 2)).length === 1 && targets(p, 'red', sq(4, 6)).length === 3);
    // mate: two chariots on the black general
    const m = empty();
    m[sq(9, 4)] = GENERAL;
    m[sq(0, 3)] = -GENERAL;
    m[sq(1, 8)] = CHARIOT;
    m[sq(5, 0)] = CHARIOT;
    let ctx = createContext({ board: m, turn: 'red' });
    ctx = move(ctx, 'red', sq(5, 0), sq(0, 0)).context;
    check('two chariots mate: the game is won', ctx.result === 'won' && ctx.reason === 'mate', `${ctx.result} ${ctx.reason}`);
}
{
    const random = seeded(31);
    const game = (redLevel: string, blackLevel: string) => {
        let ctx = createContext({ level: blackLevel, random });
        while (!ctx.result) {
            const side = ctx.turn;
            const m = botMove(ctx.board, side, side === 'red' ? redLevel : blackLevel, random);
            if (!m) break;
            ctx = move(ctx, side, m.from, m.to).context;
        }
        return ctx;
    };
    const tally = (red: string, black: string, games: number) => {
        const r = { won: 0, lost: 0, draw: 0, plies: 0 };
        for (let i = 0; i < games; i++) {
            const ctx = game(red, black);
            r[ctx.result ?? 'draw']++;
            r.plies += ctx.plies;
        }
        return { ...r, plies: Math.round(r.plies / games) };
    };
    const me = tally('easy', 'medium', 6);
    check('medium beats easy', me.lost >= 4, JSON.stringify(me));
    const t0 = Date.now();
    const hm = tally('medium', 'hard', 3);
    const ms = Date.now() - t0;
    check('hard is not worse than medium', hm.lost >= hm.won, `${JSON.stringify(hm)} in ${(ms / 1000).toFixed(1)} s`);
    const start = Date.now();
    botMove(startBoard(), 'black', 'hard', random);
    const opening = Date.now() - start;
    check('a hard move in the opening takes under 2 s here', opening < 2000, `${opening} ms`);
}
async function machine(): Promise<void> {
    const logic = new XiangqiLogic();
    logic.start({ level: 'easy', botDelay: 0, random: seeded(4) });
    check('red (the player) moves first', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'MOVE', from: sq(7, 1), to: sq(7, 4) });
    await sleep(200);
    check('Георги answers', logic.snapshot?.context.plies === 2 && logic.snapshot.hasTag('playerTurn') === true, String(logic.snapshot?.context.plies));
    logic.send({ type: 'MOVE', from: sq(0, 0), to: sq(1, 0) });
    check('his pieces are not the player\'s', logic.snapshot?.context.plies === 2);
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
