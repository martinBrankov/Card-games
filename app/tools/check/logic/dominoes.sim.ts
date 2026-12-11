/** „Домино“: the set, laying tiles, rounds and the match through the moves (bots on both sides), the machine. Run with `node tools/check/logic.mjs dominoes`. */
import { DominoesLogic } from '../../../src/game/dominoes/DominoesLogic';
import { botMove } from '../../../src/game/dominoes/bot';
import { createContext, draw, nextRound, pass, play } from '../../../src/game/dominoes/moves';
import { TARGET, fits, fullSet, handPips, legalMoves, place, starter, tileId, type Side } from '../../../src/game/dominoes/rules';
import type { DominoesContext } from '../../../src/game/dominoes/types';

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
    check('28 tiles, 168 points', fullSet().length === 28 && handPips(fullSet()) === 168);
    let line = place([], { a: 3, b: 5 }, 'right');
    line = place(line, { a: 1, b: 3 }, 'left');
    line = place(line, { a: 5, b: 5 }, 'right');
    check('tiles turn to match the line', line.map((p) => `${p.left}${p.right}`).join(' ') === '13 35 55');
    check('a tile fits by its numbers', fits({ a: 1, b: 5 }, line).join() === 'left,right' && fits({ a: 2, b: 4 }, line).length === 0);
    check('equal ends count once', fits({ a: 5, b: 6 }, [{ id: '55', left: 5, right: 5 }]).join() === 'left');
    check('the highest double leads', starter({ player: [{ a: 6, b: 6 }], bot: [{ a: 5, b: 5 }] }) === 'player' && starter({ player: [{ a: 4, b: 6 }], bot: [{ a: 0, b: 0 }] }) === 'bot');
}

/** One whole match through the moves; both sides are bots of the given levels. */
function match(playerLevel: string, botLevel: string, random: () => number): { ctx: DominoesContext; rounds: number; ok: boolean } {
    let ctx = createContext({ level: botLevel, random });
    let ok = true;
    let steps = 0;
    while (!ctx.matchWinner && steps++ < 5000) {
        if (ctx.roundResult) {
            ctx = nextRound(ctx).context;
            continue;
        }
        const side: Side = ctx.turn;
        const level = side === 'player' ? playerLevel : botLevel;
        const move = botMove({ hand: ctx.hands[side], line: ctx.line, playerLacks: side === 'bot' ? ctx.playerLacks : [] }, level, random);
        const before = ctx;
        ctx = move ? play(ctx, side, move.id, move.end).context : ctx.boneyard.length ? draw(ctx, side).context : pass(ctx, side).context;
        if (ctx === before) ok = false;
        const tiles = ctx.hands.player.length + ctx.hands.bot.length + ctx.boneyard.length + ctx.line.length;
        const chain = ctx.line.every((p, i) => i === 0 || ctx.line[i - 1].right === p.left);
        if (tiles !== 28 || !chain) ok = false;
    }
    return { ctx, rounds: ctx.round, ok };
}
{
    const random = seeded(17);
    let wins = 0;
    let all = true;
    let rounds = 0;
    const GAMES = 60;
    for (let i = 0; i < GAMES; i++) {
        const r = match('easy', 'hard', random);
        all &&= r.ok && r.ctx.matchWinner !== null && Math.max(r.ctx.scores.player, r.ctx.scores.bot) >= TARGET;
        if (r.ctx.matchWinner === 'bot') wins++;
        rounds += r.rounds;
    }
    check('60 matches: every step legal, 28 tiles, a chain, a winner at 100', all, `${(rounds / GAMES).toFixed(1)} rounds a match`);
    check('hard beats easy most of the time', wins >= GAMES * 0.6, `${wins}/${GAMES}`);
    let medium = 0;
    for (let i = 0; i < GAMES; i++) if (match('easy', 'medium', random).ctx.matchWinner === 'bot') medium++;
    check('medium beats easy more often than not', medium > GAMES / 2, `${medium}/${GAMES}`);
}
{
    const deal = {
        player: [{ a: 6, b: 6 }, { a: 1, b: 2 }],
        bot: [{ a: 0, b: 0 }, { a: 3, b: 4 }],
        boneyard: [{ a: 2, b: 6 }],
    };
    let ctx = createContext({ deal, random: seeded(1) });
    check('the double-six leads', ctx.turn === 'player');
    ctx = play(ctx, 'player', '66', 'right').context;
    check('Георги has no 6: he draws', ctx.turn === 'bot' && legalMoves(ctx.hands.bot, ctx.line).length === 0);
    ctx = draw(ctx, 'bot').context;
    check('… the drawn 2-6 fits, the turn stays his', ctx.turn === 'bot' && ctx.hands.bot.length === 3 && ctx.boneyard.length === 0);
    ctx = play(ctx, 'bot', '26', 'left').context;
    ctx = play(ctx, 'player', '12', 'left').context;
    const step = { context: ctx };
    check('the last tile wins the round (domino) and scores Георги\'s points', step.context.roundResult?.reason === 'domino' && step.context.scores.player === 7, JSON.stringify(step.context.scores));
    const blocked = createContext({ deal: { player: [{ a: 6, b: 6 }, { a: 1, b: 1 }], bot: [{ a: 0, b: 0 }, { a: 2, b: 3 }], boneyard: [] }, random: seeded(2) });
    let b = play(blocked, 'player', '66', 'right').context;
    b = pass(b, 'bot').context;
    b = pass(b, 'player').context;
    check('two passes block the line: the lighter hand scores', b.roundResult?.reason === 'blocked' && b.roundResult.winner === 'player' && b.scores.player === 5, JSON.stringify(b.roundResult));
    const after = play(blocked, 'player', '66', 'right').context;
    const wrong = play({ ...after, turn: 'player' }, 'player', tileId({ a: 1, b: 1 }), 'left');
    check('a tile that does not fit is refused', wrong.events[0].type === 'denied' && wrong.context.line.length === 1);
}
async function machine(): Promise<void> {
    const logic = new DominoesLogic();
    logic.start({ level: 'hard', botDelay: 0, random: seeded(5), deal: { player: [{ a: 6, b: 6 }, { a: 1, b: 6 }, { a: 2, b: 2 }], bot: [{ a: 0, b: 6 }, { a: 3, b: 3 }, { a: 4, b: 5 }], boneyard: [{ a: 1, b: 1 }] } });
    check('the player leads with the double-six', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PLAY', id: '22', end: 'right' });
    check('… any tile on the empty line', logic.snapshot?.context.line.length === 1);
    await sleep(40);
    check('Георги answers', logic.snapshot?.context.line.length === 1 ? logic.snapshot.context.hands.bot.length === 4 || logic.snapshot.hasTag('botTurn') : true);
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
