import { botMove } from './bot';
import { emptyBoard, isFull, winningLine, type Board } from './rules';
import type { GomokuContext, GomokuEmitted } from './types';

export interface Step {
    context: GomokuContext;
    events: GomokuEmitted[];
}

export interface GomokuInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: Board;
}

export function createContext(input: GomokuInput = {}): GomokuContext {
    return { level: input.level ?? 'medium', board: input.board ? [...input.board] : emptyBoard(), turn: 1, last: null, line: [], result: null, moves: 0, botDelay: input.botDelay ?? 500, random: input.random ?? Math.random };
}

export function newGame(ctx: GomokuContext, level: string): Step {
    return { context: createContext({ level, botDelay: ctx.botDelay, random: ctx.random }), events: [{ type: 'started', level }] };
}

export const mayPlay = (ctx: GomokuContext, cell: number) => ctx.result === null && ctx.turn === 1 && cell >= 0 && cell < ctx.board.length && ctx.board[cell] === 0;

/** A stone of whoever is on turn; five in a line wins, a full board is a draw. */
export function move(ctx: GomokuContext, cell: number): Step {
    if (ctx.result !== null || ctx.board[cell] !== 0) return { context: ctx, events: [] };
    const player = ctx.turn;
    const board = [...ctx.board];
    board[cell] = player;
    const events: GomokuEmitted[] = [{ type: 'played', cell, player }];
    const line = winningLine(board, cell);
    const result = line.length ? (player === 1 ? 'won' : 'lost') : isFull(board) ? 'draw' : null;
    if (result) events.push({ type: 'over', result, line });
    return { context: { ...ctx, board, last: cell, line, result, moves: ctx.moves + 1, turn: player === 1 ? 2 : 1 }, events };
}

export function botPlays(ctx: GomokuContext): Step {
    return move(ctx, botMove(ctx.board, 2, ctx.level, ctx.random));
}
