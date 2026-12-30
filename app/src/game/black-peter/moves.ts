import { noneEmpty } from '../base/emptySeats';
import { SEATS, activeSeats, dealHands, loserOf, nextActive, randomIndex, removePairs, type Seat, HUMAN, shuffledDeck } from './rules';
import type { BlackPeterContext, BlackPeterEmitted, BlackPeterInput } from './types';

/** Every change as a pure function: context in → next context + announcements out. The machine decides WHEN. */
export interface Step {
    context: BlackPeterContext;
    events: BlackPeterEmitted[];
}

const BOT_DELAY = 900;
const SETTLE_DELAY = 800;

export function createContext(input: BlackPeterInput): BlackPeterContext {
    return {
        shuffle: input.shuffle ?? (() => shuffledDeck()),
        random: input.random ?? Math.random,
        empty: input.empty ?? noneEmpty(SEATS.length),
        hands: [[], [], [], []],
        discarded: [],
        turn: HUMAN,
        donor: null,
        loser: null,
        botDelay: input.botDelay ?? BOT_DELAY,
        settleDelay: input.settleDelay ?? SETTLE_DELAY,
    };
}

/** Deals a fresh game, lays down every starting pair and gives the turn to the first active player. */
export function deal(ctx: BlackPeterContext): Step {
    const events: BlackPeterEmitted[] = [];
    const dealt = dealHands(ctx.shuffle(), ctx.empty);
    events.push({ type: 'dealt', hands: dealt.map((h) => [...h]) });
    const discarded: BlackPeterContext['discarded'] = [];
    const hands = dealt.map((hand, seat) => {
        const { hand: left, pairs } = removePairs(hand);
        if (pairs.length) {
            const cards = pairs.flat();
            discarded.push(...cards);
            events.push({ type: 'pairsOut', seat: seat as Seat, cards });
        }
        return left;
    });
    const loser = loserOf(hands);
    const first = hands[HUMAN].length ? HUMAN : (nextActive(hands, HUMAN) ?? HUMAN);
    const next = { ...ctx, hands, discarded, turn: first, donor: null, loser };
    if (loser !== null) events.push({ type: 'gameOver', loser });
    return { context: withDonor(next), events };
}

/** The donor is the next seat with cards after the one to draw. */
function withDonor(ctx: BlackPeterContext): BlackPeterContext {
    return { ...ctx, donor: ctx.loser === null ? nextActive(ctx.hands, ctx.turn) : null };
}

/** Is `index` a position the current player may draw? */
export function canDraw(ctx: BlackPeterContext, index: number): boolean {
    return ctx.loser === null && ctx.donor !== null && Number.isInteger(index) && index >= 0 && index < ctx.hands[ctx.donor].length;
}

/** The current player draws the card at `index` of the donor's hand; a pair goes down; the turn passes. */
export function draw(ctx: BlackPeterContext, index: number): Step {
    if (!canDraw(ctx, index) || ctx.donor === null) return { context: ctx, events: [] };
    const from = ctx.donor;
    const to = ctx.turn;
    const hands = ctx.hands.map((h) => [...h]);
    const [card] = hands[from].splice(index, 1);
    hands[to].push(card);
    const events: BlackPeterEmitted[] = [{ type: 'drew', from, to, index, card }];
    const { hand, pairs } = removePairs(hands[to]);
    hands[to] = hand;
    const discarded = [...ctx.discarded];
    if (pairs.length) {
        const cards = pairs.flat();
        discarded.push(...cards);
        events.push({ type: 'pairsOut', seat: to, cards });
    }
    const loser = loserOf(hands);
    // the next active player after the one who drew (the empty ones are skipped)
    const turn = nextActive(hands, to) ?? to;
    if (loser !== null) events.push({ type: 'gameOver', loser });
    return { context: withDonor({ ...ctx, hands, discarded, turn, loser }), events };
}

/** A bot draws at random among the donor's positions. */
export function botDraw(ctx: BlackPeterContext): Step {
    if (ctx.donor === null) return { context: ctx, events: [] };
    return draw(ctx, randomIndex(ctx.hands[ctx.donor].length, ctx.random));
}

/** Cards in hands + laid down: always 25. */
export function totalCards(ctx: BlackPeterContext): number {
    return ctx.hands.reduce((sum, h) => sum + h.length, 0) + ctx.discarded.length;
}

export { activeSeats };
