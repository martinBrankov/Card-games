/** „Клондайк“ logic: the deal, the moves of the rules, draw / recycle, tap targets, hints, undo, finishing, whole games by a bot. Run with `node tools/check/logic.mjs klondike`. */
import { KlondikeLogic } from '../../../src/game/klondike/KlondikeLogic';
import { auto, createContext, drawCards, finish, hint, move, undo } from '../../../src/game/klondike/moves';
import { applyMove, bestTarget, canFound, canMove, canStack, deal, draw, finishable, finishMove, fullDeck, hint as findHint, movable, won, type KCard, type Table } from '../../../src/game/klondike/rules';
import type { KlondikeContext, KlondikeEmitted } from '../../../src/game/klondike/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const card = (id: string, up = true): KCard => {
    const rank = { A: 1, J: 11, Q: 12, K: 13 }[id.slice(0, -1)] ?? Number(id.slice(0, -1));
    return { id, rank, suit: id.slice(-1) as KCard['suit'], up };
};
const empty = (): Table => ({ stock: [], waste: [], foundations: [[], [], [], []], tableau: [[], [], [], [], [], [], []] });

// ---- the deal
{
    const t = deal(42);
    const all = [...t.stock, ...t.tableau.flat()];
    check('52 different cards dealt', all.length === 52 && new Set(all.map((c) => c.id)).size === 52 && fullDeck().length === 52);
    check('columns of 1 … 7, only their last card up', t.tableau.every((col, i) => col.length === i + 1 && col.every((c, j) => c.up === (j === i))));
    check('24 in the stock, face down; waste and foundations empty', t.stock.length === 24 && t.stock.every((c) => !c.up) && !t.waste.length && t.foundations.every((f) => !f.length));
    check('the same seed, the same deal; another seed, another', JSON.stringify(deal(42)) === JSON.stringify(t) && JSON.stringify(deal(43)) !== JSON.stringify(t));
}

// ---- the rules
check('red 6 on black 7, not on red 7, not on black 8', canStack(card('6H'), card('7S')) && !canStack(card('6H'), card('7D')) && !canStack(card('6H'), card('8S')));
check('nothing on a face-down card', !canStack(card('6H'), card('7S', false)));
check('only a king on an empty column', canStack(card('KD'), undefined) && !canStack(card('QD'), undefined));
check('foundation: an ace first, then the next of its suit', canFound(card('AC'), []) && !canFound(card('2C'), []) && canFound(card('2C'), [card('AC')]) && !canFound(card('2H'), [card('AC')]));
{
    const t = empty();
    t.tableau[0] = [card('9C', false), card('8D'), card('7S'), card('6H')];
    t.tableau[1] = [card('9H')];
    t.tableau[2] = [card('KS', false)];
    check('a run moves from its first face-up card', movable(t, 't0', 1)?.length === 3 && movable(t, 't0', 0) === null);
    check('a run onto a card one higher of the other colour', canMove(t, { from: 't0', index: 1, to: 't1' }) === false && canMove(t, { from: 't0', index: 2, to: 't1' }) === false);
    t.tableau[1] = [card('9S')];
    check('8♦ 7♠ 6♥ onto 9♠', canMove(t, { from: 't0', index: 1, to: 't1' }));
    const { table, flipped } = applyMove(t, { from: 't0', index: 1, to: 't1' });
    check('the card under it turns up', flipped && table.tableau[0].length === 1 && table.tableau[0][0].up && table.tableau[1].length === 4);
    check('the input is unchanged', t.tableau[0].length === 4 && !t.tableau[0][0].up);
    check('a run cannot go onto a foundation', !canMove(t, { from: 't0', index: 1, to: 'f0' }));
    check('a broken run does not move', (() => {
        const b = empty();
        b.tableau[0] = [card('8D'), card('7D')];
        return movable(b, 't0', 0) === null && movable(b, 't0', 1)?.length === 1;
    })());
}

// ---- draw and recycle
{
    const t = deal(7);
    const one = draw(t, 1).table;
    check('draw one: the stock top goes face up onto the waste', one.waste.length === 1 && one.waste[0].up && one.waste[0].id === t.stock[23].id && one.stock.length === 23);
    const three = draw(t, 3).table;
    check('draw three: the third turned is on top', three.waste.length === 3 && three.waste[2].id === t.stock[21].id);
    let s = t;
    for (let i = 0; i < 8; i++) s = draw(s, 3).table;
    const back = draw(s, 3);
    check('an empty stock takes the waste back in the old order', back.recycled && back.table.waste.length === 0 && JSON.stringify(back.table.stock.map((c) => c.id)) === JSON.stringify(t.stock.map((c) => c.id)) && back.table.stock.every((c) => !c.up));
}

