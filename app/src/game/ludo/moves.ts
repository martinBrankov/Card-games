import { noneEmpty } from '../base/emptySeats';
import { chooseMove } from './bot';
import { PLAYERS, applyMove, finished, initialPieces, legalMoves, onlySixHelps, stepsOf, type LudoMove } from './rules';
import type { LudoContext, LudoEmitted, LudoRules } from './types';

/** Every change to a game as a pure function: context in → next context + announcements out. */
export interface Step {
    context: LudoContext;
    events: LudoEmitted[];
}

export interface LudoInput {
    rules?: Partial<LudoRules>;
    /** Seats nobody has. */
    empty?: boolean[];
}

export const DEFAULT_LUDO_RULES: LudoRules = { humanSeat: 0, botDelay: 700, tries: 3 };

/**
 * A pawn's walk from field to field and its flight home when it is knocked off; the throw in the middle of the board
 * with a moment to read it, and the die's way to whoever threw it (ms).
 */
export const STEP_MS = 230;
export const FLY_MS = 420;
export const ROLL_MS = 950;
export const GLIDE_MS = 450;

/** How long a move is seen on the board. */
export function walkMs(m: LudoMove): number {
    const steps = stepsOf(m).length;
    return (steps > 1 ? steps * STEP_MS : FLY_MS) + (m.captures ? FLY_MS : 0);
}

/** A bot waits until the die or the pawn before it has stopped, and then `botDelay` more; half of it before its own next roll. */
export function botPause({ rules, shown, turn, dice }: LudoContext): number {
    if (!rules.botDelay) return 0;
    const rollsAgain = shown?.player === turn && dice === null;
    return (shown?.ms ?? 0) + (rollsAgain ? rules.botDelay / 2 : rules.botDelay);
}

export function createContext(input: LudoInput = {}): LudoContext {
    const empty = input.empty ?? noneEmpty(PLAYERS);
    const pieces = initialPieces().map((row, player) => (empty[player] ? [] : row));
    return { rules: { ...DEFAULT_LUDO_RULES, ...input.rules }, empty, pieces, turn: 0, dice: null, tries: 0, lastMove: null, shown: null, winner: null };
}

export function newGame(ctx: LudoContext): Step {
    const context = createContext({ rules: ctx.rules, empty: ctx.empty });
    return { context, events: [{ type: 'started', pieces: context.pieces, humanSeat: ctx.rules.humanSeat }] };
}

export const humansTurn = (ctx: LudoContext) => ctx.turn === ctx.rules.humanSeat;
export const movesNow = (ctx: LudoContext): LudoMove[] => (ctx.dice === null ? [] : legalMoves(ctx.pieces, ctx.turn, ctx.dice));

/** The next player who has not finished (an empty seat has nothing left to bring home). */
function nextTurn(ctx: LudoContext): LudoContext {
    let turn = ctx.turn;
    for (let k = 0; k < PLAYERS; k++) {
        turn = (turn + 1) % PLAYERS;
        if (!finished(ctx.pieces, turn)) break;
    }
    return { ...ctx, turn, dice: null, tries: 0 };
}

/**
 * A roll of `value`. With a move to make, the roll waits for it. Without one: another try if only a 6
 * can help (up to `tries` rolls), another roll after a 6, otherwise the turn passes.
 */
export function roll(before: LudoContext, value: number): Step {
    const moves = legalMoves(before.pieces, before.turn, value);
    // with a move to make the die goes to the player first
    const ctx: LudoContext = { ...before, shown: { player: before.turn, ms: moves.length ? ROLL_MS + GLIDE_MS : ROLL_MS } };
    const events: LudoEmitted[] = [{ type: 'rolled', player: ctx.turn, value, moves: moves.length }];
    if (moves.length) return { context: { ...ctx, dice: value }, events };
    const tries = ctx.tries + 1;
    if (onlySixHelps(ctx.pieces, ctx.turn) && tries < ctx.rules.tries) return { context: { ...ctx, dice: null, tries }, events };
    if (value === 6) return { context: { ...ctx, dice: null, tries: 0 }, events };
    events.push({ type: 'passed', player: ctx.turn });
    return { context: nextTurn(ctx), events };
}

/** Play the roll with one piece; a 6 rolls again, a finished player wins. */
export function move(ctx: LudoContext, piece: number): Step {
    const m = movesNow(ctx).find((x) => x.piece === piece);
    if (!m || ctx.dice === null) return { context: ctx, events: [] };
    const pieces = applyMove(ctx.pieces, m);
    const events: LudoEmitted[] = [{ type: 'moved', move: m, pieces }];
    const after: LudoContext = { ...ctx, pieces, lastMove: m, shown: { player: ctx.turn, ms: walkMs(m) } };
    if (finished(pieces, ctx.turn)) {
        events.push({ type: 'gameOver', winner: ctx.turn, humanSeat: ctx.rules.humanSeat });
        return { context: { ...after, dice: null, winner: ctx.turn }, events };
    }
    const context = ctx.dice === 6 ? { ...after, dice: null, tries: 0 } : nextTurn(after);
    return { context, events };
}

export function canMove(ctx: LudoContext, piece: number): boolean {
    return humansTurn(ctx) && movesNow(ctx).some((m) => m.piece === piece);
}

export function botMove(ctx: LudoContext, random: () => number = Math.random): Step {
    const m = ctx.dice === null ? null : chooseMove(ctx.pieces, ctx.turn, ctx.dice, random);
    return m ? move(ctx, m.piece) : { context: ctx, events: [] };
}

export const rollDie = (random: () => number = Math.random) => 1 + Math.floor(random() * 6);
