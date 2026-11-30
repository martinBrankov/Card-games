import type { CardData } from '../../components';
import { chooseCard, shouldClose, type BotView } from './bot';
import {
    DEFAULT_SANTASE_RULES,
    SIDES,
    gamePointsFor,
    isMarriageCard,
    legalCards,
    marriagePoints,
    newSantaseDeck,
    other,
    sameCard,
    trickPoints,
    trickWinner,
    without,
    type SantaseRules,
    type Side,
} from './rules';
import type { DealStep, HandResult, SantaseContext, SantaseEmitted } from './types';

/**
 * Every change to a Santase game as a pure function: context in → next context + announcements out.
 * The state machine decides WHEN they happen; these decide WHAT happens.
 */
export interface Step {
    context: SantaseContext;
    events: SantaseEmitted[];
}

const FIRST_PACKET = 3;

export interface SantaseInput {
    rules?: Partial<SantaseRules>;
    /** Makes a shuffled 24-card deck. Tests pass a stacked one. */
    shuffle?: () => CardData[];
}

const perSide = <T>(value: () => T): Record<Side, T> => ({ player: value(), bot: value() });

export function createContext(input: SantaseInput): SantaseContext {
    return {
        rules: { ...DEFAULT_SANTASE_RULES, ...input.rules },
        shuffle: input.shuffle ?? (() => newSantaseDeck()),
        dealer: 'bot',
        dealQueue: [],
        drawQueue: [],
        hands: perSide(() => []),
        stock: [],
        trump: null,
        trumpSuit: 'S',
        closedBy: null,
        turn: 'player',
        trick: [],
        points: perSide(() => 0),
        tricks: perSide(() => 0),
        lastTrickWinner: null,
        result: null,
        matchPoints: perSide(() => 0),
    };
}

// ---------------------------------------------------------------- reading the context

/** Talon closed or used up: follow suit, take if possible. */
export function isStrict(ctx: SantaseContext): boolean {
    return ctx.closedBy !== null || (ctx.stock.length === 0 && ctx.trump === null);
}

export function isLeading(ctx: SantaseContext, side: Side): boolean {
    return ctx.turn === side && ctx.trick.length === 0;
}

export function playableCards(ctx: SantaseContext, side: Side): CardData[] {
    if (ctx.turn !== side) return [];
    return legalCards(ctx.hands[side], ctx.trick[0]?.card ?? null, ctx.trumpSuit, isStrict(ctx));
}

export function canPlay(ctx: SantaseContext, side: Side, card: CardData): boolean {
    return playableCards(ctx, side).some((c) => sameCard(c, card));
}

/** Swap the 9 of trumps for the trump card: on lead, talon open with more than 2 cards. */
export function canExchange(ctx: SantaseContext, side: Side): boolean {
    const hasNine = ctx.hands[side].some((c) => c.rank === '9' && c.suit === ctx.trumpSuit);
    return hasNine && talonCanBeUsed(ctx, side);
}

/** Close the talon: on lead, talon open with more than 2 cards. */
export function canClose(ctx: SantaseContext, side: Side): boolean {
    return talonCanBeUsed(ctx, side);
}

function talonCanBeUsed(ctx: SantaseContext, side: Side): boolean {
    return isLeading(ctx, side) && ctx.closedBy === null && ctx.trump !== null && ctx.stock.length >= 2;
}

export function someoneReachedTarget(ctx: SantaseContext): boolean {
    return SIDES.some((side) => ctx.points[side] >= ctx.rules.target);
}

export function handsEmpty(ctx: SantaseContext): boolean {
    return SIDES.every((side) => ctx.hands[side].length === 0);
}

export function matchWinner(ctx: SantaseContext): Side | null {
    return SIDES.find((side) => ctx.matchPoints[side] >= ctx.rules.matchTarget) ?? null;
}

// ---------------------------------------------------------------- hand start: shuffle and deal

/** Shuffle and decide the whole deal; `dealNext` then shows it card by card. */
export function startHand(ctx: SantaseContext): Step {
    const deck = ctx.shuffle();
    const stock = [...deck];
    const leader = other(ctx.dealer);
    const hands = perSide((): CardData[] => []);
    const dealQueue: DealStep[] = [];
    const dealPacket = (to: Side) => {
        for (let i = 0; i < FIRST_PACKET; i++) {
            const card = stock.pop()!;
            hands[to].push(card);
            dealQueue.push({ kind: 'card', to, card });
        }
    };

    dealPacket(leader);
    dealPacket(ctx.dealer);
    const trump = stock.pop()!;
    dealQueue.push({ kind: 'trump', card: trump });
    dealPacket(leader);
    dealPacket(ctx.dealer);

    return {
        context: {
            ...ctx,
            hands,
            stock,
            trump,
            trumpSuit: trump.suit,
            dealQueue,
            drawQueue: [],
            closedBy: null,
            turn: leader,
            trick: [],
            points: perSide(() => 0),
            tricks: perSide(() => 0),
            lastTrickWinner: null,
            result: null,
        },
        events: [{ type: 'shuffled', deck }],
    };
}

export function dealNext(ctx: SantaseContext): Step {
    const [step, ...rest] = ctx.dealQueue;
    if (!step) return { context: ctx, events: [] };
    const event: SantaseEmitted = step.kind === 'trump' ? { type: 'trumpTurned', card: step.card } : { type: 'cardDealt', to: step.to, card: step.card };
    return { context: { ...ctx, dealQueue: rest }, events: [event] };
}

// ---------------------------------------------------------------- moves

