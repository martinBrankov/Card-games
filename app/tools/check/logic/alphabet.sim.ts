/** „Азбука“: the words and their letters, the rounds (different words, the right letter among others), right and wrong taps, stars. Run with `node tools/check/logic.mjs alphabet`. */
import { AlphabetLogic } from '../../../src/game/alphabet/AlphabetLogic';
import { advance, choose, createContext } from '../../../src/game/alphabet/moves';
import { ALPHABET, LEVELS, WORDS, makeRound, starsFor } from '../../../src/game/alphabet/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('every word begins with its letter', WORDS.every((w) => w.word.startsWith(w.letter)));
const yu = WORDS.find(w => w.letter === 'Ю');
check('Ю uses the clothes iron picture and word', yu?.key === 'Iron' && yu.word === 'ЮТИЯ');
const missing = [...ALPHABET].filter((l) => !WORDS.some((w) => w.letter === l));
check('every letter that begins words has a card (only Ъ and Ь do not)', missing.join('') === 'ЪЬ', missing.join(' '));
check('the cards follow the alphabet, one per letter', WORDS.map((w) => w.letter).join('') === ALPHABET.replace(/[ЪЬ]/g, ''));
check('the picture roles are all different', new Set(WORDS.map((w) => w.key)).size === WORDS.length);

for (const level of Object.keys(LEVELS)) {
    let fine = true;
    for (let seed = 1; seed < 200; seed++) {
        const { questions } = makeRound(level, seed);
        const words = new Set(questions.map((q) => q.word));
        fine &&= questions.length === LEVELS[level].round && words.size === questions.length;
        fine &&= questions.every((q) => q.choices.length === LEVELS[level].choices && new Set(q.choices).size === q.choices.length && q.choices[q.answer] === WORDS[q.word].letter);
    }
    const spread = new Set(Array.from({ length: 60 }, (_, s) => makeRound(level, s + 1).questions[0].answer));
    check(`${level}: rounds of different words, the right letter among others, in any place`, fine && spread.size === LEVELS[level].choices);
}
{
    let c = createContext({ level: 'medium', seed: 5 });
    const q = c.questions[0];
    const wrong = (q.answer + 1) % q.choices.length;
    const w = choose(c, wrong);
    check('a wrong tile is counted once and cannot be tapped again', w.context.mistakes === 1 && choose(w.context, wrong).events.length === 0);
    const r = choose(w.context, q.answer);
    check('the right tile solves the question; no more taps until the next', r.context.solved && r.events[0].type === 'right' && choose(r.context, wrong).events.length === 0);
    c = advance(r.context).context;
    check('the next question comes clean', c.at === 1 && !c.solved && c.tried.length === 0);
    check('stars: three for one wrong tap, two for three, one for more', starsFor(1) === 3 && starsFor(3) === 2 && starsFor(4) === 1);
}
for (const level of Object.keys(LEVELS)) {
    const logic = new AlphabetLogic();
    logic.start({ level, seed: 11 });
    for (let k = 0; k < LEVELS[level].round; k++) {
        const c = logic.snapshot!.context;
        const q = c.questions[c.at];
        if (k === 0) logic.send({ type: 'CHOOSE', index: (q.answer + 1) % q.choices.length });
        logic.send({ type: 'CHOOSE', index: q.answer });
        logic.send({ type: 'ADVANCE' });
    }
    const s = logic.snapshot!;
    check(`${level}: a round ends with „Браво!“`, s.hasTag('done') && s.context.wins === 1 && s.context.mistakes === 1);
    logic.send({ type: 'NEXT' });
    check(`${level}: the next round starts by itself`, logic.snapshot!.hasTag('playing') && logic.snapshot!.context.at === 0 && logic.snapshot!.context.wins === 1);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