// ---- taps, hints, undo, points
{
    const t = empty();
    t.tableau[0] = [card('5C', false), card('AH')];
    t.tableau[1] = [card('KD')];
    t.tableau[2] = [card('QS')];
    t.waste = [card('JD')];
    check('a tapped ace goes to a foundation', bestTarget(t, 't0', 1) === 'f0');
    check('a tapped Q♠ goes onto K♦', bestTarget(t, 't2', 0) === 't1');
    check('a king at the bottom of its column stays', bestTarget(t, 't1', 0) === null);
    const h = findHint(t);
    check('the hint: the ace up first', typeof h === 'object' && h !== null && h.to[0] === 'f');
    const ctx: KlondikeContext = { ...createContext({ seed: 1 }), table: t };
    const step = auto(ctx, 't0', 1);
    check('AUTO: the ace goes up, the 5♣ turns, 15 points', step.context.table.foundations[0].length === 1 && step.context.table.tableau[0][0].up && step.context.score === 15 && step.context.moves === 1);
    const back = undo(step.context);
    check('UNDO: everything as before', JSON.stringify(back.context.table) === JSON.stringify(t) && back.context.score === 0 && back.context.moves === 0);
    const refused = move(ctx, { from: 't2', index: 0, to: 't0' });
    check('a wrong move is refused and changes nothing', refused.events[0].type === 'refused' && refused.context === ctx);
    const recycle = drawCards({ ...ctx, table: { ...t, stock: [], waste: [card('2C')] }, score: 50 });
    check('recycling the waste costs 100 (not below 0) with one card a turn', recycle.context.score === 0 && recycle.events[0].type === 'drawn');
    check('hint with nothing to do: draw', findHint({ ...empty(), stock: [card('2C', false)] }) === 'draw' && findHint(empty()) === null);
    check('hint event', hint(ctx).events[0].type === 'hint');
}

// ---- finishing
{
    const t = empty();
    t.foundations = [[card('AS'), card('2S')], [card('AH')], [], []];
    t.tableau[0] = [card('3H'), card('2H')];
    t.tableau[1] = [card('AD')];
    t.tableau[2] = [card('AC'), card('2D')];
    check('all open, stock empty: finishable', finishable(t));
    check('the lowest card goes up first', finishMove(t)?.from === 't1');
    let ctx: KlondikeContext = { ...createContext({ seed: 1 }), table: t };
    for (let i = 0; i < 10 && finishMove(ctx.table); i++) ctx = finish(ctx).context;
    check('finishing takes every card up', ctx.table.tableau.every((c) => !c.length) && ctx.table.foundations.flat().length === 8, `${ctx.table.foundations.flat().length}`);
}

// ---- whole games by a bot (greedy, through the machine)
async function play(seed: number, mode: 'one' | 'three'): Promise<{ won: boolean; moves: number }> {
    const logic = new KlondikeLogic();
    const events: KlondikeEmitted[] = [];
    logic.on$('won').subscribe((e) => events.push(e));
    logic.start({ mode, seed });
    let draws = 0;
    for (let step = 0; step < 1500; step++) {
        const ctx = logic.snapshot!.context;
        if (won(ctx.table)) break;
        if (finishable(ctx.table)) {
            logic.send({ type: 'FINISH' });
            continue;
        }
        const h = findHint(ctx.table);
        if (!h) break;
        if (h === 'draw') {
            // a whole pass through the stock without a move ends the game
            if (++draws > ctx.table.stock.length + ctx.table.waste.length + 2) break;
            logic.send({ type: 'DRAW' });
            continue;
        }
        draws = 0;
        logic.send({ type: 'MOVE', ...h });
    }
    const ctx = logic.snapshot!.context;
    const ok = won(ctx.table);
    const cards = [...ctx.table.stock, ...ctx.table.waste, ...ctx.table.foundations.flat(), ...ctx.table.tableau.flat()];
    if (cards.length !== 52 || new Set(cards.map((c) => c.id)).size !== 52) check(`seed ${seed}: 52 cards kept`, false);
    if (ok && (!events.length || !logic.snapshot!.hasTag('won'))) check(`seed ${seed}: won is announced`, false);
    logic.destroy();
    return { won: ok, moves: ctx.moves };
}

(async () => {
    for (const mode of ['one', 'three'] as const) {
        let wins = 0;
        const games = mode === 'one' ? 60 : 200;
        for (let seed = 1; seed <= games; seed++) if ((await play(seed * 7919, mode)).won) wins++;
        check(`bot (${mode}): some deals are won, none breaks a rule`, wins > 0, `${wins}/${games}`);
    }
    const logic = new KlondikeLogic();
    logic.start({ mode: 'one', seed: 5 });
    const first = logic.snapshot!.context.deal;
    logic.send({ type: 'NEW', mode: 'three', seed: 6 });
    check('NEW deals again with the new mode', logic.snapshot!.context.deal === first + 1 && logic.snapshot!.context.mode === 'three' && logic.snapshot!.context.table.stock.length === 24);
    logic.destroy();
    console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
    if (failures) process.exit(1);
})();
