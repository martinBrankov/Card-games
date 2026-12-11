/** „Китайска дама“ as pure steps: a move of either side, the end, the next game. */
import { botMove } from './bot';
import { LINKS, MOVE_LIMIT, destinations, hasWon, markOf, otherSide, startBoard, type Board, type Side } from './rules';
import type { HalmaContext, HalmaEmitted } from './types';

export interface Step {
    context: HalmaContext;
    events: HalmaEmitted[];
}

export interface HalmaInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    board?: Board;
    first?: Side;
}

export function createContext(input: HalmaInput = {}): HalmaContext {
    const first = input.first ?? 'player';
    return {
        level: input.level ?? 'medium',
        board: input.board ? [...input.board] : startBoard(),
        turn: first,
        first,
        lastPath: [],
        moves: 0,
        result: null,
        score: { won: 0, lost: 0 },
        botDelay: input.botDelay ?? 600,
        random: input.random ?? Math.random,
    };
}

/** The next game: the other side begins; the score stays (a new level starts it again). */
export function newGame(ctx: HalmaContext, level: string): Step {
    const first = otherSide(ctx.first);
    const fresh = createContext({ level, botDelay: ctx.botDelay, random: ctx.random, first });
    return { context: { ...fresh, score: level === ctx.level ? ctx.score : { won: 0, lost: 0 } }, events: [{ type: 'started', level, first }] };
}

export function mayMove(ctx: HalmaContext, side: Side, from: number, to: number): boolean {
    return !ctx.result && ctx.turn === side && ctx.board[from] === markOf(side) && destinations(ctx.board, from).has(to);
}

/** A marble of `side` goes from `from` to `to` (a step or its chain of jumps); a full target wins. */
export function move(ctx: HalmaContext, side: Side, from: number, to: number): Step {
    if (!mayMove(ctx, side, from, to)) return { context: ctx, events: [{ type: 'denied' }] };
    const path = destinations(ctx.board, from).get(to) as number[];
    const board = [...ctx.board];
    board[to] = board[from];
    board[from] = 0;
    const moves = ctx.moves + 1;
    const step = path.length === 2 && LINKS[path[0]].some((l) => l.next === path[1]);
    const jumps = step ? 0 : path.length - 1;
    const won = hasWon(board, side);
    const result = won ? (side === 'player' ? 'won' : 'lost') : moves >= MOVE_LIMIT ? 'draw' : null;
    const score = result === 'won' ? { ...ctx.score, won: ctx.score.won + 1 } : result === 'lost' ? { ...ctx.score, lost: ctx.score.lost + 1 } : ctx.score;
    const events: HalmaEmitted[] = [{ type: 'moved', side, path, jumps }];
    if (result) events.push({ type: 'over', result });
    return { context: { ...ctx, board, lastPath: path, moves, result, score, turn: otherSide(side) }, events };
}

export function botPlays(ctx: HalmaContext): Step {
    const m = botMove(ctx.board, 'bot', ctx.level, ctx.random);
    if (!m) return { context: { ...ctx, turn: 'player' }, events: [] };
    return move(ctx, 'bot', m.from, m.to);
}
