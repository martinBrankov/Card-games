import type { CardData } from '../../components';
import { chooseCall, chooseCard } from './bot';
import { findDeclarations, type Declaration } from './declarations';
import {
    BIDS,
    SEATS,
    TEAMS,
    bidRank,
    isBelotCard,
    isBid,
    legalCards,
    newBelotDeck,
    nextSeat,
    sameCard,
    seatsFrom,
    teamOf,
    trickPoints,
    winningPlay,
    without,
    type Call,
    type Seat,
    type Team,
} from './rules';
import { scoreHand } from './scoring';
import type { BelotContext, BelotEmitted, BelotRules, DealStep } from './types';

/**
 * Every change to a Belot game as a pure function: context in → next context + announcements out.
 * The state machine decides WHEN they happen; these decide WHAT happens.
 */
export interface Step {
    context: BelotContext;
    events: BelotEmitted[];
}

export interface BelotInput {
    rules?: Partial<BelotRules>;
    /** Makes a shuffled 32-card deck. Tests pass a stacked one. */
    shuffle?: () => CardData[];
}

export const DEFAULT_BELOT_RULES: BelotRules = {
    target: 151,
    lastTrickBonus: 10,
    capotBonus: 90,
    belotPoints: 20,
    dealDelay: 70,
    botDelay: 750,
    trickDelay: 950,
    redealDelay: 1400,
};

/** First the dealer deals 3 to everyone, then 2; after the bidding, 3 more. */
const FIRST_PACKETS = [3, 2];
const LAST_PACKET = 3;
const HAND_SIZE = 8;

const perSeat = <T>(value: () => T): Record<Seat, T> => ({ south: value(), east: value(), north: value(), west: value() });
const perTeam = <T>(value: () => T): Record<Team, T> => ({ us: value(), them: value() });

export function createContext(input: BelotInput): BelotContext {
    return {
        rules: { ...DEFAULT_BELOT_RULES, ...input.rules },
        shuffle: input.shuffle ?? (() => newBelotDeck()),
        dealer: 'west',
        dealQueue: [],
        stock: [],
        hands: perSeat(() => []),
        calls: [],
        contract: null,
        passes: 0,
        turn: 'south',
        trick: [],
        won: perTeam(() => []),
        tricks: perTeam(() => 0),
        lastTrickWinner: null,
        declarations: perSeat(() => []),
        belots: [],
        hanging: 0,
        score: null,
        matchPoints: perTeam(() => 0),
    };
}

// ---------------------------------------------------------------- reading the context

/** The player after the dealer bids first and leads the first trick. */
export function firstSeat(ctx: BelotContext): Seat {
    return nextSeat(ctx.dealer);
}

export function legalCalls(ctx: BelotContext, seat: Seat): Call[] {
    if (ctx.turn !== seat) return [];
    const contract = ctx.contract;
    const higher = BIDS.filter((bid) => !contract || bidRank(bid) > bidRank(contract.bid));
    const calls: Call[] = ['PASS', ...higher];
    if (contract && teamOf(contract.bidder) !== teamOf(seat) && contract.multiplier === 1) calls.push('DOUBLE');
    if (contract && teamOf(contract.bidder) === teamOf(seat) && contract.multiplier === 2) calls.push('REDOUBLE');
    return calls;
}

export function playableCards(ctx: BelotContext, seat: Seat): CardData[] {
    if (ctx.turn !== seat || !ctx.contract) return [];
    return legalCards(ctx.hands[seat], ctx.trick, ctx.contract, seat);
}

export function canPlay(ctx: BelotContext, seat: Seat, card: CardData): boolean {
    return playableCards(ctx, seat).some((c) => sameCard(c, card));
}

export function everyonePassed(ctx: BelotContext): boolean {
    return !ctx.contract && ctx.passes >= SEATS.length;
}

export function biddingOver(ctx: BelotContext): boolean {
    return ctx.contract !== null && ctx.passes >= SEATS.length - 1;
}

export function handsEmpty(ctx: BelotContext): boolean {
    return SEATS.every((seat) => ctx.hands[seat].length === 0);
}

