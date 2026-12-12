/** „Пъзел от 4–9 парчета“: the cut (tabs that fit), the sizes by age, drops on the right / a wrong place / beside the frame, the pictures in turn, stars. Run with `node tools/check/logic.mjs kids-jigsaw`. */
import { KidsJigsawLogic } from '../../../src/game/kids-jigsaw/KidsJigsawLogic';
import { createContext, drop, nextPicture } from '../../../src/game/kids-jigsaw/moves';
import { LEVELS, PICTURES, edgesFit, starsFor } from '../../../src/game/kids-jigsaw/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

for (const level of Object.keys(LEVELS)) {
    const { size } = LEVELS[level];
    let fine = true;
    for (let seed = 1; seed <= 100; seed++) {
        const c = createContext({ level, seed });
        fine &&= c.edges.length === size * size && edgesFit(c.edges, size, size);
    }
    check(`${level}: ${size * size} pieces whose tabs fit`, fine);
}
{
    let c = createContext({ level: 'easy', seed: 3 });
    check('dropped beside the frame a piece just lies there', drop(c, 1, -1).context === c);
    const miss = drop(c, 1, 2);
    check('on another place it is a miss and stays loose', miss.context.misses === 1 && !miss.context.placed[1] && miss.events[0].type === 'missed');
    c = drop(c, 1, 1).context;
    check('on its own place it stays', c.placed[1] && drop(c, 1, 1).events.length === 0);
    for (const p of [0, 2]) c = drop(c, p, p).context;
    const last = drop(c, 3, 3);
    check('the last piece ends the picture with three stars', last.context.done && last.context.wins === 1 && last.events.some((e) => e.type === 'done' && e.stars === 3));
    const next = nextPicture(last.context, 'easy').context;
    check('the next picture comes in turn, cut anew', next.picture === (c.picture + 1) % PICTURES && !next.done && next.placed.every((p) => !p) && next.wins === 1);
    check('stars: fewer for pieces on a wrong place', starsFor(2) === 3 && starsFor(5) === 2 && starsFor(6) === 1);
}
for (const level of Object.keys(LEVELS)) {
    const logic = new KidsJigsawLogic();
    logic.start({ level, seed: 9 });
    const pictures = new Set<number>();
    for (let round = 0; round < PICTURES; round++) {
        const c = logic.snapshot!.context;
        pictures.add(c.picture);
        c.placed.forEach((_, i) => logic.send({ type: 'DROP', piece: i, slot: i }));
        if (!logic.snapshot!.hasTag('done')) break;
        logic.send({ type: 'NEXT' });
    }
    check(`${level}: every picture comes and is finished`, pictures.size === PICTURES && logic.snapshot!.context.wins === PICTURES);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
