/** „Пъзел с парчета“: the tabs fit, drops on the right / wrong slot, hints, shuffling, the faint picture, a win. Run with `node tools/check/logic.mjs jigsaw`. */
import { JigsawLogic } from '../../../src/game/jigsaw/JigsawLogic';
import { createContext, drop, hint, newGame, scatter, toggleGhost } from '../../../src/game/jigsaw/moves';
import { LEVELS, PICTURES, edgesFit, makeEdges } from '../../../src/game/jigsaw/rules';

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
    const random = seeded(5);
    let ok = 0;
    for (let i = 0; i < 50; i++) {
        const { cols, rows } = Object.values(LEVELS)[i % 3];
        if (edgesFit(makeEdges(cols, rows, random), cols, rows)) ok++;
    }
    check('every inner edge is a tab on one side and a blank on the other, the border flat', ok === 50, `${ok}/50`);
    const e = makeEdges(6, 6, seeded(9));
    const tabs = e.flat().filter((x) => x === 1).length;
    check('tabs and blanks both appear', tabs > 20 && e.flat().filter((x) => x === -1).length > 20, `${tabs} tabs`);
}
{
    let c = createContext({ level: 'medium', picture: 3, now: 0, random: seeded(2) });
    check('a medium puzzle has 16 pieces of picture 4', c.placed.length === 16 && c.picture === 3);
    let s = drop(c, 5, 6, 10);
    check('a drop on another slot leaves the piece loose', !s.context.placed[5] && s.events[0]?.type === 'missed');
    s = drop(c, 5, 5, 10);
    c = s.context;
    check('a drop on its own slot places it', c.placed[5] && s.events[0]?.type === 'placed');
    check('a placed piece does not move again', drop(c, 5, -1).events.length === 0);
    const h = hint(c, seeded(3), 20);
    const got = h.events[0]?.type === 'placed' ? h.events[0].piece : -1;
    check('a hint places a piece next to a placed one', [1, 4, 6, 9].includes(got) && h.context.hints === 1, `piece ${got}`);
    const seed = c.seed;
    check('shuffling gives the loose pieces a new seed', scatter(c, seeded(8)).context.seed !== seed);
    check('the faint picture turns on and off', toggleGhost(c).context.ghost && !toggleGhost(toggleGhost(c).context).context.ghost);
    let all = c;
    let won = false;
    for (let i = 0; i < 16; i++) {
        const step = drop(all, i, i, 65_000);
        all = step.context;
        if (step.events.some((e) => e.type === 'won' && e.time === 65_000)) won = true;
    }
    check('every piece placed wins with the time', won && all.won && all.finishedAt === 65_000);
    check('a new game takes the next picture, round', newGame(all, 'easy').context.picture === 4 && newGame({ ...all, picture: PICTURES - 1 }, 'easy').context.picture === 0);
}
{
    let c = createContext({ level: 'hard', random: seeded(4) });
    for (let i = 0; i < 40 && !c.won; i++) c = hint(c, seeded(i + 1)).context;
    check('hints alone finish a 36-piece puzzle', c.won && c.hints === 36);
}
{
    const logic = new JigsawLogic();
    logic.start({ level: 'easy', picture: 1 });
    logic.send({ type: 'DROP', piece: 0, slot: 3 });
    for (let i = 0; i < 9; i++) logic.send({ type: 'DROP', piece: i, slot: i });
    check('the machine wins', logic.snapshot?.hasTag('won') === true);
    logic.send({ type: 'NEW_GAME', level: 'medium' });
    check('a new game after a win plays again with the next picture', logic.snapshot?.hasTag('playing') === true && logic.snapshot?.context.picture === 2);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
