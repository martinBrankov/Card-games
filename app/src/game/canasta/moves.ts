import { shuffle as shuffleCards } from '../../components';
import { playTurn, wantsPile } from './bot';
import { DEFAULT_RULES, SEATS, addToMeld, deal, discard, drawStock, isCanasta, minimumMeld, newMeld, other, scoreSeat, takePile, twoDecks, type CanastaRules, type CCard, type Rank, type Seat, type SeatScore, type Table } from './rules';
import type { CanastaContext, CanastaEmitted } from './types';

/** The rules of a game of „Канаста“ as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: CanastaContext;
    events: CanastaEmitted[];
}

export interface CanastaInput {
    rules?: Partial<CanastaRules>;
    shuffle?: (cards: CCard[]) => CCard[];
}

export function createContext(input: CanastaInput = {}): CanastaContext {
    const rules = { ...DEFAULT_RULES, ...input.rules };
    const shuffle = input.shuffle ?? ((cards: CCard[]) => shuffleCards(cards));
    return { rules, shuffle, handNumber: 0, table: deal(shuffle(twoDecks()), rules.handSize, 'georgi'), totals: { you: 0, georgi: 0 }, last: null, winner: null };
}

export function resetGame(ctx: CanastaContext): Step {
    return { context: { ...ctx, handNumber: 0, totals: { you: 0, georgi: 0 }, last: null, winner: null }, events: [{ type: 'newGame' }] };
}

/** A new hand: 15 each; the first turn alternates (you start the first hand). */
export function startHand(ctx: CanastaContext): Step {
    const first: Seat = ctx.handNumber % 2 === 0 ? 'you' : 'georgi';
    const table = deal(ctx.shuffle(twoDecks()), ctx.rules.handSize, first);
    return { context: { ...ctx, handNumber: ctx.handNumber + 1, table, last: null }, events: [{ type: 'dealt', handNumber: ctx.handNumber + 1 }] };
}

/** The first meld's minimum for the seat on turn. */
export const minimumFor = (ctx: CanastaContext, seat: Seat = ctx.table.turn) => minimumMeld(ctx.totals[seat]);

/** Whether MELD with these cards would be taken now (the game enables its button from this). */
export const canMeld = (ctx: CanastaContext, ids: string[]) => ids.length >= 3 && newMeld(ctx.table, ids, minimumFor(ctx)) !== null;
/** Whether ADD of these cards to the meld of `rank` would be taken now. */
export const canAdd = (ctx: CanastaContext, rank: Rank, ids: string[]) => ids.length > 0 && addToMeld(ctx.table, rank, ids) !== null;
/** Whether DISCARD of this card would be taken now. */
export const canThrow = (ctx: CanastaContext, id: string) => discard(ctx.table, id) !== null;

const set = (ctx: CanastaContext, table: Table, events: CanastaEmitted[]): Step => ({ context: { ...ctx, table }, events });
const refused = (ctx: CanastaContext): Step => ({ context: ctx, events: [{ type: 'refused' }] });

export function drawFromStock(ctx: CanastaContext): Step {
    const seat = ctx.table.turn;
    const before = ctx.table.hands[seat].length;
    const table = drawStock(ctx.table);
    return set(ctx, table, [{ type: 'drew', seat, pile: false, count: table.hands[seat].length - before }]);
}

export function takeThePile(ctx: CanastaContext): Step {
    const seat = ctx.table.turn;
    const table = takePile(ctx.table, minimumFor(ctx));
    if (!table) return refused(ctx);
    return set(ctx, table, [{ type: 'drew', seat, pile: true, count: ctx.table.pile.length }]);
}

export function meld(ctx: CanastaContext, ids: string[]): Step {
    const seat = ctx.table.turn;
    const table = newMeld(ctx.table, ids, minimumFor(ctx));
    if (!table) return refused(ctx);
    const m = table.melds[seat][table.melds[seat].length - 1];
    return set(ctx, table, [{ type: 'melded', seat, rank: m.rank, canasta: isCanasta(m) }]);
}

export function add(ctx: CanastaContext, rank: Rank, ids: string[]): Step {
    const seat = ctx.table.turn;
    const table = addToMeld(ctx.table, rank, ids);
    if (!table) return refused(ctx);
    const m = table.melds[seat].find((x) => x.rank === rank)!;
    return set(ctx, table, [{ type: 'melded', seat, rank, canasta: isCanasta(m) }]);
}

export function throwCard(ctx: CanastaContext, id: string): Step {
    const seat = ctx.table.turn;
    const card = ctx.table.hands[seat].find((c) => c.id === id);
    const table = discard(ctx.table, id);
    if (!table || !card) return refused(ctx);
    return set(ctx, table, [{ type: 'discarded', seat, card }]);
}

/** Георги draws (the pile when it pays), and on his next step melds and throws. */
export function botDraw(ctx: CanastaContext): Step {
    return wantsPile(ctx.table, minimumFor(ctx)) ? takeThePile(ctx) : drawFromStock(ctx);
}

export function botPlay(ctx: CanastaContext): Step {
    const seat = ctx.table.turn;
    const before = ctx.table;
    const table = playTurn(before, minimumFor(ctx));
    const events: CanastaEmitted[] = [];
    for (const m of table.melds[seat]) {
        const old = before.melds[seat].find((x) => x.rank === m.rank);
        if (!old || old.cards.length !== m.cards.length) events.push({ type: 'melded', seat, rank: m.rank, canasta: isCanasta(m) && !(old && isCanasta(old)) });
    }
    const thrown = table.pile.length > before.pile.length ? table.pile[table.pile.length - 1] : null;
    if (thrown) events.push({ type: 'discarded', seat, card: thrown });
    return set(ctx, table, events);
}

/** The hand's points for both; the game may be over (the higher at the target). */
export function scoreHand(ctx: CanastaContext): Step {
    const scores = {} as Record<Seat, SeatScore>;
    const totals = { ...ctx.totals };
    for (const seat of SEATS) {
        scores[seat] = scoreSeat(ctx.table, seat, ctx.rules);
        totals[seat] += scores[seat].total;
    }
    const over = SEATS.some((s) => totals[s] >= ctx.rules.target) && totals.you !== totals.georgi;
    const winner = over ? (totals.you > totals.georgi ? 'you' : 'georgi') : null;
    const events: CanastaEmitted[] = [{ type: 'handScored', scores, totals, out: ctx.table.out }];
    if (winner) events.push({ type: 'gameOver', winner, totals });
    return { context: { ...ctx, totals, last: scores, winner }, events };
}

export { other };
