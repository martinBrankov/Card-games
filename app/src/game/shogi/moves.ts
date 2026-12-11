/** „Шоги“ as pure steps: a move or a drop of either side, mate, the next game. */
import { botMove } from './bot';
import { apply, inCheck, legalMoves, otherSide, sameMove, startPosition, type Move, type ShogiPosition, type Side } from './rules';
import type { ShogiContext, ShogiEmitted } from './types';

export interface Step {
    context: ShogiContext;
    events: ShogiEmitted[];
}

export interface ShogiInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
    pos?: ShogiPosition;
    turn?: Side;
}

/** Plies after which an unfinished game is a draw (in place of the repetition rule). */
export const PLY_LIMIT = 300;

export function createContext(input: ShogiInput = {}): ShogiContext {
    const pos = input.pos ? { board: [...input.pos.board], hands: { sente: [...input.pos.hands.sente], gote: [...input.pos.hands.gote] } } : startPosition();
    const turn = input.turn ?? 'sente';
    return {
        level: input.level ?? 'medium',
        pos,
        turn,
        last: null,
        plies: 0,
        check: inCheck(pos.board, turn),
        result: null,
        score: { won: 0, lost: 0 },
        botDelay: input.botDelay ?? 400,
        random: input.random ?? Math.random,
    };
}

export function newGame(ctx: ShogiContext, level: string): Step {
    const fresh = createContext({ level, botDelay: ctx.botDelay, random: ctx.random });
    return { context: { ...fresh, score: level === ctx.level ? ctx.score : { won: 0, lost: 0 } }, events: [{ type: 'started', level }] };
}

export function mayMove(ctx: ShogiContext, side: Side, m: Move): boolean {
    return !ctx.result && ctx.turn === side && legalMoves(ctx.pos, side).some((l) => sameMove(l, m));
}

/** `side` moves (or drops); the other side without a legal move is mated. */
export function move(ctx: ShogiContext, side: Side, m: Move): Step {
    if (!mayMove(ctx, side, m)) return { context: ctx, events: [{ type: 'denied' }] };
    const captured = m.from === null ? 0 : ctx.pos.board[m.to];
    const pos = apply(ctx.pos, side, m);
    const next = otherSide(side);
    const check = inCheck(pos.board, next);
    const plies = ctx.plies + 1;
    const mated = legalMoves(pos, next).length === 0;
    const result = mated ? (side === 'sente' ? 'won' : 'lost') : plies >= PLY_LIMIT ? 'draw' : null;
    const score = result === 'won' ? { ...ctx.score, won: ctx.score.won + 1 } : result === 'lost' ? { ...ctx.score, lost: ctx.score.lost + 1 } : ctx.score;
    const events: ShogiEmitted[] = [{ type: 'moved', side, move: m, captured, check }];
    if (result) events.push({ type: 'over', result });
    return { context: { ...ctx, pos, turn: next, last: m, plies, check, result, score }, events };
}

export function botPlays(ctx: ShogiContext): Step {
    const m = botMove(ctx.pos, 'gote', ctx.level, ctx.random);
    if (!m) return { context: ctx, events: [] };
    return move(ctx, 'gote', m);
}
