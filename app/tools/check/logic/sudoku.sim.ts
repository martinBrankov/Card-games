/** „Судоку“ logic: full grids, unique puzzles per level, moves, mistakes, notes, hints, undo, the machine. Run with `node tools/check/logic.mjs sudoku`. */
import { SudokuLogic } from '../../../src/game/sudoku/SudokuLogic';
import { createContext, erase, hint, note, put, undo } from '../../../src/game/sudoku/moves';
import { CLUES, PEERS, countSolutions, fullGrid, isSolved, makePuzzle } from '../../../src/game/sudoku/rules';
import type { SudokuEmitted } from '../../../src/game/sudoku/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

// ---- grids and puzzles
check('every cell has 20 peers', PEERS.every((p) => p.length === 20));
{
    const grids = Array.from({ length: 20 }, (_, i) => fullGrid(seeded(i + 1)));
    check('20 full grids are valid', grids.every(isSolved));
    check('different seeds, different grids', new Set(grids.map((g) => g.join(''))).size === 20);
}
for (const level of Object.keys(CLUES)) {
    const t0 = Date.now();
    const puzzles = Array.from({ length: 8 }, (_, i) => makePuzzle(level, seeded(100 + i)));
    const ms = (Date.now() - t0) / puzzles.length;
    const clues = puzzles.map((p) => p.puzzle.filter(Boolean).length);
    check(`${level}: one solution each`, puzzles.every((p) => countSolutions(p.puzzle, 2) === 1));
    check(`${level}: clues agree with the solution`, puzzles.every((p) => p.puzzle.every((v, i) => !v || v === p.solution[i]) && isSolved(p.solution)));
    check(`${level}: about ${CLUES[level]} clues`, clues.every((c) => c >= CLUES[level] && c <= CLUES[level] + 6), `clues ${clues.join(',')} · ${ms.toFixed(0)} ms each`);
}

// ---- moves
const fixed = makePuzzle('easy', seeded(7));
const ctx0 = createContext({ puzzle: fixed, now: 0 });
const empty = ctx0.values.indexOf(0);
const right = fixed.solution[empty];
const wrong = (right % 9) + 1;
{
    const given = ctx0.values.findIndex(Boolean);
    check('a clue cannot change', put(ctx0, given, (ctx0.values[given] % 9) + 1).context === ctx0);
    const noted = note(note(ctx0, PEERS[empty].find((p) => !ctx0.values[p])!, right).context, empty, wrong).context;
    const peer = PEERS[empty].find((p) => !ctx0.values[p])!;
    check('pencil marks toggle in empty cells', (noted.notes[peer] & (1 << right)) !== 0 && (noted.notes[empty] & (1 << wrong)) !== 0);
    const placed = put(noted, empty, right);
    check('a right digit: no mistake, marks of that digit leave its peers', placed.context.values[empty] === right && placed.context.mistakes === 0 && (placed.context.notes[peer] & (1 << right)) === 0 && placed.context.notes[empty] === 0);
    const bad = put(ctx0, empty, wrong);
    check('a wrong digit stays and counts', bad.context.values[empty] === wrong && bad.context.mistakes === 1 && bad.events.some((e) => e.type === 'mistake'));
    check('erase empties it', erase(bad.context, empty).context.values[empty] === 0);
    check('undo puts back the value and the marks', undo(placed.context).context.values[empty] === 0 && undo(placed.context).context.notes[empty] === noted.notes[empty]);
    const hinted = hint(bad.context, empty);
    check('a hint fixes the chosen wrong cell', hinted.context.values[empty] === right && hinted.context.hints === 1);
    let ctx = ctx0;
    for (let i = 0; i < 3; i++) ctx = put(ctx, empty, i % 2 ? wrong : ((wrong % 9) + 1 === right ? (right % 9) + 2 : (wrong % 9) + 1)).context;
    check('3 mistakes end the game', ctx.mistakes >= 3 && ctx.finishedAt !== null, `mistakes ${ctx.mistakes}`);
    // hints all the way: won once, with a time
    let won: SudokuEmitted | undefined;
    ctx = ctx0;
    for (let i = 0; i < 81 && !won; i++) {
        const step = hint(ctx, null, 1000);
        ctx = step.context;
        won = step.events.find((e) => e.type === 'won');
    }
    check('hints fill the board and win', ctx.values.join('') === fixed.solution.join('') && won?.type === 'won' && won.time === 1000);
    const units = put(ctx0, empty, right).events.find((e) => e.type === 'completed');
    check('a completed row / column / box is announced only when full', !units || (units.type === 'completed' && units.cells.length % 9 === 0));
}

// ---- the machine
{
    const logic = new SudokuLogic();
    const seen: string[] = [];
    for (const type of ['started', 'mistake', 'lost', 'won'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ puzzle: fixed });
    const tag = () => (['playing', 'won', 'lost'] as const).find((t) => logic.snapshot?.hasTag(t));
    check('starts playing', tag() === 'playing' && seen[0] === 'started');
    const others = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => d !== right).slice(0, 3);
    for (const d of others) logic.send({ type: 'PUT', cell: empty, digit: d });
    check('3 wrong digits → lost', tag() === 'lost' && seen.includes('lost'), `mistakes ${logic.snapshot?.context.mistakes}`);
    logic.send({ type: 'PUT', cell: empty, digit: right });
    check('nothing is placed after the end', logic.snapshot?.context.values[empty] !== right);
    logic.send({ type: 'NEW_GAME', level: 'medium' });
    check('a new game of another level', tag() === 'playing' && logic.snapshot?.context.level === 'medium' && logic.snapshot.context.mistakes === 0 && seen.filter((s) => s === 'started').length === 2);
    const c = logic.snapshot!.context;
    for (let cell = 0; cell < 81; cell++) if (!c.puzzle[cell]) logic.send({ type: 'PUT', cell, digit: c.solution[cell] });
    check('all right digits → won', tag() === 'won' && seen.includes('won'));
    logic.stop();
}

if (failures) {
    console.error(`✗ sudoku.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ sudoku.sim.ts: all passed');
