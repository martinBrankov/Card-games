/** „Свободна клетка“ logic: the deal, stacking, cells, foundations, how many cards move together, safe cards going up, taps, hints, undo, restart, whole games by a bot. Run with `node tools/check/logic.mjs freecell`. */
import { FreecellLogic } from '../../../src/game/freecell/FreecellLogic';
import { auto, createContext, move, restart, undo } from '../../../src/game/freecell/moves';
import { applyMove, autoUp, bestTarget, canFound, canMove, canStack, deal, hint, hintMoves, maxMove, movable, safeUp, won, type FCard, type Table } from '../../../src/game/freecell/rules';
import type { FreecellContext, FreecellEmitted } from '../../../src/game/freecell/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const card = (id: string): FCard => ({ id, rank: { A: 1, J: 11, Q: 12, K: 13 }[id.slice(0, -1)] ?? Number(id.slice(0, -1)), suit: id.slice(-1) as FCard['suit'] });
const empty = (cells = 4): Table => ({ cells: Array.from({ length: cells }, () => null), foundations: [[], [], [], []], columns: Array.from({ length: 8 }, () => []) });
const ranks = (from: number, to: number, suits: string) => Array.from({ length: from - to + 1 }, (_, i) => card(`${['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][from - i]}${suits[i % suits.length]}`));

// ---- the deal
{
    const t = deal(7, 4);
    const all = t.columns.flat();
    check('52 different cards, columns of 7 7 7 7 6 6 6 6', all.length === 52 && new Set(all.map((c) => c.id)).size === 52 && t.columns.every((c, i) => c.length === (i < 4 ? 7 : 6)));
    check('four empty cells (three with three)', t.cells.length === 4 && t.cells.every((c) => !c) && deal(7, 3).cells.length === 3);
    check('the same number, the same deal', JSON.stringify(deal(7, 4)) === JSON.stringify(t) && JSON.stringify(deal(8, 4)) !== JSON.stringify(t));
}

// ---- rules
check('red on black one higher; any card on an empty column', canStack(card('6H'), card('7S')) && !canStack(card('6H'), card('7H')) && canStack(card('9D'), undefined));
check('foundation: ace first, then its suit', canFound(card('AS'), []) && canFound(card('2S'), [card('AS')]) && !canFound(card('2H'), [card('AS')]));
{
    const t = empty();
    t.columns[0] = [card('KC'), card('9H'), card('8S'), card('7D'), card('6C')];
    t.columns[1] = [card('10S')];
    t.columns[2] = [card('2D')];
    t.columns[3] = [card('3S')];
    t.columns[4] = [card('4H')];
    t.columns[5] = [card('5C')];
    t.columns[6] = [card('QD')];
    t.columns[7] = [card('JH')];
    check('a run moves from where it starts', movable(t, 't0', 1)?.length === 4 && movable(t, 't0', 0) === null);
    check('4 free cells, no empty column: 5 cards at once', maxMove(t, false) === 5);
    check('9♥ 8♠ 7♦ 6♣ onto 10♠ (4 ≤ 5)', canMove(t, { from: 't0', index: 1, to: 't1' }));
    const full = { ...t, cells: [card('AH'), card('AD'), card('AC'), null] };
    check('one free cell: only 2 cards – the run of 4 is refused', maxMove(full, false) === 2 && !canMove(full, { from: 't0', index: 1, to: 't1' }) && canMove(full, { from: 't0', index: 3, to: 't3' }) === false);
    check('a card into a free cell, not into a full one', canMove(t, { from: 't2', index: 0, to: 'x0' }) && !canMove(full, { from: 't2', index: 0, to: 'x0' }));
    check('two cards never into a cell', !canMove(t, { from: 't0', index: 3, to: 'x3' }));
    const m = applyMove(t, { from: 't0', index: 1, to: 't1' });
    check('the run lands on 10♠, the input unchanged', m.columns[1].length === 5 && m.columns[0].length === 1 && t.columns[0].length === 5);
    const oneEmpty = { ...t, columns: [...t.columns.slice(0, 7), []] };
    check('an empty column doubles it (10), not when it is the target (5)', maxMove(oneEmpty, false) === 10 && maxMove(oneEmpty, true) === 5);
}

