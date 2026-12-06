import { botMove } from './bot';
import { STORE, canSow, other, sow, startBoard } from './rules';
import type { MancalaContext, MancalaEmitted } from './types';

export interface Step {
    context: MancalaContext;
    events: MancalaEmitted[];
}

export interface MancalaInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: number[];
}

export function createContext(input: MancalaInput = {}): MancalaContext {
    return { level: input.level ?? 'medium', board: input.board ? [...input.board] : startBoard(), turn: 1, result: null, botDelay: input.botDelay ?? 600, random: input.random ?? Math.random };
}

export function newGame(ctx: MancalaContext, level: string): Step {
    const context = createContext({ level, botDelay: ctx.botDelay, random: ctx.random });
    return { context, events: [{ type: 'started', level, board: context.board }] };
}

export const mayPlay = (ctx: MancalaContext, pit: number) => ctx.result === null && ctx.turn === 1 && canSow(ctx.board, 1, pit);

/** Sows a pit of whoever is on turn; the last seed in the store keeps the turn; an empty side ends the game. */
export function move(ctx: MancalaContext, pit: number): Step {
    const player = ctx.turn;
    if (ctx.result !== null || !canSow(ctx.board, player, pit)) return { context: ctx, events: [] };
    const s = sow(ctx.board, player, pit);
    const events: MancalaEmitted[] = [{ type: 'sowed', player, pit, frames: s.frames, extra: s.extra, captured: s.captured }];
    let result: MancalaContext['result'] = null;
    if (s.over) {
        const you = s.board[STORE[1]];
        const bot = s.board[STORE[2]];
        result = you > bot ? 'won' : you < bot ? 'lost' : 'draw';
        events.push({ type: 'over', result, you, bot });
    }
    return { context: { ...ctx, board: s.board, turn: s.extra ? player : other(player), result }, events };
}

export function botPlays(ctx: MancalaContext): Step {
    return move(ctx, botMove(ctx.board, 2, ctx.level, ctx.random));
}
