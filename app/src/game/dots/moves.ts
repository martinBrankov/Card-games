import { botLine } from './bot';
import { GRID, draw, lineCount } from './rules';
import type { DotsContext, DotsEmitted } from './types';

export interface Step {
    context: DotsContext;
    events: DotsEmitted[];
}

export interface DotsInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
}

export function createContext(input: DotsInput = {}): DotsContext {
    return {
        level: input.level ?? 'medium',
        lines: new Array<number>(lineCount(GRID)).fill(0),
        boxes: new Array<number>(GRID.rows * GRID.cols).fill(0),
        turn: 1,
        last: null,
        result: null,
        botDelay: input.botDelay ?? 550,
        random: input.random ?? Math.random,
    };
}

export function newGame(ctx: DotsContext, level: string): Step {
    return { context: createContext({ level, botDelay: ctx.botDelay, random: ctx.random }), events: [{ type: 'started', level }] };
}

export const score = (ctx: DotsContext) => ({ you: ctx.boxes.filter((b) => b === 1).length, bot: ctx.boxes.filter((b) => b === 2).length });
export const mayDraw = (ctx: DotsContext, line: number) => ctx.result === null && ctx.turn === 1 && line >= 0 && line < ctx.lines.length && !ctx.lines[line];

/** A line of whoever is on turn; closing a box keeps the turn; the last line ends the game. */
export function drawLine(ctx: DotsContext, line: number): Step {
    if (ctx.result !== null || ctx.lines[line]) return { context: ctx, events: [] };
    const player = ctx.turn;
    const d = draw(ctx.lines, ctx.boxes, line, player, GRID);
    let context: DotsContext = { ...ctx, lines: d.lines, boxes: d.boxes, last: line, turn: d.closed.length ? player : player === 1 ? 2 : 1 };
    const events: DotsEmitted[] = [{ type: 'drawn', line, player, closed: d.closed.length }];
    if (d.lines.every(Boolean)) {
        const { you, bot } = score(context);
        const result = you > bot ? 'won' : you < bot ? 'lost' : 'draw';
        context = { ...context, result };
        events.push({ type: 'over', result, you, bot });
    }
    return { context, events };
}

export function botDraws(ctx: DotsContext): Step {
    return drawLine(ctx, botLine(ctx.lines, ctx.boxes, ctx.level, GRID, ctx.random));
}
