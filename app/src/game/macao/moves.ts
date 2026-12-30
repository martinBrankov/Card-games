import type { CardData } from '../../components';
import { shuffle as shuffleCards } from '../../components';
import { chooseCard, chooseFor } from './bot';
import { DEFAULT_RULES, canPlay, deal, draw, fullDeck, pass, play, playable, seatAfter, type Choice, type MacaoRules, type Seat } from './rules';
import type { MacaoContext, MacaoEmitted } from './types';

/** The rules of a game of „Макао“ as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: MacaoContext;
    events: MacaoEmitted[];
}

export interface MacaoInput {
    rules?: Partial<MacaoRules>;
    shuffle?: (cards: CardData[]) => CardData[];
    /** Seats nobody has. */
    empty?: boolean[];
}

export function createContext(input: MacaoInput = {}): MacaoContext {
    const rules = { ...DEFAULT_RULES, ...input.rules };
    const shuffle = input.shuffle ?? ((cards: CardData[]) => shuffleCards(cards));
    return { rules, shuffle, round: 0, table: deal(shuffle(fullDeck()), rules.handSize, input.empty), wins: { south: 0, west: 0, north: 0, east: 0 } };
}

/** A new round: five cards each, the winner of the last one (or you) starts. */
export function startRound(ctx: MacaoContext): Step {
    const table = deal(ctx.shuffle(fullDeck()), ctx.rules.handSize, ctx.table.empty);
    table.turn = ctx.table.winner ?? 'south';
    return { context: { ...ctx, round: ctx.round + 1, table }, events: [{ type: 'dealt', round: ctx.round + 1 }] };
}

function won(ctx: MacaoContext, events: MacaoEmitted[]): Step {
    const seat = ctx.table.winner;
    if (!seat) return { context: ctx, events };
    const wins = { ...ctx.wins, [seat]: ctx.wins[seat] + 1 };
    return { context: { ...ctx, wins }, events: [...events, { type: 'won', seat, wins }] };
}

export function playCard(ctx: MacaoContext, seat: Seat, card: CardData, choice: Choice = {}): Step | null {
    if (seat !== ctx.table.turn || ctx.table.winner || !ctx.table.hands[seat].some((c) => c.rank === card.rank && c.suit === card.suit) || !canPlay(ctx.table, card)) return null;
    const table = play(ctx.table, card, choice);
    return won({ ...ctx, table }, [{ type: 'played', seat, card, choice, left: table.hands[seat].length }]);
}

export function drawCards(ctx: MacaoContext, seat: Seat): Step | null {
    if (seat !== ctx.table.turn || ctx.table.winner || ctx.table.drawn) return null;
    const { table, cards, stood } = draw(ctx.table, ctx.shuffle);
    return { context: { ...ctx, table }, events: [{ type: 'drew', seat, count: cards.length, stood, attack: ctx.table.attack }] };
}

export function passTurn(ctx: MacaoContext, seat: Seat): Step | null {
    if (seat !== ctx.table.turn || !ctx.table.drawn) return null;
    return { context: { ...ctx, table: pass(ctx.table) }, events: [{ type: 'passed', seat }] };
}

/** The bot on turn plays (with its choice for an ace or a jack), or draws; a drawn card that fits is played. */
export function botStep(ctx: MacaoContext): Step | null {
    const seat = ctx.table.turn;
    const hand = ctx.table.hands[seat];
    const card = chooseCard(hand, playable(ctx.table, seat), ctx.table.hands[seatAfter(seat, 1, ctx.table.empty)].length);
    if (card) return playCard(ctx, seat, card, chooseFor(hand, card));
    if (ctx.table.drawn) return passTurn(ctx, seat);
    return drawCards(ctx, seat);
}
