import type { CardData } from '../../components';
import { shuffle as shuffleCards } from '../../components';
import { DEFAULT_RULES, SIDES, fullDeck, other, strength, warNeeds, type Side, type WarRules } from './rules';
import type { Counts, WarContext, WarEmitted, WarResult } from './types';

/** The rules of War as pure functions: each returns a `Step` (new context + what to announce). */

export interface Step {
    context: WarContext;
    events: WarEmitted[];
}

export interface WarInput {
    rules?: Partial<WarRules>;
    shuffle?: () => CardData[];
    random?: () => number;
    /** Fixed decks (top card first), for tests. */
    queues?: Record<Side, CardData[]>;
}

const record = <T>(you: T, georgi: T): Record<Side, T> => ({ you, georgi });

export const countsOf = (ctx: WarContext): Counts => record(ctx.decks.you.length, ctx.decks.georgi.length);

export function createContext(input: WarInput = {}): WarContext {
    const random = input.random ?? Math.random;
    return {
        rules: { ...DEFAULT_RULES, ...input.rules },
        shuffle: input.shuffle ?? (() => shuffleCards(fullDeck(), random)),
        queues: input.queues ?? null,
        decks: record([], []),
        stake: [],
        downLeft: null,
        table: record(null, null),
        comparisons: 0,
        score: record(0, 0),
        wars: 0,
        verdict: 'none',
        winner: null,
        result: null,
    };
}

/** Clear everything and deal two closed 26-card decks (or the test queues). */
export function deal(ctx: WarContext): Step {
    const cards = ctx.queues ? null : ctx.shuffle();
    const decks = ctx.queues ? record([...ctx.queues.you], [...ctx.queues.georgi]) : record(cards!.slice(0, 26), cards!.slice(26, 52));
    const next: WarContext = { ...ctx, decks, stake: [], downLeft: null, table: record(null, null), comparisons: 0, score: record(0, 0), wars: 0, verdict: 'none', winner: 'you', result: null };
    return { context: next, events: [{ type: 'dealt', counts: countsOf(next) }] };
}

/** An odd stake means the leader has played and the other seat must answer. */
export function turnOf(ctx: WarContext): Side {
    // the deal names the leader: at a table of the server „you“ is whoever plays now
    const leader = ctx.winner ?? 'you';
    return ctx.stake.length % 2 ? other(leader) : leader;
}

/** One action plays exactly one card. Only a complete, face-up pair is compared. */
export function playOne(ctx: WarContext): Step {
    const side = turnOf(ctx);
    const [card, ...rest] = ctx.decks[side];
    if (!card || ctx.result) return { context: ctx, events: [] };
    const decks = { ...ctx.decks, [side]: rest };
    const stake = [...ctx.stake, card];
    const second = stake.length % 2 === 0;
    const faceDown = (ctx.downLeft ?? 0) > 0;
    const table = second ? { ...ctx.table } : record<CardData | null>(null, null);
    if (!faceDown) table[side] = card;
    const firstWarCard = ctx.verdict === 'tie';
    const next: WarContext = {
        ...ctx, decks, stake, table, verdict: 'none',
        wars: ctx.wars + (firstWarCard ? 1 : 0),
        downLeft: second && faceDown ? ctx.downLeft! - 1 : ctx.downLeft,
    };
    const counts = countsOf(next);
    const events: WarEmitted[] = [{ type: 'placed', side, card, faceDown, stake: stake.length, counts }];
    if (table.you && table.georgi) {
        next.comparisons++;
        const kind = ctx.downLeft === null ? 'turn' : 'war';
        events.push({
            type: 'revealed', kind, cards: { you: table.you, georgi: table.georgi },
            hidden: kind === 'war' ? ctx.rules.warDown : 0, stake: stake.length, comparisons: next.comparisons, counts,
        });
    }
    return { context: next, events };
}

function finish(ctx: WarContext, result: WarResult): Step {
    const next: WarContext = { ...ctx, verdict: 'over', result };
    return { context: next, events: [{ type: 'ended', result, counts: countsOf(next), stake: next.stake.length, comparisons: next.comparisons }] };
}

/** Compare the open cards: a win, a tie (war) or the end of the game (not enough cards for a war, or the limit). */
export function judge(ctx: WarContext): Step {
    const { you, georgi } = ctx.table;
    if (!you || !georgi) return { context: ctx, events: [] };
    const a = strength(you);
    const b = strength(georgi);
    if (a !== b) {
        const winner: Side = a > b ? 'you' : 'georgi';
        return { context: { ...ctx, verdict: 'win', winner }, events: [] };
    }
    const need = warNeeds(ctx.rules);
    const short = SIDES.filter((side) => ctx.decks[side].length < need);
    if (short.length === 2) return finish(ctx, { winner: null, reason: 'bothShort' });
    if (short.length === 1) return finish(ctx, { winner: other(short[0]), reason: 'shortage' });
    if (ctx.comparisons >= ctx.rules.limit) return finish(ctx, { winner: null, reason: 'limit' });
    const tied = { ...ctx, verdict: 'tie' as const, downLeft: ctx.rules.warDown };
    return { context: tied, events: [{ type: 'tie', stake: ctx.stake.length, rank: you.rank, comparisons: ctx.comparisons, counts: countsOf(tied) }] };
}

/** The winner takes the whole stake to the bottom of the deck, in the order it was played. Then the end checks. */
export function collect(ctx: WarContext): Step {
    const winner = ctx.winner!;
    const decks = record([...ctx.decks.you], [...ctx.decks.georgi]);
    decks[winner].push(...ctx.stake);
    const won = ctx.stake.length;
    const score = { ...ctx.score, [winner]: ctx.score[winner] + 1 };
    const next: WarContext = { ...ctx, decks, stake: [], downLeft: null, table: record(null, null), score, verdict: 'none' };
    const events: WarEmitted[] = [{ type: 'collected', winner, won, counts: countsOf(next), score, wars: next.wars, comparisons: next.comparisons }];
    // the rules' win comes before the limit
    const empty = SIDES.find((side) => decks[side].length === 0);
    if (empty) return append(finish(next, { winner: other(empty), reason: 'empty' }), events);
    if (next.comparisons >= next.rules.limit) return append(finish(next, { winner: null, reason: 'limit' }), events);
    return { context: next, events };
}

function append(step: Step, before: WarEmitted[]): Step {
    return { context: step.context, events: [...before, ...step.events] };
}
