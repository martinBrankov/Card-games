/** „Паяк“ logic: the deal, runs, moves, deals from the stock, runs taken off, tap targets, hints, undo, whole games by a bot. Run with `node tools/check/logic.mjs spider`. */
import { SpiderLogic } from '../../../src/game/spider/SpiderLogic';
import { auto, createContext, dealCards, move, undo } from '../../../src/game/spider/moves';
import { RUNS, applyMove, bestTarget, canDeal, canMove, cardsFor, deal, dealRow, hint, hintMoves, movable, won, type SCard, type SuitCount, type Table } from '../../../src/game/spider/rules';
import type { SpiderContext, SpiderEmitted } from '../../../src/game/spider/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
let serial = 0;
const card = (code: string, up = true): SCard => {
    const rank = { A: 1, J: 11, Q: 12, K: 13 }[code.slice(0, -1)] ?? Number(code.slice(0, -1));
    return { id: `x${serial++}:${code}`, rank, suit: code.slice(-1) as SCard['suit'], up };
};
const empty = (): Table => ({ stock: [], columns: Array.from({ length: 10 }, () => []), done: [] });
const run = (suit: string, from = 13, to = 1) => Array.from({ length: from - to + 1 }, (_, i) => card(`${['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][from - i]}${suit}`));

// ---- the deal
for (const suits of [1, 2, 4] as SuitCount[]) {
    const all = cardsFor(suits);
    const bySuit = new Map<string, number>();
    for (const c of all) bySuit.set(c.suit, (bySuit.get(c.suit) ?? 0) + 1);
    check(`${suits} suit(s): 104 cards, ${suits} suits of ${104 / suits}, unique ids`, all.length === 104 && bySuit.size === suits && [...bySuit.values()].every((n) => n === 104 / suits) && new Set(all.map((c) => c.id)).size === 104);
}
{
    const t = deal(11, 2);
    check('columns of 6, 6, 6, 6, 5 … 5, only their last card up', t.columns.every((c, i) => c.length === (i < 4 ? 6 : 5) && c.every((x, j) => x.up === (j === c.length - 1))));
    check('50 in the stock, face down', t.stock.length === 50 && t.stock.every((c) => !c.up));
    check('the same seed, the same deal', JSON.stringify(deal(11, 2)) === JSON.stringify(t) && JSON.stringify(deal(12, 2)) !== JSON.stringify(t));
}

// ---- moves
{
    const t = empty();
    t.columns[0] = [card('9H', false), card('8S'), card('7S'), card('6S')];
    t.columns[1] = [card('9D')];
    t.columns[2] = [card('8H'), card('7S')];
    check('a run of one suit moves together', movable(t, 0, 1)?.length === 3);
    check('mixed suits do not move together', movable(t, 2, 0) === null && movable(t, 2, 1)?.length === 1);
    check('any suit one higher takes it', canMove(t, { from: 0, index: 1, to: 1 }));
    check('not two higher, not onto a face-down card', !canMove(t, { from: 0, index: 2, to: 1 }) && !canMove({ ...t, columns: [[card('9H', false)], [card('8S')], ...t.columns.slice(2)] }, { from: 1, index: 0, to: 0 }));
    check('an empty column takes anything', canMove(t, { from: 0, index: 2, to: 5 }));
    const r = applyMove(t, { from: 0, index: 1, to: 1 });
    check('the card under it turns up', r.flipped === 1 && r.table.columns[0][0].up && r.table.columns[1].length === 4);
    check('the input is unchanged', t.columns[0].length === 4 && !t.columns[0][0].up);
}

// ---- a full run leaves
{
    const t = empty();
    t.columns[0] = [card('5D', false), ...run('S', 13, 2)];
    t.columns[1] = [card('AS')];
    const r = applyMove(t, { from: 1, index: 0, to: 0 });
    check('K → A of one suit leaves the table, the card under it turns up', r.runs === 1 && r.table.done.length === 1 && r.table.columns[0].length === 1 && r.table.columns[0][0].up);
    const mixed = empty();
    mixed.columns[0] = [...run('S', 13, 2)];
    mixed.columns[1] = [card('AH')];
    check('K → A of mixed suits stays', applyMove(mixed, { from: 1, index: 0, to: 0 }).runs === 0);
}

// ---- deals from the stock
{
    const t = deal(3, 1);
    const r = dealRow(t);
    check('a deal puts one face-up card on every column', r.table.stock.length === 40 && r.table.columns.every((c, i) => c.length === t.columns[i].length + 1 && c[c.length - 1].up));
    const hole = { ...t, columns: [[], ...t.columns.slice(1)] };
    check('no deal while a column is empty', !canDeal(hole) && canDeal(t));
    const ctx: SpiderContext = { ...createContext({ seed: 3 }), table: hole };
    const step = dealCards(ctx);
    check('DEAL with an empty column is refused (fill it first)', step.events[0].type === 'noDeal' && (step.events[0] as { empty: boolean }).empty && step.context === ctx);
}

