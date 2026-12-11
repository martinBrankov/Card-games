/** „Пирамида“ logic: the deal, free cards, pairs of 13, kings, the stock and its passes, hints, undo, stuck / won, whole games by a bot. Run with `node tools/check/logic.mjs pyramid`. */
import { PyramidLogic } from '../../../src/game/pyramid/PyramidLogic';
import { createContext, drawCard, removeCards, undo } from '../../../src/game/pyramid/moves';
import { PLACES, canDraw, canRemove, deal, draw, findRemoval, freeSpots, hint, isFree, placeOf, remove, rowOf, stuck, won, type PCard, type Table } from '../../../src/game/pyramid/rules';
import type { PyramidContext, PyramidEmitted } from '../../../src/game/pyramid/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const card = (id: string): PCard => ({ id, rank: { A: 1, J: 11, Q: 12, K: 13 }[id.slice(0, -1)] ?? Number(id.slice(0, -1)), suit: id.slice(-1) as PCard['suit'] });
const empty = (): Table => ({ pyramid: Array.from({ length: PLACES }, () => null), stock: [], waste: [], removed: [], passes: 0 });

// ---- the deal and the places
{
    const t = deal(9);
    const all = [...t.pyramid.filter((c): c is PCard => !!c), ...t.stock];
    check('28 in the pyramid, 24 in the stock, 52 different', t.pyramid.length === 28 && t.pyramid.every((c) => c) && t.stock.length === 24 && new Set(all.map((c) => c.id)).size === 52);
    check('places: row and column', rowOf(0).row === 0 && rowOf(1).row === 1 && rowOf(27).row === 6 && rowOf(27).col === 6 && placeOf(6, 6) === 27);
    check('only the bottom row is free at the start', t.pyramid.every((_, n) => isFree(t, n) === (rowOf(n).row === 6)));
    check('the same seed, the same deal', JSON.stringify(deal(9)) === JSON.stringify(t) && JSON.stringify(deal(10)) !== JSON.stringify(t));
}

// ---- pairs and kings
{
    const t = empty();
    t.pyramid[placeOf(6, 0)] = card('6S');
    t.pyramid[placeOf(6, 1)] = card('7H');
    t.pyramid[placeOf(6, 2)] = card('KD');
    t.pyramid[placeOf(5, 0)] = card('QC');
    t.pyramid[placeOf(5, 1)] = card('AD');
    t.waste = [card('2C'), card('JS')];
    const p = (r: number, c: number) => `p${placeOf(r, c)}`;
    check('6 + 7 = 13 leave together', canRemove(t, [p(6, 0), p(6, 1)]));
    check('a king alone', canRemove(t, [p(6, 2)]) && !canRemove(t, [p(6, 0)]));
    check('a covered card cannot (Q♣ under 6♠ 7♥)', !canRemove(t, [p(5, 0), p(5, 1)]));
    check('the waste top counts (J♠ with nothing; 2♣ under it does not)', freeSpots(t).includes('waste') && !canRemove(t, ['waste', p(6, 0)]));
    const after = remove(t, [p(6, 0), p(6, 1)]);
    check('taking 6♠ 7♥ frees Q♣ (both cards on it gone) but not A♦ (K♦ still on it)', isFree(after, placeOf(5, 0)) && !isFree(after, placeOf(5, 1)) && after.removed.length === 2);
    check('the input is unchanged', t.pyramid[placeOf(6, 0)]?.id === '6S');
    check('a king first in the hint', JSON.stringify(findRemoval(t)) === JSON.stringify([p(6, 2)]));
}

// ---- the stock
{
    const t = { ...empty(), stock: [card('3S'), card('4S')] };
    const one = draw(t).table;
    check('a card from the stock onto the waste', one.stock.length === 1 && one.waste[0].id === '4S');
    const back = draw(draw(one).table);
    check('an empty stock takes the waste back (one pass)', back.recycled && back.table.stock.length === 2 && back.table.passes === 1 && back.table.stock[1].id === '4S');
    check('passes: none left = no drawing', !canDraw({ ...back.table, stock: [], waste: [card('5S')], passes: 1 }, 1) && canDraw({ ...back.table, stock: [], waste: [card('5S')], passes: 1 }, 2));
}

// ---- moves, undo, stuck, won
{
    const t = empty();
    t.pyramid[placeOf(6, 3)] = card('KS');
    const ctx: PyramidContext = { ...createContext({ seed: 1, maxPasses: 0 }), table: t };
    const step = removeCards(ctx, [`p${placeOf(6, 3)}`]);
    check('the last king: won is announced', step.events.some((e) => e.type === 'won') && won(step.context.table));
    check('UNDO puts it back', !won(undo(step.context).context.table));
    const s = { ...empty(), pyramid: empty().pyramid.map((_, n) => (n === placeOf(6, 0) ? card('5S') : null)) };
    check('nothing to take, no stock: stuck', stuck(s, 0) && hint(s, 0) === null);
    const r = removeCards(ctx, [`p${placeOf(6, 3)}`, 'waste']);
    check('a wrong pair is refused', r.events[0].type === 'refused' && r.context === ctx);
    check('DRAW with nothing left does nothing', drawCard({ ...ctx, table: s }).events.length === 0);
}

// ---- whole games by a bot: always take what it can (the hint), else draw
function play(seed: number, maxPasses: number): { won: boolean; stuck: boolean } {
    const logic = new PyramidLogic();
    const events: PyramidEmitted[] = [];
    logic.on$('won').subscribe((e) => events.push(e));
    logic.on$('stuck').subscribe((e) => events.push(e));
    logic.start({ maxPasses, seed });
    for (let step = 0; step < 2000; step++) {
        const ctx = logic.snapshot!.context;
        if (!logic.snapshot!.hasTag('playing')) break;
        const h = hint(ctx.table, ctx.maxPasses);
        if (!h) break;
        if (h === 'draw') logic.send({ type: 'DRAW' });
        else logic.send({ type: 'REMOVE', spots: h });
    }
    const snap = logic.snapshot!;
    const t = snap.context.table;
    const all = [...t.pyramid.filter((c): c is PCard => !!c), ...t.stock, ...t.waste, ...t.removed];
    if (all.length !== 52 || new Set(all.map((c) => c.id)).size !== 52) check(`seed ${seed}: 52 cards kept`, false);
    const isWon = snap.hasTag('won');
    const isStuck = snap.hasTag('stuck');
    if (isWon !== events.some((e) => e.type === 'won') || isStuck !== events.some((e) => e.type === 'stuck')) check(`seed ${seed}: the end is announced`, false);
    logic.destroy();
    return { won: isWon, stuck: isStuck };
}
for (const [name, passes] of [['always', 99], ['3 times', 2], ['once', 0]] as const) {
    let wins = 0;
    let ends = 0;
    const games = 100;
    for (let seed = 1; seed <= games; seed++) {
        const r = play(seed * 4111, passes);
        if (r.won) wins++;
        if (r.won || r.stuck) ends++;
    }
    check(`bot (stock ${name}): every game ends won or stuck`, ends === games, `${wins}/${games} won`);
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
