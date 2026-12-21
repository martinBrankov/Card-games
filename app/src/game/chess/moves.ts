import { acceptsDraw, chooseMove } from './bot';
import { colorOf, findMove, inCheck, initialPosition, makeMove, other, outcome, positionKey, type Color, type EndReason, type Move } from './rules';
import type { ChessContext, ChessEmitted, ChessRules } from './types';

/**
 * Every change to a chess game as a pure function (the clock reads `now`, given by the machine):
 * context in → next context + announcements out.
 */
export interface Step {
    context: ChessContext;
    events: ChessEmitted[];
}

export interface ChessInput {
    rules?: Partial<ChessRules>;
}

export const DEFAULT_CHESS_RULES: ChessRules = { time: 60_000, playerColor: 'w', botDepth: 3, botDelay: 500 };

export function createContext(input: ChessInput = {}, now = Date.now()): ChessContext {
    const rules = { ...DEFAULT_CHESS_RULES, ...input.rules };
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

export function newGame(ctx: ChessContext, now: number): Step {
    const context = createContext({ rules: ctx.rules }, now);
    return { context, events: [{ type: 'started', position: context.position, playerColor: ctx.rules.playerColor }] };
}

export function playersTurn(ctx: ChessContext): boolean {
    return ctx.position.turn === ctx.rules.playerColor;
}

/** Time left now for the side to move (ms). */
export function timeLeft(ctx: ChessContext, now: number): number {
    return Math.max(0, ctx.clocks[ctx.position.turn] - (now - ctx.turnStartedAt));
}

export function canMove(ctx: ChessContext, from: number, to: number): boolean {
    return playersTurn(ctx) && findMove(ctx.position, from, to) !== null;
}

/**
 * Make a legal move: the mover's clock stops, the other's starts; the game may end. Time is per move (Martin: „таймера
 * … да се ресетва след всеки ход и да е 1 минута“), so after a move both clocks are full again.
 */
export function applyMove(ctx: ChessContext, move: Move, by: 'player' | 'bot', now: number): Step {
    const mover = ctx.position.turn;
    const position = makeMove(ctx.position, move);
    const clocks = { w: ctx.rules.time, b: ctx.rules.time };
    const captured = move.captured ? { ...ctx.captured, [mover]: [...ctx.captured[mover], move.captured] } : ctx.captured;
    const result = outcome(position, ctx.history);
    const context: ChessContext = {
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
    const events: ChessEmitted[] = [{ type: 'moved', move, position, check: inCheck(position), by }];
    if (result) events.push({ type: 'gameOver', result, playerColor: ctx.rules.playerColor });
    return { context, events };
}

export function playerMoves(ctx: ChessContext, from: number, to: number, now: number): Step {
    const move = canMove(ctx, from, to) ? findMove(ctx.position, from, to) : null;
    return move ? applyMove(ctx, move, 'player', now) : { context: ctx, events: [] };
}

export function botMoves(ctx: ChessContext, now: number): Step {
    const move = chooseMove(ctx.position, ctx.rules.botDepth);
    return move ? applyMove(ctx, move, 'bot', now) : { context: ctx, events: [] };
}

/** The game ends without a move: time, resignation, agreed draw. */
export function end(ctx: ChessContext, winner: Color | null, reason: EndReason, now: number): Step {
    const result = { winner, reason };
    const clocks = reason === 'timeout' ? { ...ctx.clocks, [ctx.position.turn]: 0 } : { ...ctx.clocks, [ctx.position.turn]: timeLeft(ctx, now) };
    return { context: { ...ctx, result, clocks, turnStartedAt: now }, events: [{ type: 'gameOver', result, playerColor: ctx.rules.playerColor }] };
}

export function timeout(ctx: ChessContext, now: number): Step {
    return end(ctx, other(ctx.position.turn), 'timeout', now);
}

export function resign(ctx: ChessContext, now: number): Step {
    return end(ctx, other(ctx.rules.playerColor), 'resign', now);
}

export function botAcceptsDraw(ctx: ChessContext): boolean {
    return acceptsDraw(ctx.position, other(ctx.rules.playerColor));
}

export function agreeDraw(ctx: ChessContext, now: number): Step {
    return end(ctx, null, 'agreed', now);
}

/** Captured pieces as „piece × count“ lists, for the trays. */
export function capturedCounts(ctx: ChessContext, by: Color): { piece: string; count: number }[] {
    const counts = new Map<string, number>();
    for (const p of ctx.captured[by]) counts.set(p, (counts.get(p) ?? 0) + 1);
    const order = 'QRBNP';
    return [...counts].map(([piece, count]) => ({ piece, count })).sort((a, b) => order.indexOf(a.piece[1]) - order.indexOf(b.piece[1]));
}

export { colorOf };
