/** „Кръстословица“: the word list, built crosswords (letters agree, no touching words, numbering), writing, checking, hints, a win. Run with `node tools/check/logic.mjs crossword`. */
import { CrosswordLogic } from '../../../src/game/crossword/CrosswordLogic';
import { CLUES } from '../../../src/game/crossword/clues';
import { check, createContext, erase, reveal, type } from '../../../src/game/crossword/moves';
import { LEVELS, makeCrossword } from '../../../src/game/crossword/rules';

let failures = 0;
const check_ = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

check_('over 150 words, each 3–9 capital letters with a clue', Object.keys(CLUES).length > 150 && Object.entries(CLUES).every(([w, c]) => /^[А-Я]{3,10}$/.test(w) && c.length > 3), String(Object.keys(CLUES).length));
for (const level of Object.keys(LEVELS)) {
    const random = seeded(level.length * 7);
    let ok = 0;
    let full = 0;
    for (let i = 0; i < 30; i++) {
        const cw = makeCrossword(level, random);
        const n = cw.size;
        // every entry reads its word; every run of letters across / down of 2+ is an entry (no accidental words)
        const reads = cw.entries.every((e) => e.cells.map((c) => cw.solution[c]).join('') === e.word && CLUES[e.word] === e.clue);
        const runs: string[] = [];
        for (const dir of ['across', 'down'] as const)
            for (let a = 0; a < n; a++) {
                let run: number[] = [];
                for (let b = 0; b <= n; b++) {
                    const cell = b < n ? (dir === 'across' ? a * n + b : b * n + a) : -1;
                    if (cell >= 0 && cw.solution[cell]) run.push(cell);
                    else {
                        if (run.length > 1) runs.push(run.join());
                        run = [];
                    }
                }
            }
        const entryRuns = new Set(cw.entries.map((e) => e.cells.join()));
        const clean = runs.every((r) => entryRuns.has(r)) && runs.length === cw.entries.length;
        const numbered = cw.entries.every((e) => e.number >= 1) && new Set(cw.entries.map((e) => `${e.number}${e.dir}`)).size === cw.entries.length;
        const connected = cw.entries.length < 2 || cw.entries.every((e) => cw.entries.some((o) => o !== e && o.cells.some((c) => e.cells.includes(c))));
        if (reads && clean && numbered && connected) ok++;
        if (cw.entries.length === LEVELS[level].words) full++;
    }
    check_(`${level}: 30 crosswords – words read right, no accidental words, numbered, crossing`, ok === 30, `${ok}/30`);
    check_(`${level}: the level's count of words`, full >= 27, `${full}/30`);
}
{
    const cw = makeCrossword('easy', seeded(4));
    let ctx = createContext({ puzzle: cw, now: 0 });
    const e = cw.entries[0];
    ctx = type(ctx, e.cells[0], 'я').context;
    const wrongLetter = ctx.solution[e.cells[0]] === 'Я' ? 'Ю' : 'Я';
    ctx = type(ctx, e.cells[0], wrongLetter).context;
    check_('a check marks a wrong letter', check(ctx).context.wrong.includes(e.cells[0]));
    check_('erase clears it', erase(ctx, e.cells[0]).context.letters[e.cells[0]] === '');
    const r = reveal(ctx, e.cells);
    check_('a hint gives a right letter of the word', r.context.letters[e.cells[0]] === cw.solution[e.cells[0]] && r.context.given.includes(e.cells[0]));
    let full = createContext({ puzzle: cw, now: 0 });
    cw.solution.forEach((l, i) => {
        if (l) full = type(full, i, l, 5000).context;
    });
    check_('every square right: solved', full.finishedAt === 5000);
}
{
    const cw = makeCrossword('medium', seeded(6));
    const logic = new CrosswordLogic();
    logic.start({ puzzle: cw, level: 'medium' });
    cw.solution.forEach((l, i) => l && logic.send({ type: 'TYPE', cell: i, letter: l }));
    check_('the machine wins when the crossword is filled', logic.snapshot?.hasTag('won') === true);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
