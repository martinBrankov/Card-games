/** „Дума от 5 букви“: marks (repeated letters too), the word lists, a careful player within the tries, the moves, the machine. Run with `node tools/check/logic.mjs five-letters`. */
import { FiveLettersLogic } from '../../../src/game/five-letters/FiveLettersLogic';
import { back, createContext, guess, key } from '../../../src/game/five-letters/moves';
import { TRIES, keyStates, score } from '../../../src/game/five-letters/rules';
import { ALLOWED, SECRETS } from '../../../src/game/five-letters/words';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const m = (secret: string, g: string) => score(secret, g).map((x) => (x === 'hit' ? 'H' : x === 'near' ? 'n' : '.')).join('');

check('all in place', m('КОТКА', 'КОТКА') === 'HHHHH');
check('a letter elsewhere; the only А of the secret is already in place', m('КОТКА', 'АКУЛА') === '.n..H', m('КОТКА', 'АКУЛА'));
check('a repeated letter counts only as often as the secret has it', m('ЛИМОН', 'ЛЕГЛО') === 'H...n', m('ЛИМОН', 'ЛЕГЛО'));
check('… and a place wins over elsewhere', m('КАСКА', 'ККККК') === 'H..H.', m('КАСКА', 'ККККК'));
check('keys keep the best mark', keyStates([{ word: 'АКУЛА', marks: score('КОТКА', 'АКУЛА') }]).А === 'hit');
check('over 200 secrets, all five letters and all accepted', SECRETS.length > 200 && SECRETS.every((w) => w.length === 5 && ALLOWED.has(w)), String(SECRETS.length));
{
    // a careful player: always guesses a secret that fits every mark so far
    const random = seeded(7);
    let won = 0;
    let total = 0;
    const GAMES = 300;
    for (let g = 0; g < GAMES; g++) {
        let ctx = createContext({ level: 'medium', random });
        let pool = [...SECRETS];
        while (!ctx.result) {
            const pick = pool[Math.floor(random() * pool.length)];
            for (const l of pick) ctx = key(ctx, l).context;
            ctx = guess(ctx).context;
            const last = ctx.guesses[ctx.guesses.length - 1];
            pool = pool.filter((w) => score(w, last.word).join() === last.marks.join());
        }
        if (ctx.result === 'won') won++;
        total += ctx.guesses.length;
    }
    check('a careful player finds the word within 6 tries almost always', won / GAMES >= 0.95, `${won}/${GAMES}, avg ${(total / GAMES).toFixed(2)}`);
}
{
    let ctx = createContext({ level: 'hard', secret: 'КОТКА' });
    check('hard has 5 tries, easy 7', ctx.tries === 5 && TRIES.easy === 7);
    for (const l of 'КОТ') ctx = key(ctx, l).context;
    check('a short word is refused', guess(ctx).events[0].type === 'denied');
    for (const l of 'ЯЯ') ctx = key(ctx, l).context;
    const unknown = guess(ctx);
    check('a word not in the list waits for the player\'s say-so', unknown.events[0].type === 'denied' && (unknown.events[0] as { reason: string }).reason === 'unknown');
    check('… and goes with it', guess(ctx, true).context.guesses.length === 1);
    ctx = back(back(ctx).context).context;
    check('back takes letters off', ctx.entry === 'КОТ');
}
{
    const logic = new FiveLettersLogic();
    logic.start({ level: 'medium', secret: 'ЛИМОН' });
    for (const l of 'ЛИМОН') logic.send({ type: 'KEY', letter: l });
    logic.send({ type: 'GUESS' });
    check('the machine wins on the word', logic.snapshot?.hasTag('over') === true && logic.snapshot.context.result === 'won');
    logic.send({ type: 'NEW_GAME', level: 'easy' });
    check('a new game draws another word', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.secret !== 'ЛИМОН' && logic.snapshot.context.tries === 7);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
