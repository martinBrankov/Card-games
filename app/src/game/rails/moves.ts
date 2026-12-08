/** „Релси“ as pure steps: a puzzle (mode + number), taps that turn tiles, the track joined, the train in, stars for few taps. */
import { MODES, makePuzzle, trace, turnTile, type Board, type Leg, type Tile } from './rules';

export interface RailsContext {
    mode: number;
    /** The puzzle's number in its mode (its seed). */
    number: number;
    board: Board;
    par: number;
    /** The track the puzzle was made from (a hint, the simulations). */
    track: Leg[];
    want: Tile[];
    moves: number;
    /** Puzzles solved per mode. */
    solved: number[];
}

export type RailsEvent = { type: 'TURN'; x: number; y: number } | { type: 'ARRIVED' } | { type: 'NEXT' } | { type: 'RETRY' } | { type: 'PLAY'; mode: number };

export type RailsEmitted =
    | { type: 'puzzle'; mode: number; number: number }
    | { type: 'turned'; x: number; y: number; moves: number }
    | { type: 'joined'; legs: Leg[] }
    | { type: 'won'; stars: number; moves: number; par: number };

export type RailsPhase = 'turning' | 'riding' | 'won';

export interface Step {
    context: RailsContext;
    events: RailsEmitted[];
}

export interface RailsInput {
    mode?: number;
    solved?: number[];
}

/** Stars: within two taps of the fewest → 3, within six → 2, else 1. */
export function starsFor(moves: number, par: number): number {
    return moves <= par + 2 ? 3 : moves <= par + 6 ? 2 : 1;
}

export function openPuzzle(mode: number, number: number, solved: number[]): Step {
    const m = Math.max(0, Math.min(MODES.length - 1, mode));
    const { board, par, track, want } = makePuzzle(MODES[m], number);
    return { context: { mode: m, number, board, par, track, want, moves: 0, solved }, events: [{ type: 'puzzle', mode: m, number }] };
}

export function createContext(input: RailsInput = {}): RailsContext {
    const solved = MODES.map((_, i) => input.solved?.[i] ?? 0);
    const mode = input.mode ?? 0;
    return openPuzzle(mode, solved[mode] + 1, solved).context;
}

/** A tap on a tile: it turns (if it can); when the track joins, the train may go. */
export function turn(ctx: RailsContext, x: number, y: number): Step {
    const board = turnTile(ctx.board, x, y);
    if (board === ctx.board) return { context: ctx, events: [] };
    const moves = ctx.moves + 1;
    const events: RailsEmitted[] = [{ type: 'turned', x, y, moves }];
    const way = trace(board);
    if (way.done) events.push({ type: 'joined', legs: way.legs });
    return { context: { ...ctx, board, moves }, events };
}

export const isJoined = (ctx: RailsContext): boolean => trace(ctx.board).done;

export function arrived(ctx: RailsContext): Step {
    const solved = ctx.solved.map((n, i) => (i === ctx.mode ? Math.max(n, ctx.number) : n));
    return { context: { ...ctx, solved }, events: [{ type: 'won', stars: starsFor(ctx.moves, ctx.par), moves: ctx.moves, par: ctx.par }] };
}
