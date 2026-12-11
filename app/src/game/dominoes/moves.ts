/** „Домино“ as pure steps: a round (deal, play, draw, pass, its end), the match to 100. */
import { botMove } from './bot';
import { HAND, TARGET, endsOf, fullSet, handPips, legalMoves, otherSide, place, shuffle, starter, tileId, tileOf, type End, type Side, type Tile } from './rules';
import type { DominoesContext, DominoesEmitted, DominoesRound } from './types';

export interface Step {
    context: DominoesContext;
    events: DominoesEmitted[];
}

export interface DominoesInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    /** A fixed deal (tests): both hands and the boneyard. */
    deal?: { player: Tile[]; bot: Tile[]; boneyard: Tile[] };
}

/** A fresh deal of the round: 7 tiles each, the rest in the boneyard; the highest double leads. */
function dealRound(ctx: Omit<DominoesContext, 'hands' | 'boneyard' | 'line' | 'turn'>, fixed?: DominoesInput['deal']): DominoesContext {
    const tiles = shuffle(fullSet(), ctx.random);
    const hands = fixed ? { player: [...fixed.player], bot: [...fixed.bot] } : { player: tiles.slice(0, HAND), bot: tiles.slice(HAND, HAND * 2) };
    const boneyard = fixed ? [...fixed.boneyard] : tiles.slice(HAND * 2);
    return { ...ctx, hands, boneyard, line: [], turn: starter(hands), passes: 0, last: null, roundResult: null, playerLacks: [] } as DominoesContext;
}

export function createContext(input: DominoesInput = {}): DominoesContext {
    const base = {
        level: input.level ?? 'medium',
        passes: 0,
        scores: { player: 0, bot: 0 },
        round: 1,
        last: null,
        roundResult: null,
        matchWinner: null,
        playerLacks: [],
        botDelay: input.botDelay ?? 700,
        random: input.random ?? Math.random,
    };
    return dealRound(base, input.deal);
}

export function startedEvent(ctx: DominoesContext): DominoesEmitted {
    return { type: 'started', round: ctx.round, starter: ctx.turn };
}

export function newGame(ctx: DominoesContext, level: string): Step {
    const context = createContext({ level, botDelay: ctx.botDelay, random: ctx.random });
    return { context, events: [startedEvent(context)] };
}

/** The next round of the match (after a round's end). */
export function nextRound(ctx: DominoesContext): Step {
    if (!ctx.roundResult || ctx.matchWinner) return { context: ctx, events: [] };
    const context = dealRound({ ...ctx, round: ctx.round + 1 });
    return { context, events: [startedEvent(context)] };
}

export const canMove = (ctx: DominoesContext, side: Side) => legalMoves(ctx.hands[side], ctx.line).length > 0;

export function mayPlay(ctx: DominoesContext, side: Side, id: string, end: End): boolean {
    return !ctx.roundResult && ctx.turn === side && legalMoves(ctx.hands[side], ctx.line).some((m) => m.id === id && m.end === end);
}

/** The round ends: the winner scores the loser's points; a blocked line goes to the lighter hand. */
function endRound(ctx: DominoesContext, reason: DominoesRound['reason'], domino: Side | null): Step {
    const p = handPips(ctx.hands.player);
    const b = handPips(ctx.hands.bot);
    const winner: Side | null = domino ?? (p < b ? 'player' : b < p ? 'bot' : null);
    const points = winner === 'player' ? b : winner === 'bot' ? p : 0;
    const scores = winner ? { ...ctx.scores, [winner]: ctx.scores[winner] + points } : ctx.scores;
    const roundResult: DominoesRound = { winner, points, reason };
    const matchWinner = winner && scores[winner] >= TARGET ? winner : null;
    const events: DominoesEmitted[] = [{ type: 'roundOver', result: roundResult, scores, botHand: ctx.hands.bot }];
    if (matchWinner) events.push({ type: 'matchOver', winner: matchWinner, scores });
    return { context: { ...ctx, scores, roundResult, matchWinner }, events };
}

/** `side` lays a tile on an end; an empty hand ends the round (domino). */
export function play(ctx: DominoesContext, side: Side, id: string, end: End): Step {
    if (!mayPlay(ctx, side, id, end)) return { context: ctx, events: [{ type: 'denied' }] };
    const tile = tileOf(id);
    const hand = ctx.hands[side].filter((t) => tileId(t) !== id);
    const context: DominoesContext = { ...ctx, hands: { ...ctx.hands, [side]: hand }, line: place(ctx.line, tile, end), passes: 0, last: id, turn: otherSide(side) };
    const played: DominoesEmitted = { type: 'played', side, id, end };
    if (!hand.length) {
        const over = endRound(context, 'domino', side);
        return { context: over.context, events: [played, ...over.events] };
    }
    return { context, events: [played] };
}

/** The ends `side` could not match (the bot remembers them for the player). */
function lacks(ctx: DominoesContext, side: Side): number[] {
    if (side !== 'player') return ctx.playerLacks;
    return [...new Set([...ctx.playerLacks, ...(endsOf(ctx.line) ?? [])])];
}

/** No move: one tile from the boneyard; the turn stays. */
export function draw(ctx: DominoesContext, side: Side): Step {
    if (ctx.roundResult || ctx.turn !== side || canMove(ctx, side) || !ctx.boneyard.length) return { context: ctx, events: [{ type: 'denied' }] };
    const [tile, ...boneyard] = ctx.boneyard;
    const context = { ...ctx, hands: { ...ctx.hands, [side]: [...ctx.hands[side], tile] }, boneyard, playerLacks: lacks(ctx, side) };
    return { context, events: [{ type: 'drew', side, boneyard: boneyard.length }] };
}

/** No move and no boneyard: the turn passes; two passes in a row block the line. */
export function pass(ctx: DominoesContext, side: Side): Step {
    if (ctx.roundResult || ctx.turn !== side || canMove(ctx, side) || ctx.boneyard.length) return { context: ctx, events: [{ type: 'denied' }] };
    const context = { ...ctx, passes: ctx.passes + 1, turn: otherSide(side), playerLacks: lacks(ctx, side) };
    const passed: DominoesEmitted = { type: 'passed', side };
    if (context.passes >= 2) {
        const over = endRound(context, 'blocked', null);
        return { context: over.context, events: [passed, ...over.events] };
    }
    return { context, events: [passed] };
}

/** Георги's step: a tile, or a draw, or a pass. */
export function botStep(ctx: DominoesContext): Step {
    const move = botMove({ hand: ctx.hands.bot, line: ctx.line, playerLacks: ctx.playerLacks }, ctx.level, ctx.random);
    if (move) return play(ctx, 'bot', move.id, move.end);
    return ctx.boneyard.length ? draw(ctx, 'bot') : pass(ctx, 'bot');
}
