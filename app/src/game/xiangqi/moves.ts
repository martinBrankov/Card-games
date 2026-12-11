/** „Китайски шах“ as pure steps: a move of either side, the end of the game, the next game. */
import { botMove } from './bot';
import { apply, inCheck, legalMoves, otherSide, sideOf, startBoard, type Board, type Side } from './rules';
import type { XiangqiContext, XiangqiEmitted } from './types';

export interface Step {
    context: XiangqiContext;
    events: XiangqiEmitted[];
}

export interface XiangqiInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: Board;
    turn?: Side;
}

/** Plies after which an unfinished game is a draw, and plies without a capture that end it too. */
export const PLY_LIMIT = 300;
export const QUIET_LIMIT = 120;

export function createContext(input: XiangqiInput = {}): XiangqiContext {
    const board = input.board ? [...input.board] : startBoard();
    const turn = input.turn ?? 'red';
    return {
        level: input.level ?? 'medium',
        board,
        turn,
        last: null,
        plies: 0,
        quiet: 0,
        check: inCheck(board, turn),
        result: null,
        reason: null,
        score: { won: 0, lost: 0 },
        botDelay: input.botDelay ?? 500,
        random: input.random ?? Math.random,
    };
}

/** A new game (the score stays; a new level starts it again). */
export function newGame(ctx: XiangqiContext, level: string): Step {
    const fresh = createContext({ level, botDelay: ctx.botDelay, random: ctx.random });
    return { context: { ...fresh, score: level === ctx.level ? ctx.score : { won: 0, lost: 0 } }, events: [{ type: 'started', level }] };
}

export function mayMove(ctx: XiangqiContext, side: Side, from: number, to: number): boolean {
    return !ctx.result && ctx.turn === side && sideOf(ctx.board[from]) === side && legalMoves(ctx.board, side).some((m) => m.from === from && m.to === to);
}

/** `side` moves; the other side without a legal move has lost (mate or stalemate). */
export function move(ctx: XiangqiContext, side: Side, from: number, to: number): Step {
    if (!mayMove(ctx, side, from, to)) return { context: ctx, events: [{ type: 'denied' }] };
    const captured = ctx.board[to];
    const board = apply(ctx.board, { from, to });
    const next = otherSide(side);
    const check = inCheck(board, next);
    const plies = ctx.plies + 1;
    const quiet = captured ? 0 : ctx.quiet + 1;
    const stuck = legalMoves(board, next).length === 0;
    const reason = stuck ? (check ? 'mate' : 'stalemate') : plies >= PLY_LIMIT || quiet >= QUIET_LIMIT ? 'limit' : null;
    const result = reason === 'limit' ? 'draw' : reason ? (side === 'red' ? 'won' : 'lost') : null;
    const score = result === 'won' ? { ...ctx.score, won: ctx.score.won + 1 } : result === 'lost' ? { ...ctx.score, lost: ctx.score.lost + 1 } : ctx.score;
    const events: XiangqiEmitted[] = [{ type: 'moved', side, from, to, captured, check }];
    if (result && reason) events.push({ type: 'over', result, reason });
    return { context: { ...ctx, board, turn: next, last: { from, to }, plies, quiet, check, result, reason, score }, events };
}

export function botPlays(ctx: XiangqiContext): Step {
    const m = botMove(ctx.board, 'black', ctx.level, ctx.random);
    if (!m) return { context: ctx, events: [] };
    return move(ctx, 'black', m.from, m.to);
}
