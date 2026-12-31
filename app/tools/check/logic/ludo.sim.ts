/** „Не се сърди, човече“ logic: the board, the rules in scripted positions, the bots, and full games (you play at random). Run with `node tools/check/logic.mjs ludo`. */
import { LudoLogic } from '../../../src/game/ludo/LudoLogic';
import { chooseMove } from '../../../src/game/ludo/bot';
import { FIELD_CELLS, fieldOf } from '../../../src/game/ludo/geometry';
import { FLY_MS, GLIDE_MS, ROLL_MS, STEP_MS, botPause, createContext, move, roll } from '../../../src/game/ludo/moves';
import { HOME, YARD, applyMove, initialPieces, legalMoves, onlySixHelps, trackField } from '../../../src/game/ludo/rules';
import type { LudoEmitted } from '../../../src/game/ludo/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const copy = (rows: number[][]) => rows.map((r) => [...r]);

// ---- the board
check('72 fields, all on different cells', FIELD_CELLS.length === 72 && new Set(FIELD_CELLS.map(([c, r]) => `${c},${r}`)).size === 72);
check('track cells are neighbours in order (a closed loop)', FIELD_CELLS.slice(0, 40).every(([c, r], i) => {
    const [c2, r2] = FIELD_CELLS[(i + 1) % 40];
    return Math.abs(c - c2) + Math.abs(r - r2) === 1;
}));
check('each home row starts next to the field before the player’s start', [0, 1, 2, 3].every((p) => {
    const [c, r] = FIELD_CELLS[trackField(p, 39)];
    const [hc, hr] = FIELD_CELLS[fieldOf(p, 0, HOME)];
    return Math.abs(c - hc) + Math.abs(r - hr) === 1;
}));

// ---- rules
{
    const start = initialPieces();
    check('only a 6 brings a piece out', legalMoves(start, 0, 5).length === 0 && legalMoves(start, 0, 6).length === 4 && legalMoves(start, 0, 6).every((m) => m.to === 0));
    check('with all in the yard only a 6 helps (3 tries)', onlySixHelps(start, 0));
}
{
    const p = copy(initialPieces());
    p[0][0] = 0;
    check('not out while your own piece stands on the start field', legalMoves(p, 0, 6).every((m) => m.piece === 0));
}
{
    const p = copy(initialPieces());
    p[0][0] = 5;
    check('fields line up across players', trackField(1, 35) === trackField(0, 5));
    p[1][0] = 33; // field 3, two behind our piece on field 5
    const m = legalMoves(p, 1, 2).find((x) => x.piece === 0);
    check('landing on another piece sends it home', !!m && m.captures?.player === 0);
    check('… it is back in the yard', applyMove(p, m!)[0][0] === YARD);
}
{
    const p = copy(initialPieces());
    p[0] = [38, 41, YARD, YARD];
    check('home: exact count, never past or onto your own piece', legalMoves(p, 0, 2).some((m) => m.piece === 0 && m.to === 40) && legalMoves(p, 0, 3).every((m) => m.piece !== 0) && legalMoves(p, 0, 4).every((m) => m.piece !== 0));
    check('beyond the last home field is not allowed', legalMoves([[42, 43, 41, 40], ...initialPieces().slice(1)], 0, 2).length === 0);
}
{
    let step = roll(createContext({ rules: { humanSeat: 0 } }), 3);
    check('no move with all in the yard: same player tries again', step.context.turn === 0 && step.context.tries === 1);
    step = roll(step.context, 2);
    step = roll(step.context, 1);
    check('after 3 tries the turn passes', step.context.turn === 1 && step.events.some((e) => e.type === 'passed'));
    step = roll(createContext({ rules: { humanSeat: 0 } }), 6);
    step = move(step.context, 0);
    check('a 6 rolls again', step.context.turn === 0 && step.context.pieces[0][0] === 0);
    step = roll(step.context, 4);
    step = move(step.context, 0);
    check('after the move the next player', step.context.turn === 1 && step.context.pieces[0][0] === 4);
}

// ---- the pace: nobody plays before the die and the pawn of the one before have stopped
{
    let step = roll(createContext(), 6);
    check('a bot looks at the die first', botPause(step.context) > ROLL_MS + GLIDE_MS + 500 && step.context.shown?.player === 0);
    step = move(step.context, 0);
    check('… and at the pawn that comes out', botPause(step.context) > FLY_MS + 300);
    step = move(roll(step.context, 5).context, 0);
    check('… and at its whole walk', step.context.turn === 1 && step.context.shown?.player === 0 && botPause(step.context) > 5 * STEP_MS + 500);
    check('simulations do not wait', botPause({ ...step.context, rules: { ...step.context.rules, botDelay: 0 } }) === 0);
}

// ---- the bot
{
    const p = copy(initialPieces());
    p[1][0] = 0; // bot 1 on field 10
    p[1][1] = 20;
    p[0][0] = 13; // our piece on field 13 = bot 1's progress 3
    const m = chooseMove(p, 1, 3, () => 0);
    check('bot takes when it can', !!m && m.piece === 0 && !!m.captures);
}
{
    const p = copy(initialPieces());
    p[2][0] = 10;
    const m = chooseMove(p, 2, 6, () => 0);
    check('bot brings a piece out with a 6', !!m && m.from === YARD);
}

// ---- whole games: you play at random, three bots
async function playGame(seed: number) {
    let rnd = seed;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const logic = new LudoLogic();
    const events: LudoEmitted[] = [];
    for (const t of ['moved', 'gameOver', 'rolled'] as const) logic.on$(t).subscribe((e) => events.push(e));
    logic.start({ rules: { botDelay: 0 } });
    for (let guard = 0; guard < 40000; guard++) {
        await sleep(0);
        const s = logic.snapshot!;
        if (s.hasTag('over')) break;
        if (s.hasTag('playerRoll')) logic.send({ type: 'ROLL' });
        else if (s.hasTag('playerMove')) {
            const moves = legalMoves(s.context.pieces, s.context.turn, s.context.dice!);
            logic.send({ type: 'MOVE', piece: moves[Math.floor(random() * moves.length)].piece });
        }
    }
    const s = logic.snapshot!;
    const over = events.find((e) => e.type === 'gameOver') as Extract<LudoEmitted, { type: 'gameOver' }> | undefined;
    const rolls = events.filter((e) => e.type === 'rolled').length;
    const home = s.context.pieces.map((row) => row.filter((x) => x >= HOME).length).join('/');
    check(`seed ${seed}: game ended`, !!over && s.hasTag('over'), `rolls=${rolls} winner=${over?.winner} home=${home}`);
    logic.destroy();
    return over?.winner;
}

(async () => {
    const winners: (number | undefined)[] = [];
    for (let seed = 1; seed <= 6; seed++) winners.push(await playGame(seed * 7919));
    check('bots usually beat a random player', winners.filter((w) => w === 0).length <= 2, winners.join(' '));
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