// ---- safe cards go up
{
    const t = empty();
    t.columns[0] = [card('5S'), card('AH')];
    t.columns[1] = [card('2H')];
    t.columns[2] = [card('3H')];
    const r = autoUp(t);
    check('A♥ 2♥ go up; 3♥ waits for the black twos', r.moves.length === 2 && r.table.foundations.flat().length === 2 && r.table.columns[2].length === 1);
    check('safe: an ace or a two always, a three once both black twos are up', safeUp(t, card('2D')) && !safeUp(t, card('3H')));
}

// ---- taps, hints, undo, restart
{
    const t = empty();
    t.columns[0] = [card('KS'), card('AD')];
    t.columns[1] = [card('8C'), card('7H')];
    t.columns[2] = [card('8D')];
    t.columns[3] = [card('5S')];
    check('a tapped ace goes up', bestTarget(t, 't0', 1)?.[0] === 'f');
    check('a tapped 7♥ that fits nowhere goes to an empty column before a cell', bestTarget(t, 't1', 1) === 't4');
    check('a tapped 5♠ with nowhere to build goes to a cell', bestTarget(t, 't3', 0) === 'x0');
    check('a cell card goes back onto a column it fits', bestTarget({ ...t, cells: [card('7S'), null, null, null] }, 'x0', 0) === 't2');
    const h = hint(t);
    check('the hint: to a foundation first', h?.to[0] === 'f');
    const ctx: FreecellContext = { ...createContext({ seed: 1 }), table: t };
    const step = auto(ctx, 't3', 0);
    check('AUTO: into a cell, one move', step.context.table.cells[0]?.id === '5S' && step.context.moves === 1);
    check('UNDO puts it back', JSON.stringify(undo(step.context).context.table) === JSON.stringify(t));
    check('a wrong move is refused, nothing changes', move(ctx, { from: 't1', index: 1, to: 't3' }).context === ctx);
    const again = restart({ ...step.context, seed: 77 });
    check('RESTART deals the same number again', JSON.stringify(again.context.table) === JSON.stringify(deal(77, 4)) && again.context.moves === 0);
    check('hint moves never break a run that lies well', hintMoves(deal(5, 4)).every((m) => m.from[0] !== 't' || m.index === 0 || m.to[0] === 'x' || m.to[0] === 'f' || !canStack(deal(5, 4).columns[Number(m.from.slice(1))][m.index], deal(5, 4).columns[Number(m.from.slice(1))][m.index - 1])));
}

// ---- whole games by a bot (the hint's moves whose position is new)
function play(seed: number, cells: number): boolean {
    const logic = new FreecellLogic();
    const wins: FreecellEmitted[] = [];
    logic.on$('won').subscribe((e) => wins.push(e));
    logic.start({ cells, seed });
    const seen = new Set<string>();
    const keyOf = (t: Table) => JSON.stringify([t.columns.map((c) => c.map((x) => x.id).join(',')).sort(), t.cells.map((c) => c?.id ?? '').sort()]);
    for (let step = 0; step < 1500; step++) {
        const ctx = logic.snapshot!.context;
        if (won(ctx.table)) break;
        seen.add(keyOf(ctx.table));
        const next = hintMoves(ctx.table).find((m) => !seen.has(keyOf(autoUp(applyMove(ctx.table, m)).table)));
        if (!next) break;
        logic.send({ type: 'MOVE', ...next });
    }
    const ctx = logic.snapshot!.context;
    const all = [...ctx.table.cells.filter((c): c is FCard => !!c), ...ctx.table.foundations.flat(), ...ctx.table.columns.flat()];
    if (all.length !== 52 || new Set(all.map((c) => c.id)).size !== 52) check(`deal ${seed}: 52 cards kept`, false);
    if (won(ctx.table) && !wins.length) check(`deal ${seed}: won is announced`, false);
    logic.destroy();
    return won(ctx.table);
}
for (const cells of [4, 2]) {
    let wins = 0;
    const games = 40;
    for (let seed = 1; seed <= games; seed++) if (play(seed * 7717, cells)) wins++;
    check(`bot (${cells} cells): plays by the rules${cells === 4 ? ', wins some' : ''}`, cells !== 4 || wins > 0, `${wins}/${games}`);
}
{
    const logic = new FreecellLogic();
    logic.start({ cells: 4, seed: 5 });
    const first = logic.snapshot!.context.deal;
    logic.send({ type: 'NEW', cells: 3, seed: 6 });
    check('NEW deals again with the new cells', logic.snapshot!.context.deal === first + 1 && logic.snapshot!.context.table.cells.length === 3);
    logic.destroy();
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
