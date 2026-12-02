import { acceptsDraw, chooseMove } from './bot';
import { colorOf, findMove, initialPosition, legalMoves, makeMove, other, outcome, positionKey, type Color, type EndReason, type Move } from './rules';
import type { DamaContext, DamaEmitted, DamaRules } from './types';

/**
 * Every change to a game of Дама as a pure function (the clock reads `now`, given by the machine):
 * context in → next context + announcements out.
 */
export interface Step {
    context: DamaContext;
    events: DamaEmitted[];
}

export interface DamaInput {
    rules?: Partial<DamaRules>;
}

export const DEFAULT_DAMA_RULES: DamaRules = { time: 5 * 60_000, playerColor: 'w', botDepth: 6, botDelay: 500 };

export function createContext(input: DamaInput = {}, now = Date.now()): DamaContext {
    const rules = { ...DEFAULT_DAMA_RULES, ...input.rules };
    const position = initialPosition();
    return {
        rules,
        position,
        history: [positionKey(position)],
        moves: [],
        lastMove: null,
        captured: { w: [], b: [] },
        clocks: { w: rules.time, b: rules.time },
        turnStartedAt: now,
        result: null,
    };
}

export function newGame(ctx: DamaContext, now: number): Step {
    const context = createContext({ rules: ctx.rules }, now);
    return { context, events: [{ type: 'started', position: context.position, playerColor: ctx.rules.playerColor }] };
}

export function playersTurn(ctx: DamaContext): boolean {
    return ctx.position.turn === ctx.rules.playerColor;
}

/** Time left now for the side to move (ms). */
export function timeLeft(ctx: DamaContext, now: number): number {
    return Math.max(0, ctx.clocks[ctx.position.turn] - (now - ctx.turnStartedAt));
}

export function canMove(ctx: DamaContext, from: number, to: number): boolean {
    return playersTurn(ctx) && findMove(ctx.position, from, to) !== null;
}

/** Where the piece on `square` may go now (captures are compulsory, so other pieces may have none). */
export function targetsOf(ctx: DamaContext, square: number): number[] {
    return [...new Set(legalMoves(ctx.position).filter((m) => m.from === square).map((m) => m.to))];
}

/** The player's pieces that can move now (all of them must capture if one can). */
export function movablePieces(ctx: DamaContext): number[] {
    return [...new Set(legalMoves(ctx.position).map((m) => m.from))];
}

/** Make a legal move: the clock of the mover stops, the other's starts; the game may end. */
export function applyMove(ctx: DamaContext, move: Move, by: 'player' | 'bot', now: number): Step {
    const mover = ctx.position.turn;
    const position = makeMove(ctx.position, move);
    const clocks = { ...ctx.clocks, [mover]: timeLeft(ctx, now) };
    const captured = move.taken.length ? { ...ctx.captured, [mover]: [...ctx.captured[mover], ...move.taken] } : ctx.captured;
    const result = outcome(position, ctx.history);
    const context: DamaContext = {
        ...ctx,
        position,
        history: [...ctx.history, positionKey(position)],
        moves: [...ctx.moves, move],
        lastMove: move,
        captured,
        clocks,
        turnStartedAt: now,
        result,
    };
    const events: DamaEmitted[] = [{ type: 'moved', move, position, by }];
    if (result) events.push({ type: 'gameOver', result, playerColor: ctx.rules.playerColor });
    return { context, events };
}

export function playerMoves(ctx: DamaContext, from: number, to: number, now: number): Step {
    const move = canMove(ctx, from, to) ? findMove(ctx.position, from, to) : null;
    return move ? applyMove(ctx, move, 'player', now) : { context: ctx, events: [] };
}

export function botMoves(ctx: DamaContext, now: number, random: () => number = Math.random): Step {
    const move = chooseMove(ctx.position, ctx.rules.botDepth, random);
    return move ? applyMove(ctx, move, 'bot', now) : { context: ctx, events: [] };
}

/** The game ends without a move: time, resignation, agreed draw. */
export function end(ctx: DamaContext, winner: Color | null, reason: EndReason, now: number): Step {
    const result = { winner, reason };
    const clocks = reason === 'timeout' ? { ...ctx.clocks, [ctx.position.turn]: 0 } : { ...ctx.clocks, [ctx.position.turn]: timeLeft(ctx, now) };
    return { context: { ...ctx, result, clocks, turnStartedAt: now }, events: [{ type: 'gameOver', result, playerColor: ctx.rules.playerColor }] };
}

export function timeout(ctx: DamaContext, now: number): Step {
    return end(ctx, other(ctx.position.turn), 'timeout', now);
}

export function resign(ctx: DamaContext, now: number): Step {
    return end(ctx, other(ctx.rules.playerColor), 'resign', now);
}

export function botAcceptsDraw(ctx: DamaContext): boolean {
    return acceptsDraw(ctx.position, other(ctx.rules.playerColor));
}

export function agreeDraw(ctx: DamaContext, now: number): Step {
    return end(ctx, null, 'agreed', now);
}

/** Pieces taken as „piece × count“ lists, for the trays (kings first). */
export function capturedCounts(ctx: DamaContext, by: Color): { piece: string; count: number }[] {
    const counts = new Map<string, number>();
    for (const p of ctx.captured[by]) counts.set(p, (counts.get(p) ?? 0) + 1);
    return [...counts].map(([piece, count]) => ({ piece, count })).sort((a, b) => (a.piece[1] === 'K' ? -1 : 0) - (b.piece[1] === 'K' ? -1 : 0));
}

export { colorOf };