/**
 * A team wins the game when it reaches the target (151) ahead of the other. Equal at or over the
 * target: one more hand. A hand that ended in capot never ends the game: one more hand.
 */
export function matchWinner(ctx: BelotContext): Team | null {
    const { us, them } = ctx.matchPoints;
    if (Math.max(us, them) < ctx.rules.target || us === them) return null;
    if (ctx.score?.capot) return null;
    return us > them ? 'us' : 'them';
}

// ---------------------------------------------------------------- dealing

/** Shuffle and deal the first 5 cards each (shown card by card through `dealNext`). */
export function startHand(ctx: BelotContext): Step {
    const deck = ctx.shuffle();
    const stock = [...deck];
    const hands = perSeat((): CardData[] => []);
    const dealQueue = dealPackets(stock, hands, seatsFrom(firstSeat(ctx)), FIRST_PACKETS);
    return {
        context: {
            ...ctx,
            stock,
            hands,
            dealQueue,
            calls: [],
            contract: null,
            passes: 0,
            turn: firstSeat(ctx),
            trick: [],
            won: perTeam(() => []),
            tricks: perTeam(() => 0),
            lastTrickWinner: null,
            declarations: perSeat(() => []),
            belots: [],
            score: null,
        },
        events: [{ type: 'shuffled', deck }],
    };
}

/** After the bidding: 3 more cards each; the first seat leads. */
export function dealRest(ctx: BelotContext): Step {
    const stock = [...ctx.stock];
    const hands = { ...ctx.hands };
    for (const seat of SEATS) hands[seat] = [...hands[seat]];
    const dealQueue = dealPackets(stock, hands, seatsFrom(firstSeat(ctx)), [LAST_PACKET]);
    return {
        context: { ...ctx, stock, hands, dealQueue, turn: firstSeat(ctx) },
        events: ctx.contract ? [{ type: 'contractSet', contract: ctx.contract }] : [],
    };
}

function dealPackets(stock: CardData[], hands: Record<Seat, CardData[]>, order: Seat[], packets: number[]): DealStep[] {
    const queue: DealStep[] = [];
    for (const size of packets) {
        for (const seat of order) {
            for (let i = 0; i < size; i++) {
                const card = stock.pop()!;
                hands[seat].push(card);
                queue.push({ to: seat, card });
            }
        }
    }
    return queue;
}

export function dealNext(ctx: BelotContext): Step {
    const [step, ...rest] = ctx.dealQueue;
    if (!step) return { context: ctx, events: [] };
    return { context: { ...ctx, dealQueue: rest }, events: [{ type: 'cardDealt', to: step.to, card: step.card }] };
}

/** Nobody bid: the cards go back and the next player deals. */
export function passTheDeal(ctx: BelotContext): Step {
    return {
        context: { ...ctx, dealer: nextSeat(ctx.dealer), hands: perSeat(() => []), stock: [], dealQueue: [] },
        events: [{ type: 'allPassed' }, { type: 'tableCleared' }],
    };
}

// ---------------------------------------------------------------- bidding

export function makeCall(ctx: BelotContext, seat: Seat, call: Call): Step {
    let { contract, passes } = ctx;
    if (isBid(call)) {
        contract = { bid: call, bidder: seat, multiplier: 1 };
        passes = 0;
    } else if (call === 'DOUBLE' && contract) {
        contract = { ...contract, multiplier: 2 };
        passes = 0;
    } else if (call === 'REDOUBLE' && contract) {
        contract = { ...contract, multiplier: 4 };
        passes = 0;
    } else passes += 1;

    return {
        context: { ...ctx, contract, passes, calls: [...ctx.calls, { seat, call }], turn: nextSeat(seat) },
        events: [{ type: 'called', seat, call }],
    };
}

export function botCall(ctx: BelotContext): Step {
    const seat = ctx.turn;
    const call = chooseCall({ seat, hand: ctx.hands[seat], contract: ctx.contract, legal: legalCalls(ctx, seat) });
    return makeCall(ctx, seat, call);
}

// ---------------------------------------------------------------- playing

