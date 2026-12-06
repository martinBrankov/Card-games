import { botMove } from './bot';
import { count, flips, legalMoves, other, play, startBoard, type Board } from './rules';
import type { ReversiContext, ReversiEmitted } from './types';

export interface Step {
    context: ReversiContext;
    events: ReversiEmitted[];
}

export interface ReversiInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: Board;
}

export function createContext(input: ReversiInput = {}): ReversiContext {
    return { level: input.level ?? 'medium', board: input.board ? [...input.board] : startBoard(), turn: 1, last: null, result: null, botDelay: input.botDelay ?? 700, random: input.random ?? Math.random };
}

export function newGame(ctx: ReversiContext, level: string): Step {
    const context = { ...createContext({ level, botDelay: ctx.botDelay, random: ctx.random }) };
    return { context, events: [{ type: 'started', level }] };
}

export const mayPlay = (ctx: ReversiContext, cell: number) => ctx.result === null && ctx.turn === 1 && flips(ctx.board, cell, 1).length > 0;

/** A disc on `cell`; then the turn passes – or stays when the other has no move – or the game ends. */
export function move(ctx: ReversiContext, cell: number): Step {
    const player = ctx.turn;
    const flipped = flips(ctx.board, cell, player).length;
    if (ctx.result !== null || !flipped) return { context: ctx, events: [] };
    const board = play(ctx.board, cell, player);
    const events: ReversiEmitted[] = [{ type: 'played', cell, player, flipped }];
    const next = other(player);
    if (legalMoves(board, next).length) return { context: { ...ctx, board, turn: next, last: cell }, events };
    if (legalMoves(board, player).length) {
        events.push({ type: 'passed', player: next });
        return { context: { ...ctx, board, turn: player, last: cell }, events };
    }
    const { black, white } = count(board);
    const result = black > white ? 'won' : black < white ? 'lost' : 'draw';
    events.push({ type: 'over', result, black, white });
    return { context: { ...ctx, board, last: cell, result }, events };
}

/** Георги plays (he never has to pass here: a pass is taken in `move`). */
export function botPlays(ctx: ReversiContext): Step {
    const cell = botMove(ctx.board, 2, ctx.level, ctx.random);
    return cell === null ? { context: { ...ctx, turn: 1 }, events: [{ type: 'passed', player: 2 }] } : move(ctx, cell);
}
