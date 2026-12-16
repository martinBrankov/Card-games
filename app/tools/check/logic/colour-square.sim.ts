import { ColourSquareLogic } from '../../../src/game/colour-square/ColourSquareLogic';
import { book, solutions } from '../../../src/game/colour-square/book';
import { start, change, answer, locked } from '../../../src/game/colour-square/moves';
import { options } from '../../../src/game/colour-square/rules';
function check(ok: boolean, label: string) {
    if (!ok) throw Error(label);
}
check(book.length === 120 && new Set(book.map((p) => String(p.answer))).size === 120, 'distinct challenges');
const logic = new ColourSquareLogic();
logic.start({ index: 0 });
for (let index = 0; index < 120; index++) {
    let ctx = start(index);
    check(ctx.pieces.filter((p) => p.cells.length).length === 7 - Math.floor(index / 17), 'clues');
    for (let id = 0; id < 10; id++) {
        if (locked(index, id)) {
            check(change(ctx, { type: 'TURN', id }) === ctx, 'locked');
            continue;
        }
        check(change(ctx, { type: 'MOVE', id, cells: [49] }) === ctx, 'outside');
        const target = answer(index, id);
        const delta = ctx.pieces[id].face ^ target.face;
        if (delta & 2) {
            ctx = change(ctx, { type: 'TURN', id });
            check(Boolean(ctx.pieces[id].face & 4), 'quarter turn');
            ctx = change(ctx, { type: 'TURN', id });
        }
        if (ctx.pieces[id].face !== target.face) {
            ctx = change(ctx, { type: 'MOVE', id, cells: [] });
            ctx = change(ctx, { type: 'FLIP' });
        }
        const blocked = options[id].find((o) => o.face === target.face && o.cells.some((k) => ctx.pieces.some((p) => p.cells.includes(k))));
        if (blocked) check(change(ctx, { type: 'MOVE', id, cells: blocked.cells }) === ctx, 'overlap');
        ctx = change(ctx, { type: 'MOVE', id, cells: target.cells });
    }
    check(ctx.won && new Set(ctx.pieces.flatMap((p) => p.cells)).size === 49, 'manual solution ' + index);
    logic.send({ type: 'NEW_GAME', index });
    logic.send({ type: 'HINT' });
    logic.send({ type: 'RESET' });
    check(logic.snapshot?.context.hints === 0, 'reset');
    for (let i = 0; i < 10; i++) logic.send({ type: 'HINT' });
    check(!!logic.snapshot?.hasTag('won'), 'hint solution ' + index);
}
const empty = start(119);
check(
    empty.pieces.every((p) => !p.cells.length),
    'empty last board',
);
for (const row of solutions) {
    const pieces = row.map((v, id) => options[id][v]);
    const partial = { ...empty, pieces: pieces.map((p, id) => (id === 9 ? { cells: [], face: p.face } : p)) };
    const win = change(partial, { type: 'HINT' });
    check(win.won && win.pieces.every((p, id) => String(p.cells) === String(pieces[id].cells)), 'alternative solution');
}
console.log('✓ ' + solutions.length + ' valid final boards preserved by hints');
logic.destroy();
console.log('✓ 120 distinct challenges solved with legal moves and hints');
