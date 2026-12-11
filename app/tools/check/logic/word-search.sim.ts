/** „Търсене на думи“: hiding words, lines, finding (either way, once), hints, a win, the machine. Run with `node tools/check/logic.mjs word-search`. */
import { WordSearchLogic } from '../../../src/game/word-search/WordSearchLogic';
import { createContext, hint, pick } from '../../../src/game/word-search/moves';
import { LEVELS, lineCells, makeGrid, wordOn } from '../../../src/game/word-search/rules';
import { DEFAULT_HANGMAN_CONFIG } from '../../../src/game/hangman/config';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const themes = DEFAULT_HANGMAN_CONFIG.words;

for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 3);
    let full = 0;
    let readable = 0;
    for (let i = 0; i < 30; i++) {
        const names = Object.keys(themes);
        const g = makeGrid(themes[names[i % names.length]], level, random);
        if (g.words.length === LEVELS[level].words) full++;
        const ok = g.words.every((w) => w.cells.map((c) => g.letters[c]).join('') === w.word && lineCells(g.size, w.cells[0], w.cells[w.cells.length - 1])?.join() === w.cells.join());
        if (ok && g.letters.every((l) => /^[А-Я]$/.test(l))) readable++;
    }
    check(`${level}: every word reads along its straight line, every square a letter`, readable === 30, `${readable}/30`);
    check(`${level}: the grid holds the level's count of words`, full >= 27, `${full}/30`);
}
{
    check('a line across, down or diagonal; not a knight\'s jump', lineCells(5, 0, 4)?.length === 5 && lineCells(5, 0, 24)?.length === 5 && lineCells(5, 0, 7) === null);
    let ctx = createContext({ level: 'hard', themes, random: seeded(9), now: 0 });
    const w = ctx.words[0];
    const back = pick(ctx, w.cells[w.cells.length - 1], w.cells[0], 1000);
    check('a word marked backwards counts', back.events[0].type === 'found' && back.context.found.length === 1);
    check('… and only once', pick(back.context, w.cells[0], w.cells[w.cells.length - 1]).events[0].type === 'missed');
    check('a line on no word is a miss', wordOn(ctx.words, [0]) === -1);
    const h = hint(back.context);
    check('a hint shows the first letter of a word not found', h.events[0].type === 'hinted' && h.events[0].cell === ctx.words[1].cells[0]);
    for (const [i, word] of ctx.words.entries()) ctx = pick(ctx, word.cells[0], word.cells[word.cells.length - 1], 5000 + i).context;
    check('all found: the game is won', ctx.finishedAt !== null && ctx.found.length === ctx.words.length);
}
{
    const logic = new WordSearchLogic();
    logic.start({ level: 'easy', themes, random: seeded(2) });
    const ctx = logic.snapshot!.context;
    for (const w of ctx.words) logic.send({ type: 'PICK', from: w.cells[0], to: w.cells[w.cells.length - 1] });
    check('the machine wins when every word is found', logic.snapshot?.hasTag('won') === true);
    logic.send({ type: 'NEW_GAME', level: 'medium' });
    check('a new game draws a new grid from the same themes', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.size === 10);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