export function playCard(ctx: SantaseContext, side: Side, card: CardData): Step {
    const leading = isLeading(ctx, side);
    const marriage = leading && isMarriageCard(ctx.hands[side], card);
    const events: SantaseEmitted[] = [];
    let points = ctx.points;

    if (marriage) {
        const gained = marriagePoints(card.suit, ctx.trumpSuit, ctx.rules);
        points = { ...points, [side]: points[side] + gained };
        events.push({ type: 'marriageDeclared', side, suit: card.suit, points: gained });
    }
    events.push({ type: 'cardPlayed', side, card });

    return {
        context: {
            ...ctx,
            hands: { ...ctx.hands, [side]: without(ctx.hands[side], card) },
            trick: [...ctx.trick, { side, card }],
            turn: other(side),
            points,
        },
        events,
    };
}

export function exchangeTrump(ctx: SantaseContext, side: Side): Step {
    const trump = ctx.trump;
    const nine = ctx.hands[side].find((c) => c.rank === '9' && c.suit === ctx.trumpSuit);
    if (!trump || !nine) return { context: ctx, events: [] };
    return {
        context: { ...ctx, trump: nine, hands: { ...ctx.hands, [side]: [...without(ctx.hands[side], nine), trump] } },
        events: [{ type: 'trumpExchanged', side, nine, trump }],
    };
}

export function closeTalon(ctx: SantaseContext, side: Side): Step {
    return { context: { ...ctx, closedBy: side }, events: [{ type: 'talonClosed', side }] };
}

/** The trick goes to its winner; with an open talon both draw (winner first). */
export function takeTrick(ctx: SantaseContext): Step {
    const winner = trickWinner(ctx.trick, ctx.trumpSuit);
    const lastTrick = handsEmpty(ctx) && ctx.closedBy === null;
    const gained = trickPoints(ctx.trick) + (lastTrick ? ctx.rules.lastTrickBonus : 0);
    const talonLeft = ctx.closedBy === null && (ctx.stock.length > 0 || ctx.trump !== null);

    return {
        context: {
            ...ctx,
            points: { ...ctx.points, [winner]: ctx.points[winner] + gained },
            tricks: { ...ctx.tricks, [winner]: ctx.tricks[winner] + 1 },
            lastTrickWinner: winner,
            turn: winner,
            trick: [],
            drawQueue: talonLeft ? [winner, other(winner)] : [],
        },
        events: [{ type: 'trickTaken', winner, cards: ctx.trick.map((p) => p.card), points: gained, lastTrick }],
    };
}

/** One card from the talon (the trump comes last). */
export function drawNext(ctx: SantaseContext): Step {
    const [to, ...rest] = ctx.drawQueue;
    if (!to) return { context: ctx, events: [] };
    const fromStock = ctx.stock.length > 0;
    const card = fromStock ? ctx.stock[ctx.stock.length - 1] : ctx.trump;
    if (!card) return { context: { ...ctx, drawQueue: [] }, events: [] };
    return {
        context: {
            ...ctx,
            drawQueue: rest,
            stock: fromStock ? ctx.stock.slice(0, -1) : ctx.stock,
            trump: fromStock ? ctx.trump : null,
            hands: { ...ctx.hands, [to]: [...ctx.hands[to], card] },
        },
        events: [{ type: 'cardDrawn', to, card }],
    };
}

// ---------------------------------------------------------------- hand end

export function finishHand(ctx: SantaseContext): Step {
    const result = handResult(ctx);
    const matchPoints = { ...ctx.matchPoints, [result.winner]: ctx.matchPoints[result.winner] + result.gamePoints };
    return {
        context: { ...ctx, result, matchPoints },
        events: [{ type: 'handEnded', result, matchPoints }],
    };
}

function handResult(ctx: SantaseContext): HandResult {
    const reached = SIDES.find((side) => ctx.points[side] >= ctx.rules.target) ?? null;
    const closer = ctx.closedBy;
    if (closer && reached !== closer) {
        return { winner: other(closer), gamePoints: ctx.rules.closeFailPoints, reason: 'closeFailed', points: ctx.points };
    }
    const winner = reached ?? ctx.lastTrickWinner ?? other(ctx.dealer);
    const loser = other(winner);
    return {
        winner,
        gamePoints: gamePointsFor(ctx.points[loser], ctx.tricks[loser], ctx.rules),
        reason: reached ? 'reached66' : 'lastTrick',
        points: ctx.points,
    };
}

/** Empty the table for the next hand; the deal passes to the other side. */
export function clearTable(ctx: SantaseContext): Step {
    return {
        context: { ...ctx, dealer: other(ctx.dealer), hands: perSide(() => []), stock: [], trump: null, trick: [], result: null, closedBy: null },
        events: [{ type: 'tableCleared' }],
    };
}

export function resetMatch(ctx: SantaseContext): SantaseContext {
    return { ...ctx, matchPoints: perSide(() => 0), dealer: 'bot' };
}

// ---------------------------------------------------------------- the bot's whole turn

export function botTurn(ctx: SantaseContext): Step {
    let step: Step = { context: ctx, events: [] };
    const then = (move: (c: SantaseContext) => Step) => {
        const next = move(step.context);
        step = { context: next.context, events: [...step.events, ...next.events] };
    };

    if (canExchange(step.context, 'bot')) then((c) => exchangeTrump(c, 'bot'));
    if (canClose(step.context, 'bot') && shouldClose(botView(step.context))) then((c) => closeTalon(c, 'bot'));
    const card = chooseCard(botView(step.context));
    then((c) => playCard(c, 'bot', card));
    return step;
}

function botView(ctx: SantaseContext): BotView {
    return {
        hand: ctx.hands.bot,
        led: ctx.trick[0]?.card ?? null,
        trumpSuit: ctx.trumpSuit,
        strict: isStrict(ctx),
        points: ctx.points.bot,
    };
}
