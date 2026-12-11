import { botColumn } from './bot';
import { emptyBoard, isFull, landing, other, winningLine, type Board } from './rules';
import type { ConnectFourContext, ConnectFourEmitted, ConnectFourScore } from './types';

export interface Step {
    context: ConnectFourContext;
    events: ConnectFourEmitted[];
}

export interface ConnectFourInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: Board;
    first?: 1 | 2;
}

const NO_SCORE: ConnectFourScore = { won: 0, lost: 0, draw: 0 };

export function createContext(input: ConnectFourInput = {}): ConnectFourContext {
    const first = input.first ?? 1;
    return {
        level: input.level ?? 'medium',
        board: input.board ? [...input.board] : emptyBoard(),
        turn: first,
        first,
        last: null,
        line: [],
        result: null,
        score: { ...NO_SCORE },
        botDelay: input.botDelay ?? 650,
        random: input.random ?? Math.random,
    };
}

/** The next game: the other side begins; the score stays (a new level starts it again). */
export function newGame(ctx: ConnectFourContext, level: string): Step {
    const first = other(ctx.first);
    const fresh = createContext({ level, botDelay: ctx.botDelay, random: ctx.random, first });
    return { context: { ...fresh, score: level === ctx.level ? ctx.score : { ...NO_SCORE } }, events: [{ type: 'started', level, first }] };
}

export const mayPlay = (ctx: ConnectFourContext, column: number) => ctx.result === null && ctx.turn === 1 && landing(ctx.board, column) >= 0;

/** A disc of whoever is on turn falls down `column`; four in a line wins, a full board is a draw. */
export function drop(ctx: ConnectFourContext, column: number): Step {
    const cell = landing(ctx.board, column);
    if (ctx.result !== null || cell < 0) return { context: ctx, events: [] };
    const disc = ctx.turn;
    const board = [...ctx.board];
    board[cell] = disc;
    const events: ConnectFourEmitted[] = [{ type: 'played', column, cell, disc }];
    const line = winningLine(board, cell);
    const result = line.length ? (disc === 1 ? 'won' : 'lost') : isFull(board) ? 'draw' : null;
    const score = result ? { ...ctx.score, [result]: ctx.score[result] + 1 } : ctx.score;
    if (result) events.push({ type: 'over', result, line, score });
    return { context: { ...ctx, board, last: cell, line, result, score, turn: other(disc) }, events };
}

export function botPlays(ctx: ConnectFourContext): Step {
    return drop(ctx, botColumn(ctx.board, 2, ctx.level, ctx.random));
}
