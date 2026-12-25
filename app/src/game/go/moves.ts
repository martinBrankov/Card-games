import { botMove } from './bot';
import { KOMI, emptyBoard, other, play, score, type Board } from './rules';
import type { GoContext, GoEmitted } from './types';

export interface Step {
    context: GoContext;
    events: GoEmitted[];
}

export interface GoInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: Board;
}

export function createContext(input: GoInput = {}): GoContext {
    return {
        level: input.level ?? 'medium',
        board: input.board ? [...input.board] : emptyBoard(),
        turn: 1,
        first: 1,
        ko: null,
        last: null,
        passed: null,
        captured: { black: 0, white: 0 },
        result: null,
        owner: null,
        final: null,
        botDelay: input.botDelay ?? 350,
        random: input.random ?? Math.random,
    };
}

export function newGame(ctx: GoContext, level: string): Step {
    return { context: createContext({ level, botDelay: ctx.botDelay, random: ctx.random }), events: [{ type: 'started', level }] };
}

export const mayPlay = (ctx: GoContext, point: number) => ctx.result === null && ctx.turn === 1 && play(ctx.board, point, 1, ctx.ko) !== null;

/** A stone of whoever is on turn (taking what it takes). */
export function move(ctx: GoContext, point: number): Step {
    const player = ctx.turn;
    const r = ctx.result === null ? play(ctx.board, point, player, ctx.ko) : null;
    if (!r) return { context: ctx, events: [{ type: 'illegal', point }] };
    const captured = { ...ctx.captured };
    if (player === 1) captured.black += r.captured.length;
    else captured.white += r.captured.length;
    return {
        context: { ...ctx, board: r.board, ko: ctx.board, turn: other(player), last: point, passed: null, captured },
        events: [{ type: 'played', point, player, captured: r.captured.length }],
    };
}

/** A pass; the second pass in a row ends the game and the area is counted. */
export function pass(ctx: GoContext): Step {
    const player = ctx.turn;
    if (ctx.result !== null) return { context: ctx, events: [] };
    const events: GoEmitted[] = [{ type: 'passed', player }];
    if (ctx.passed === other(player)) {
        const s = score(ctx.board);
        const black = s.black + (ctx.first === 2 ? KOMI : 0);
        const white = s.white + (ctx.first === 1 ? KOMI : 0);
        const result = black > white ? 'won' : 'lost';
        events.push({ type: 'over', result, black, white });
        return { context: { ...ctx, passed: player, result, owner: s.owner, final: { black, white } }, events };
    }
    return { context: { ...ctx, passed: player, turn: other(player), ko: null }, events };
}

export function botPlays(ctx: GoContext): Step {
    const point = botMove(ctx.board, 2, ctx.level, ctx.ko, ctx.passed === 1, ctx.random);
    return point === null ? pass(ctx) : move(ctx, point);
}
