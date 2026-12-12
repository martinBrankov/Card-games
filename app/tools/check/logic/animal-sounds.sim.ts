/** „Звуци на животни“: the animals and their voices, the rounds (no animal twice in a row, the right card among others in any place), taps, stars. Run with `node tools/check/logic.mjs animal-sounds`. */
import { AnimalSoundsLogic } from '../../../src/game/animal-sounds/AnimalSoundsLogic';
import { advance, choose, createContext } from '../../../src/game/animal-sounds/moves';
import { ANIMALS, LEVELS, makeRound, starsFor } from '../../../src/game/animal-sounds/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('every animal has its own voice, picture and word', new Set(ANIMALS.map((a) => a.voice)).size === ANIMALS.length && new Set(ANIMALS.map((a) => a.role)).size === ANIMALS.length && ANIMALS.every((a) => a.says.endsWith('!')));
for (const level of Object.keys(LEVELS)) {
    const lv = LEVELS[level];
    let fine = true;
    const places = new Set<number>();
    const heard = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
        const { questions } = makeRound(level, seed);
        fine &&= questions.length === lv.round;
        questions.forEach((q, k) => {
            places.add(q.answer);
            heard.add(q.animal);
            fine &&= q.cards.length === lv.cards && new Set(q.cards).size === q.cards.length && q.cards[q.answer] === q.animal;
            if (k) fine &&= q.animal !== questions[k - 1].animal;
        });
    }
    check(`${level}: ${lv.cards} cards, the right one in any place, no animal twice in a row, every animal comes`, fine && places.size === lv.cards && heard.size === ANIMALS.length);
}
{
    let c = createContext({ level: 'hard', seed: 5 });
    const q = c.questions[0];
    const wrong = (q.answer + 1) % q.cards.length;
    const w = choose(c, wrong);
    check('a wrong card is counted once and cannot be tapped again', w.context.mistakes === 1 && choose(w.context, wrong).events.length === 0);
    const r = choose(w.context, q.answer);
    check('the right card solves the question', r.context.solved && r.events[0].type === 'right');
    c = advance(r.context).context;
    check('the next question comes clean', c.at === 1 && !c.solved && c.tried.length === 0);
    check('stars: three for one wrong tap, two for three, one for more', starsFor(1) === 3 && starsFor(3) === 2 && starsFor(4) === 1);
}
for (const level of Object.keys(LEVELS)) {
    const logic = new AnimalSoundsLogic();
    logic.start({ level, seed: 17 });
    for (let k = 0; k < LEVELS[level].round; k++) {
        const c = logic.snapshot!.context;
        logic.send({ type: 'CHOOSE', index: c.questions[c.at].answer });
        logic.send({ type: 'ADVANCE' });
    }
    check(`${level}: a round ends with „Браво!“`, logic.snapshot!.hasTag('done') && logic.snapshot!.context.wins === 1);
    logic.send({ type: 'NEXT' });
    check(`${level}: the next round starts by itself`, logic.snapshot!.hasTag('playing') && logic.snapshot!.context.at === 0);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
