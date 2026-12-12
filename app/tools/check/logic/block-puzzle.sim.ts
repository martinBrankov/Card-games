/** „Блоков пъзел 10 × 10“: pieces, placing, rows and columns clearing, the combo, deals that fit, the end, hints, a careful bot. Run with `node tools/check/logic.mjs block-puzzle`. */
import { BlockPuzzleLogic } from '../../../src/game/block-puzzle/BlockPuzzleLogic';
import { createContext, hint, place } from '../../../src/game/block-puzzle/moves';
import { LEVELS, SHAPES, SIZE, deal, fitsAnywhere, linePoints, placeCells } from '../../../src/game/block-puzzle/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const empty = () => Array(SIZE * SIZE).fill(0);

{
    const known = Object.values(LEVELS).every((w) => Object.keys(w).every((k) => SHAPES[k]));
    check('every level only uses known pieces', known);
    check('a piece off the board or on a filled square does not fit', placeCells(empty(), 'line5h', 7) === null && placeCells([1, ...Array(99).fill(0)], 'dot', 0) === null && placeCells(empty(), 'square3', 77)?.length === 9);
    check('line points: 10, 30, 60, 100', [1, 2, 3, 4].map(linePoints).join() === '10,30,60,100');
}
{
    // a row with 9 squares and a column with 9: one piece closing both
    const board = empty();
    for (let x = 1; x < SIZE; x++) board[x] = 1;
    for (let y = 1; y < SIZE; y++) board[y * SIZE] = 1;
    let c = createContext({ board, tray: ['dot', 'line2h', 'dot'] });
    const s = place(c, 0, 0);
    c = s.context;
    const cleared = s.events.find((e) => e.type === 'cleared');
    check('one square closing a row and a column clears both', cleared?.type === 'cleared' && cleared.rows.join() === '0' && cleared.cols.join() === '0' && c.board.every((v) => v === 0));
    check('…for 30 points + 1 for the square, combo 1', c.score === 31 && c.lines === 2 && c.combo === 1);
    check('a used piece leaves the tray', c.tray[0] === null && c.tray[1] === 'line2h');
    check('a piece that does not fit is refused', place(c, 1, 9).events[0]?.type === 'refused');
    c = place(c, 1, 50).context;
    check('a piece clearing nothing ends the combo', c.combo === 0);
    const before = c.tray.filter(Boolean).length;
    const third = place(c, 2, 0);
    check('the last piece of three brings three new ones', before === 1 && third.events.some((e) => e.type === 'dealt') && third.context.tray.every(Boolean));
}
{
    // nearly full board: only a dot fits
    const board = Array(SIZE * SIZE).fill(1);
    board[0] = 0;
    board[55] = 0;
    const d = deal(board, 'hard', 7);
    check('a deal on a crowded board still brings what the level can (hard has no dot → may not fit)', d.shapes.length === 3);
    const easy = deal(board, 'easy', 7);
    check('…and easy brings a piece that fits', easy.shapes.some((shape) => fitsAnywhere(board, shape)), easy.shapes.join());
    const c = createContext({ board, tray: ['line2h', null, null] });
    check('no piece fits → the game is over', c.over);
    const h = hint(createContext({ board: empty(), tray: ['dot', 'square2', 'line3h'], seed: 3 }));
    check('a hint shows a place (without laying)', h.events[0]?.type === 'hinted' && h.context.hints === 1 && h.context.board.every((v) => v === 0));
}
for (const level of Object.keys(LEVELS)) {
    const logic = new BlockPuzzleLogic();
    logic.start({ level, seed: 9 + level.length });
    let moves = 0;
    while (!logic.snapshot!.context.over && moves < 300) {
        const ctx = logic.snapshot!.context;
        const best = hint(ctx).events[0];
        if (best?.type !== 'hinted') break;
        logic.send({ type: 'PLACE', slot: best.slot, cell: best.cell });
        moves++;
    }
    const ctx = logic.snapshot!.context;
    check(`${level}: a careful bot (the hints) plays on`, moves >= (level === 'hard' ? 40 : 120), `${moves} pieces, ${ctx.lines} lines, score ${ctx.score}, ${ctx.over ? 'over' : 'still going'}`);
    logic.send({ type: 'NEW_GAME', level });
    check(`${level}: a new game starts empty with three pieces`, logic.snapshot!.context.board.every((v) => v === 0) && logic.snapshot!.context.tray.every(Boolean));
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
