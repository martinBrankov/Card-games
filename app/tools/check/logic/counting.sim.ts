/** „Броене“: the rounds (counts by age, things that do not touch and stay on the mat, two kinds that are easy to tell apart, the right number among its neighbours), taps, stars. Run with `node tools/check/logic.mjs counting`. */
import { CountingLogic } from '../../../src/game/counting/CountingLogic';
import { advance, choose, createContext } from '../../../src/game/counting/moves';
import { KINDS, LEVELS, MAT, familyOf, makeRound, starsFor } from '../../../src/game/counting/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('every kind has a picture role and a name', KINDS.every((k) => k.role && k.name) && new Set(KINDS.map((k) => k.role)).size === KINDS.length);
for (const level of Object.keys(LEVELS)) {
    const lv = LEVELS[level];
    let counts = true;
    let apart = true;
    let inside = true;
    let kinds = true;
    let tiles = true;
    let closest = Infinity;
    const seen = new Set<number>();
    const places = new Set<number>();
    for (let seed = 1; seed <= 150; seed++) {
        for (const q of makeRound(level, seed).questions) {
            seen.add(q.count);
            places.add(q.answer);
            counts &&= q.count >= lv.min && q.count <= lv.max && q.items.filter((i) => i.target).length === q.count;
            for (let a = 0; a < q.items.length; a++) {
                const it = q.items[a];
                inside &&= it.x - q.size / 2 >= 0 && it.x + q.size / 2 <= MAT.width && it.y - q.size / 2 >= 0 && it.y + q.size / 2 <= MAT.height;
                for (let b = a + 1; b < q.items.length; b++) closest = Math.min(closest, Math.hypot(it.x - q.items[b].x, it.y - q.items[b].y) / q.size);
            }
            apart &&= closest >= 1;
            kinds &&= lv.others ? q.other !== null && familyOf(q.other) !== familyOf(q.kind) && q.items.some((i) => !i.target) : q.other === null && q.items.every((i) => i.target);
            tiles &&= q.choices.length === lv.choices && new Set(q.choices).size === q.choices.length && q.choices[q.answer] === q.count && q.choices.every((c, i) => i === 0 || c > q.choices[i - 1]) && q.choices.every((c) => c >= 1);
        }
    }
    check(`${level}: counts ${lv.min}–${lv.max}, every one of them comes`, counts && seen.size === lv.max - lv.min + 1, [...seen].sort((a, b) => a - b).join(' '));
    check(`${level}: things never touch and stay on the mat`, apart && inside, `closest ${closest.toFixed(2)} of a thing's size`);
    check(`${level}: ${lv.others ? 'two kinds from different families' : 'one kind'}`, kinds);
    check(`${level}: the right number among its neighbours, in order, in any place`, tiles && places.size === lv.choices);
}
{
    let c = createContext({ level: 'medium', seed: 5 });
    const q = c.questions[0];
    const wrong = (q.answer + 1) % q.choices.length;
    const w = choose(c, wrong);
    check('a wrong number is counted once and cannot be tapped again', w.context.mistakes === 1 && choose(w.context, wrong).events.length === 0);
    const r = choose(w.context, q.answer);
    check('the right number solves the question', r.context.solved && r.events[0].type === 'right');
    c = advance(r.context).context;
    check('the next question comes clean', c.at === 1 && !c.solved && c.tried.length === 0);
    check('stars: three for one wrong tap, two for three, one for more', starsFor(1) === 3 && starsFor(3) === 2 && starsFor(4) === 1);
}
for (const level of Object.keys(LEVELS)) {
    const logic = new CountingLogic();
    logic.start({ level, seed: 13 });
    for (let k = 0; k < LEVELS[level].round; k++) {
        const c = logic.snapshot!.context;
        logic.send({ type: 'CHOOSE', index: c.questions[c.at].answer });
        logic.send({ type: 'ADVANCE' });
    }
    check(`${level}: a round ends with „Браво!“ and three stars`, logic.snapshot!.hasTag('done') && logic.snapshot!.context.wins === 1);
    logic.send({ type: 'NEXT' });
    check(`${level}: the next round starts by itself`, logic.snapshot!.hasTag('playing') && logic.snapshot!.context.at === 0);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
