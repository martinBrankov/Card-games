/** „Оцветяване“: every area of every picture can be tapped, free colouring and colouring like a sample, undo, the deck, stars. Run with `node tools/check/logic.mjs colouring`. */
import { ColouringLogic } from '../../../src/game/colouring/ColouringLogic';
import { createContext, next, paint, pick, undo } from '../../../src/game/colouring/moves';
import { LEVELS, PICTURES, SIZE, areaAt } from '../../../src/game/colouring/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

// every area shows enough of itself to be tapped by a small finger (a grid of 2 px)
for (const picture of PICTURES) {
    const seen = picture.areas.map(() => 0);
    for (let y = 1; y < SIZE; y += 2) for (let x = 1; x < SIZE; x += 2) {
        const a = areaAt(picture, x, y);
        if (a !== null) seen[a] += 4;
    }
    const smallest = Math.min(...seen);
    check(`${picture.name}: every area can be tapped`, smallest >= 200, `${picture.areas.length} areas, the smallest shows ${smallest} px² (area ${seen.indexOf(smallest)})`);
}

{
    let c = createContext({ level: 'easy', seed: 4 });
    check('the small ones get the simple pictures', LEVELS.easy.pictures.every((i) => PICTURES[i].areas.length <= 9) && LEVELS.easy.pictures.length >= 4 && c.deck.length === LEVELS.easy.pictures.length);
    const n = PICTURES[c.picture].areas.length;
    c = pick(c, 3).context;
    for (let k = 0; k < n - 1; k++) c = paint(c, k).context;
    check('a picture with an area left is not done', !c.done);
    const back = undo(c).context;
    check('undo takes the last paint back', back.colours[n - 2] === null && back.history.length === n - 2);
    const last = paint(c, n - 1);
    check('free colouring: every area coloured is done with three stars', last.context.done && last.events.some((e) => e.type === 'done' && e.stars === 3) && last.context.wins === 1);
    const following = next(last.context).context;
    check('the next picture comes clean', following.picture !== c.picture && following.colours.every((col) => col === null) && !following.done);
    let deck = createContext({ level: 'medium', seed: 9 });
    const pictures = new Set<number>();
    for (let k = 0; k < PICTURES.length; k++) {
        pictures.add(deck.picture);
        deck = next(deck).context;
    }
    check('the middle ones get every picture once in a round', pictures.size === PICTURES.length);
}
{
    let c = createContext({ level: 'hard', seed: 2 });
    const areas = PICTURES[c.picture].areas;
    const wrongColour = (areas[0].colour + 1) % 10;
    c = pick(c, wrongColour).context;
    const wrong = paint(c, 0);
    check('like a sample, a wrong paint is counted', wrong.context.mistakes === 1 && wrong.events.some((e) => e.type === 'painted' && e.wrong));
    c = wrong.context;
    for (let k = 1; k < areas.length; k++) c = paint(pick(c, areas[k].colour).context, k).context;
    check('like a sample, a wrong area keeps the picture open', !c.done);
    const fixed = paint(pick(c, areas[0].colour).context, 0);
    check('fixing it finishes the picture, three stars for one mistake', fixed.context.done && fixed.events.some((e) => e.type === 'done' && e.stars === 3));
}

/** Colours every picture of each age the way the sample shows, through the machine. */
for (const level of Object.keys(LEVELS)) {
    const logic = new ColouringLogic();
    logic.start({ level, seed: 7 });
    let finished = 0;
    for (let round = 0; round < LEVELS[level].pictures.length; round++) {
        const c = logic.snapshot!.context;
        PICTURES[c.picture].areas.forEach((area, k) => {
            logic.send({ type: 'PICK', colour: area.colour });
            logic.send({ type: 'PAINT', area: k });
        });
        if (logic.snapshot!.hasTag('done')) finished++;
        logic.send({ type: 'NEXT' });
    }
    check(`${level}: every picture can be finished`, finished === LEVELS[level].pictures.length, `${finished} of ${LEVELS[level].pictures.length}, ${logic.snapshot!.context.wins} stars`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
