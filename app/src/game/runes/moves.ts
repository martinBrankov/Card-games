import { noneEmpty } from '../base/emptySeats';
import { DECK_SIZE, HAND_SIZE, HUMAN, SEATS, firstNormal, isNormal, matches, newDeck, nextSeat, shuffleCards } from './rules';
import type { RuneCard, RuneSeat, RunesContext, RunesEmitted, RunesInput } from './types';

/** Every change as a pure function: context in → next context + announcements out. The machine decides WHEN. */
export interface Step {
    context: RunesContext;
    events: RunesEmitted[];
}

const BOT_DELAY = 900;
const unchanged = (context: RunesContext): Step => ({ context, events: [] });

export function createContext(input: RunesInput = {}): RunesContext {
    return {
        random: input.random ?? Math.random,
        stacked: input.stacked ?? null,
        empty: input.empty ?? noneEmpty(SEATS.length),
        hands: [[], [], [], []],
        drawPile: [],
        discard: [],
        turn: HUMAN,
        seal: null,
        echo: null,
        passes: 0,
        winner: null,
        tie: false,
        round: 0,
        botDelay: input.botDelay ?? BOT_DELAY,
    };
}

/** Is the round over (a winner or a tie)? */
export function isOver(ctx: RunesContext): boolean {
    return ctx.winner !== null || ctx.tie;
}

export function topCard(ctx: RunesContext): RuneCard | null {
    return ctx.discard[ctx.discard.length - 1] ?? null;
}

/**
 * A fresh round: 5 cards each (you first, in blocks), then the first normal card of the rest is turned up.
 * Special cards met on the way go back into the draw pile, which is then shuffled. You start.
 */
export function deal(ctx: RunesContext): Step {
    const deck = ctx.stacked ? ctx.stacked() : shuffleCards(newDeck(), ctx.random);
    const rest = [...deck];
    const hands = SEATS.map((seat) => (ctx.empty[seat] ? [] : rest.splice(0, HAND_SIZE)));
    const at = firstNormal(rest);
    const top = rest[at];
    const setAside = rest.slice(0, at);
    const remaining = rest.slice(at + 1);
    const drawPile = setAside.length ? shuffleCards([...remaining, ...setAside], ctx.random) : remaining;
    const round = ctx.round + 1;
    const context: RunesContext = { ...ctx, hands, drawPile, discard: [top], turn: HUMAN, seal: null, echo: null, passes: 0, winner: null, tie: false, round };
    return { context, events: [{ type: 'dealt', hands: hands.map((h) => [...h]), top, drawCount: drawPile.length, round }] };
}

/** Ids of the cards `seat` may play now (empty when it is not their move). */
export function legalIds(ctx: RunesContext, seat: RuneSeat): string[] {
    const top = topCard(ctx);
    if (isOver(ctx) || seat !== ctx.turn || !top) return [];
    return ctx.hands[seat].filter((card) => matches(card, top, ctx.seal, ctx.echo)).map((card) => card.id);
}

/** „Тегли“: only on your move, outside an „Ехо“ bonus, and only when no card fits. */
export function canDraw(ctx: RunesContext, seat: RuneSeat): boolean {
    return !isOver(ctx) && seat === ctx.turn && ctx.echo === null && legalIds(ctx, seat).length === 0;
}

/** „Край на хода“: only during your own „Ехо“ bonus. */
export function canEndTurn(ctx: RunesContext, seat: RuneSeat): boolean {
    return !isOver(ctx) && seat === ctx.turn && ctx.echo !== null;
}

/** `seat` plays the card `id`. Anything not allowed (wrong seat, card, phase) changes nothing. */
export function play(ctx: RunesContext, seat: RuneSeat, id: string): Step {
    if (!legalIds(ctx, seat).includes(id)) return unchanged(ctx);
    const hands = ctx.hands.map((h) => [...h]);
    const index = hands[seat].findIndex((card) => card.id === id);
    const [card] = hands[seat].splice(index, 1);
    const bonus = ctx.echo !== null;
    const base: RunesContext = { ...ctx, hands, discard: [...ctx.discard, card], passes: 0, seal: null, echo: null };
    const events: RunesEmitted[] = [{ type: 'played', seat, card, bonus }];
    if (hands[seat].length === 0) {
        events.push({ type: 'roundOver', winner: seat });
        return { context: { ...base, winner: seat }, events };
    }
    if (!bonus && card.symbol === 'echo' && hands[seat].some((c) => isNormal(c) && c.color === card.color)) {
        return { context: { ...base, echo: card.color }, events };
    }
    const seal = !bonus && card.symbol === 'seal' ? card.color : null;
    return { context: { ...base, seal, turn: nextSeat(seat, ctx.empty) }, events };
}

/**
 * `seat` draws one card and the turn passes. An empty draw pile is refilled from the played cards
 * (shuffled; the top card stays). With nothing to draw at all the player skips; a skip of everybody in a row = tie.
 */
export function draw(ctx: RunesContext, seat: RuneSeat): Step {
    if (!canDraw(ctx, seat)) return unchanged(ctx);
    const events: RunesEmitted[] = [];
    let { drawPile, discard } = ctx;
    if (drawPile.length === 0 && discard.length > 1) {
        drawPile = shuffleCards(discard.slice(0, -1), ctx.random);
        discard = discard.slice(-1);
        events.push({ type: 'reshuffled', count: drawPile.length });
    }
    const turn = nextSeat(seat, ctx.empty);
    if (drawPile.length === 0) {
        const passes = ctx.passes + 1;
        const tie = passes >= SEATS.filter((s) => !ctx.empty[s]).length;
        events.push({ type: 'skipped', seat });
        if (tie) events.push({ type: 'roundOver', winner: null });
        return { context: { ...ctx, drawPile, discard, passes, tie, seal: null, turn: tie ? seat : turn }, events };
    }
    const [card, ...rest] = drawPile;
    const hands = ctx.hands.map((h, s) => (s === seat ? [...h, card] : h));
    events.push({ type: 'drew', seat, card });
    return { context: { ...ctx, hands, drawPile: rest, discard, passes: 0, seal: null, turn }, events };
}

/** Ends an „Ехо“ bonus without adding a card. */
export function endTurn(ctx: RunesContext, seat: RuneSeat): Step {
    if (!canEndTurn(ctx, seat)) return unchanged(ctx);
    return { context: { ...ctx, echo: null, turn: nextSeat(seat, ctx.empty) }, events: [{ type: 'echoEnded', seat }] };
}

/**
 * A bot's move: it looks only at its own hand and the table. The first allowed card in hand order;
 * during its „Ехо“ bonus the first fitting card (or the end of the turn); otherwise it draws.
 */
export function botMove(ctx: RunesContext): Step {
    const seat = ctx.turn;
    if (isOver(ctx) || seat === HUMAN) return unchanged(ctx);
    const [first] = legalIds(ctx, seat);
    if (first) return play(ctx, seat, first);
    return ctx.echo ? endTurn(ctx, seat) : draw(ctx, seat);
}

/** Every card id at the table (hands, draw pile, played) – always the 40 unique ones. */
export function allIds(ctx: RunesContext): string[] {
    return [...ctx.hands.flat(), ...ctx.drawPile, ...ctx.discard].map((card) => card.id);
}

export { DECK_SIZE };