/** Everyone's announcements, kept until each player plays a first card (none in No trumps). */
export function findAllDeclarations(ctx: BelotContext): Step {
    const noTrumps = ctx.contract?.bid === 'NT';
    const declarations = perSeat((): Declaration[] => []);
    if (!noTrumps) for (const seat of SEATS) declarations[seat] = findDeclarations(ctx.hands[seat]);
    return { context: { ...ctx, declarations }, events: [] };
}

export function playCard(ctx: BelotContext, seat: Seat, card: CardData): Step {
    const contract = ctx.contract!;
    const hand = ctx.hands[seat];
    const events: BelotEmitted[] = [];

    const firstCard = hand.length === HAND_SIZE;
    if (firstCard && ctx.declarations[seat].length) events.push({ type: 'declared', seat, declarations: ctx.declarations[seat] });
    const belot = isBelotCard(hand, card, ctx.trick, contract);
    if (belot) events.push({ type: 'belot', seat, suit: card.suit });
    events.push({ type: 'cardPlayed', seat, card });

    return {
        context: {
            ...ctx,
            hands: { ...ctx.hands, [seat]: without(hand, card) },
            trick: [...ctx.trick, { seat, card }],
            belots: belot ? [...ctx.belots, seat] : ctx.belots,
            turn: nextSeat(seat),
        },
        events,
    };
}

export function botPlay(ctx: BelotContext): Step {
    const seat = ctx.turn;
    const played = [...ctx.won.us, ...ctx.won.them, ...ctx.trick.map((p) => p.card)];
    const card = chooseCard({ seat, hand: ctx.hands[seat], legal: playableCards(ctx, seat), trick: ctx.trick, contract: ctx.contract!, played });
    return playCard(ctx, seat, card);
}

/** The trick goes to the team of the winning card; its winner leads next. */
export function takeTrick(ctx: BelotContext): Step {
    const contract = ctx.contract!;
    const winner = winningPlay(ctx.trick, contract).seat;
    const team = teamOf(winner);
    const cards = ctx.trick.map((p) => p.card);
    const last = handsEmpty(ctx);
    const points = trickPoints(cards, contract) + (last ? ctx.rules.lastTrickBonus : 0);
    return {
        context: {
            ...ctx,
            won: { ...ctx.won, [team]: [...ctx.won[team], ...cards] },
            tricks: { ...ctx.tricks, [team]: ctx.tricks[team] + 1 },
            lastTrickWinner: winner,
            trick: [],
            turn: winner,
        },
        events: [{ type: 'trickTaken', winner, team, cards, points, last }],
    };
}

// ---------------------------------------------------------------- hand end

export function finishHand(ctx: BelotContext): Step {
    const score = scoreHand(
        {
            contract: ctx.contract!,
            won: ctx.won,
            tricks: ctx.tricks,
            lastTrick: teamOf(ctx.lastTrickWinner ?? firstSeat(ctx)),
            declarations: ctx.declarations,
            belots: ctx.belots,
            hangingIn: ctx.hanging,
        },
        ctx.rules,
    );
    const matchPoints = perTeam(() => 0);
    for (const team of TEAMS) matchPoints[team] = ctx.matchPoints[team] + score.gamePoints[team];
    return {
        context: { ...ctx, score, matchPoints, hanging: score.hangingOut },
        events: [{ type: 'handEnded', score, matchPoints }],
    };
}

export function announceMatch(ctx: BelotContext): Step {
    const winner = matchWinner(ctx);
    return { context: ctx, events: winner ? [{ type: 'matchEnded', winner, matchPoints: ctx.matchPoints }] : [] };
}

/** Empty the table; the deal passes to the next player. */
export function clearTable(ctx: BelotContext): Step {
    return {
        context: { ...ctx, dealer: nextSeat(ctx.dealer), hands: perSeat(() => []), trick: [], contract: null, score: null, stock: [], dealQueue: [] },
        events: [{ type: 'tableCleared' }],
    };
}

export function resetMatch(ctx: BelotContext): BelotContext {
    return { ...ctx, matchPoints: perTeam(() => 0), hanging: 0, dealer: 'west' };
}

