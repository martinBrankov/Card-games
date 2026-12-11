/** „Бикове и крави“: the score, the secrets, a simple solver within the tries of every level, the moves, the machine. Run with `node tools/check/logic.mjs bulls-cows`. */
import { BullsCowsLogic } from '../../../src/game/bulls-cows/BullsCowsLogic';
import { back, createContext, guess, key, newGame } from '../../../src/game/bulls-cows/moves';
import { LEVELS, allCodes, randomSecret, score, validCode } from '../../../src/game/bulls-cows/rules';
import type { BullsCowsContext } from '../../../src/game/bulls-cows/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

{
    const s = (a: string, b: string) => JSON.stringify(score(a, b));
    check('all bulls', s('1234', '1234') === '{"bulls":4,"cows":0}');
    check('all cows', s('1234', '4321') === '{"bulls":0,"cows":4}');
    check('mixed', s('1234', '1356') === '{"bulls":1,"cows":1}', s('1234', '1356'));
    check('nothing', s('0123', '4567') === '{"bulls":0,"cows":0}');
    const random = seeded(3);
    const secrets = Array.from({ length: 500 }, () => randomSecret(4, random));
    check('secrets: 4 different digits', secrets.every((c) => validCode(c, 4)));
    check('secrets: a leading 0 happens', secrets.some((c) => c[0] === '0'));
    check('5040 codes of 4 digits', allCodes(4).length === 5040 && allCodes(5).length === 30240);
}

/** Plays a game through the moves: always guesses the first code that fits every answer so far. */
function solve(level: string, random: () => number): BullsCowsContext {
    let ctx = createContext({ level, random });
    let candidates = allCodes(ctx.digits);
    while (!ctx.result) {
        const pick = candidates[Math.floor(random() * candidates.length)];
        for (const d of pick) ctx = key(ctx, d).context;
        ctx = guess(ctx).context;
        const last = ctx.guesses[ctx.guesses.length - 1];
        candidates = candidates.filter((c) => {
            const r = score(c, last.guess);
            return r.bulls === last.bulls && r.cows === last.cows;
        });
    }
    return ctx;
}
for (const [level, { tries }] of Object.entries(LEVELS)) {
    const random = seeded(level.length * 31);
    const games = level === 'hard' ? 120 : 300;
    let won = 0;
    let total = 0;
    let worst = 0;
    for (let i = 0; i < games; i++) {
        const ctx = solve(level, random);
        if (ctx.result === 'won') won++;
        total += ctx.guesses.length;
        worst = Math.max(worst, ctx.guesses.length);
    }
    check(`${level}: a careful player wins within ${tries} tries`, won / games >= 0.97, `${won}/${games}, avg ${(total / games).toFixed(1)}, worst ${worst}`);
}
{
    let ctx = createContext({ level: 'medium', secret: '1234' });
    for (const d of '1155') ctx = key(ctx, d).context;
    check('a digit is not typed twice', ctx.entry === '15');
    ctx = guess(ctx).context;
    check('a short guess is refused', ctx.guesses.length === 0);
    ctx = back(ctx).context;
    for (const d of '7890') ctx = key(ctx, d).context;
    check('… and the guess stops at 4 digits', ctx.entry === '1789');
    const step = guess(ctx);
    check('a guess is scored', step.events[0].type === 'guessed' && step.context.guesses[0].bulls === 1 && step.context.entry === '');
    ctx = step.context;
    for (const d of '1789') ctx = key(ctx, d).context;
    check('the same guess twice is refused', guess(ctx).events[0].type === 'denied');
    ctx = { ...ctx, entry: '' };
    for (const d of '1234') ctx = key(ctx, d).context;
    const won = guess(ctx);
    check('the secret wins in 2 tries', won.context.result === 'won' && won.events[1]?.type === 'over');
    let lost = createContext({ level: 'easy', secret: '012' });
    const wrong = ['345', '346', '347', '348', '349', '356', '357', '358', '359', '367'];
    for (const g of wrong) {
        for (const d of g) lost = key(lost, d).context;
        lost = guess(lost).context;
    }
    check('10 wrong tries lose on easy', lost.result === 'lost' && lost.guesses.length === LEVELS.easy.tries);
    const next = newGame(lost, 'hard').context;
    check('a new game of hard: 5 digits, 12 tries', next.digits === 5 && next.tries === 12 && !next.guesses.length && !next.result);
}
{
    const logic = new BullsCowsLogic();
    logic.start({ level: 'easy', secret: '123' });
    for (const d of '120') logic.send({ type: 'KEY', digit: d });
    logic.send({ type: 'GUESS' });
    check('the machine scores a guess', logic.snapshot?.context.guesses[0]?.bulls === 2 && logic.snapshot.hasTag('playing'));
    for (const d of '123') logic.send({ type: 'KEY', digit: d });
    logic.send({ type: 'GUESS' });
    check('… and ends on the secret', logic.snapshot?.hasTag('over') === true && logic.snapshot.context.result === 'won');
    logic.send({ type: 'KEY', digit: '5' });
    check('no typing after the end', logic.snapshot?.context.entry === '');
    logic.send({ type: 'NEW_GAME', level: 'medium' });
    check('a new game plays again', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.digits === 4);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