// ---- taps, hints, undo, points
{
    const t = empty();
    t.columns[0] = [card('9H', false), card('8S')];
    t.columns[1] = [card('9D')];
    t.columns[2] = [card('9S')];
    t.columns[3] = [card('KC')];
    check('a tapped 8♠ goes onto 9♠ (its suit) before 9♦', bestTarget(t, 0, 1) === 2);
    check('a card alone in its column does not move to an empty one', bestTarget(t, 3, 0) === null);
    const h = hint(t);
    check('the hint: a move that turns a card up', typeof h === 'object' && h !== null && h.from === 0 && h.index === 1);
    const ctx: SpiderContext = { ...createContext({ seed: 1 }), table: t };
    const step = auto(ctx, 0, 1);
    check('AUTO moves it, costs a point', step.context.table.columns[2].length === 2 && step.context.score === 499 && step.context.moves === 1);
    check('UNDO puts it back', JSON.stringify(undo(step.context).context.table) === JSON.stringify(t) && undo(step.context).context.score === 500);
    check('a wrong move is refused and changes nothing', move(ctx, { from: 1, index: 0, to: 3 }).context === ctx);
    const done = empty();
    done.columns[0] = run('S', 13, 2);
    done.columns[1] = [card('AS')];
    const full = move({ ...ctx, table: done }, { from: 1, index: 0, to: 0 });
    check('a run taken off: +100', full.context.score === 599 && full.events.some((e) => e.type === 'moved' && e.runs === 1));
}

// ---- whole games by a bot (greedy, through the machine)
function play(seed: number, suits: SuitCount): { won: boolean; runs: number } {
    const logic = new SpiderLogic();
    const wins: SpiderEmitted[] = [];
    logic.on$('won').subscribe((e) => wins.push(e));
    logic.start({ suits, seed });
    // the best move whose position was not seen yet (no going back and forth), else deal, else stop
    const seen = new Set<string>();
    const keyOf = (t: Table) => JSON.stringify(t.columns.map((c) => c.map((x) => x.rank + x.suit + (x.up ? '' : '~'))));
    for (let step = 0; step < 3000; step++) {
        const ctx = logic.snapshot!.context;
        if (won(ctx.table)) break;
        seen.add(keyOf(ctx.table));
        const h = hint(ctx.table);
        const fresh = [...(h && h !== 'deal' ? [h] : []), ...hintMoves(ctx.table)].find((m) => !seen.has(keyOf(applyMove(ctx.table, m).table)));
        const good = fresh && (h === fresh || h !== 'deal');
        if (good && fresh) logic.send({ type: 'MOVE', ...fresh });
        else if (canDeal(ctx.table)) logic.send({ type: 'DEAL' });
        else if (h && h !== 'deal' && !seen.has(keyOf(applyMove(ctx.table, h).table))) logic.send({ type: 'MOVE', ...h });
        else break;
    }
    const ctx = logic.snapshot!.context;
    const cards = [...ctx.table.stock, ...ctx.table.columns.flat(), ...ctx.table.done.flat()];
    if (cards.length !== 104 || new Set(cards.map((c) => c.id)).size !== 104) check(`seed ${seed}: 104 cards kept`, false);
    if (won(ctx.table) && !wins.length) check(`seed ${seed}: won is announced`, false);
    logic.destroy();
    return { won: won(ctx.table), runs: ctx.table.done.length };
}

for (const suits of [1, 2, 4] as SuitCount[]) {
    let winsCount = 0;
    let runs = 0;
    const games = 40;
    for (let seed = 1; seed <= games; seed++) {
        const r = play(seed * 104729, suits);
        if (r.won) winsCount++;
        runs += r.runs;
    }
    check(`bot (${suits} suit${suits > 1 ? 's' : ''}): plays by the rules${suits === 1 ? ', takes runs off' : ''}`, suits > 1 || runs > 0, `${winsCount}/${games} won, ${(runs / games).toFixed(1)} runs a game of ${RUNS}`);
}
{
    const logic = new SpiderLogic();
    logic.start({ suits: 1, seed: 5 });
    const first = logic.snapshot!.context.deal;
    logic.send({ type: 'NEW', suits: 4, seed: 6 });
    check('NEW deals again with the new suits', logic.snapshot!.context.deal === first + 1 && logic.snapshot!.context.suits === 4 && logic.snapshot!.context.table.stock.length === 50);
    logic.destroy();
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
