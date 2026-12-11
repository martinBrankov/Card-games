import { botMove } from './bot';
import { emptyBoard, isFull, other, winningLine, type Board } from './rules';
import type { TicTacToeContext, TicTacToeEmitted, TicTacToeScore } from './types';

export interface Step {
    context: TicTacToeContext;
    events: TicTacToeEmitted[];
}

export interface TicTacToeInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: Board;
    first?: 1 | 2;
}

const NO_SCORE: TicTacToeScore = { won: 0, lost: 0, draw: 0 };

export function createContext(input: TicTacToeInput = {}): TicTacToeContext {
    const first = input.first ?? 1;
    return {
        level: input.level ?? 'medium',
        board: input.board ? [...input.board] : emptyBoard(),
        turn: first,
        first,
        line: [],
        result: null,
        score: { ...NO_SCORE },
        botDelay: input.botDelay ?? 450,
        random: input.random ?? Math.random,
    };
}

/** The next game: the other side begins; the score stays (a new level starts it again). */
export function newGame(ctx: TicTacToeContext, level: string): Step {
    const first = other(ctx.first);
    const fresh = createContext({ level, botDelay: ctx.botDelay, random: ctx.random, first });
    const context = { ...fresh, score: level === ctx.level ? ctx.score : { ...NO_SCORE } };
    return { context, events: [{ type: 'started', level, first }] };
}

export const mayPlay = (ctx: TicTacToeContext, cell: number) => ctx.result === null && ctx.turn === 1 && Number.isInteger(cell) && cell >= 0 && cell < ctx.board.length && ctx.board[cell] === 0;

/** A mark of whoever is on turn; three in a line wins, a full board is a draw. */
export function move(ctx: TicTacToeContext, cell: number): Step {
    if (ctx.result !== null || ctx.board[cell] !== 0) return { context: ctx, events: [] };
    const mark = ctx.turn;
    const board = [...ctx.board];
    board[cell] = mark;
    const events: TicTacToeEmitted[] = [{ type: 'played', cell, mark }];
    const line = winningLine(board);
    const result = line.length ? (mark === 1 ? 'won' : 'lost') : isFull(board) ? 'draw' : null;
    const score = result ? { ...ctx.score, [result]: ctx.score[result] + 1 } : ctx.score;
    if (result) events.push({ type: 'over', result, line, score });
    return { context: { ...ctx, board, line, result, score, turn: other(mark) }, events };
}

export function botPlays(ctx: TicTacToeContext): Step {
    return move(ctx, botMove(ctx.board, 2, ctx.level, ctx.random));
}
