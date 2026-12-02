import { acceptsDraw, chooseMove } from './bot';
import { closesMill, initialPosition, legalMoves, makeMove, other, outcome, positionKey, removable, stepBoard, steps, type Color, type EndReason, type Move } from './rules';
import type { MorrisContext, MorrisEmitted, MorrisRules } from './types';

/** Every change to a game as a pure function: context in → next context + announcements out. */
export interface Step {
    context: MorrisContext;
    events: MorrisEmitted[];
}

export interface MorrisInput {
    rules?: Partial<MorrisRules>;
}

export const DEFAULT_MORRIS_RULES: MorrisRules = { playerColor: 'w', botDepth: 4, botDelay: 600 };

export function createContext(input: MorrisInput = {}): MorrisContext {
    const position = initialPosition();
    return { rules: { ...DEFAULT_MORRIS_RULES, ...input.rules }, position, history: [positionKey(position)], pending: null, lastMove: null, result: null };
}

export function newGame(ctx: MorrisContext): Step {
    const context = createContext({ rules: ctx.rules });
    return { context, events: [{ type: 'started', position: context.position, playerColor: ctx.rules.playerColor }] };
}

export const playersTurn = (ctx: MorrisContext) => ctx.position.turn === ctx.rules.playerColor;

/** Where a piece of yours may go (from null = from the hand). */
export function targetsOf(ctx: MorrisContext, from: number | null): number[] {
    return steps(ctx.position).filter(([f]) => f === from).map(([, to]) => to);
}

/** Your pieces that can move now. */
export function movablePoints(ctx: MorrisContext): number[] {
    return [...new Set(steps(ctx.position).flatMap(([f]) => (f === null ? [] : [f])))];
}

/** Pieces you may take now (after closing a mill). */
export function removablePoints(ctx: MorrisContext): number[] {
    if (!ctx.pending) return [];
    const board = stepBoard(ctx.position, ctx.pending.from, ctx.pending.to);
    return removable(board, other(ctx.position.turn));
}

export function canStep(ctx: MorrisContext, from: number | null, to: number): boolean {
    return playersTurn(ctx) && !ctx.pending && steps(ctx.position).some(([f, t]) => f === from && t === to);
}

/** A whole move (placing / moving + taking): the turn passes, the game may end. */
function finish(ctx: MorrisContext, move: Move, by: 'player' | 'bot', announceStep: boolean): Step {
    const color = ctx.position.turn;
    const position = makeMove(ctx.position, move);
    const result = outcome(position, ctx.history);
    const events: MorrisEmitted[] = [];
    if (announceStep) events.push({ type: 'moved', color, from: move.from, to: move.to, mill: move.remove !== null, by });
    if (move.remove !== null) events.push({ type: 'removed', color: other(color), at: move.remove, by });
    if (result) events.push({ type: 'gameOver', result, playerColor: ctx.rules.playerColor });
    return { context: { ...ctx, position, history: [...ctx.history, positionKey(position)], pending: null, lastMove: move, result }, events };
}

/** Your placement / move. A mill waits for the piece you take; otherwise the turn passes. */
export function playerSteps(ctx: MorrisContext, from: number | null, to: number): Step {
    if (!canStep(ctx, from, to)) return { context: ctx, events: [] };
    const board = stepBoard(ctx.position, from, to);
    if (closesMill(board, to) && removable(board, other(ctx.position.turn)).length) {
        return { context: { ...ctx, pending: { from, to } }, events: [{ type: 'moved', color: ctx.position.turn, from, to, mill: true, by: 'player' }] };
    }
    return finish(ctx, { from, to, remove: null }, 'player', true);
}

/** The piece you take after a mill. */
export function playerRemoves(ctx: MorrisContext, at: number): Step {
    if (!ctx.pending || !removablePoints(ctx).includes(at)) return { context: ctx, events: [] };
    return finish(ctx, { ...ctx.pending, remove: at }, 'player', false);
}

export function botMoves(ctx: MorrisContext, random: () => number = Math.random): Step {
    const move = chooseMove(ctx.position, ctx.rules.botDepth, random);
    return move ? finish(ctx, move, 'bot', true) : { context: ctx, events: [] };
}

export function end(ctx: MorrisContext, winner: Color | null, reason: EndReason): Step {
    const result = { winner, reason };
    return { context: { ...ctx, result, pending: null }, events: [{ type: 'gameOver', result, playerColor: ctx.rules.playerColor }] };
}

export const resign = (ctx: MorrisContext) => end(ctx, other(ctx.rules.playerColor), 'resign');
export const agreeDraw = (ctx: MorrisContext) => end(ctx, null, 'agreed');
export const botAcceptsDraw = (ctx: MorrisContext) => acceptsDraw(ctx.position, other(ctx.rules.playerColor));

export { legalMoves };
