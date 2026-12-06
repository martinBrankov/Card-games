import { LAST, advance, rollDie } from './rules';
import type { LaddersContext, LaddersEmitted } from './types';

export interface Step {
    context: LaddersContext;
    events: LaddersEmitted[];
}

export interface LaddersInput {
    botDelay?: number;
    random?: () => number;
    squares?: [number, number];
}

export function createContext(input: LaddersInput = {}): LaddersContext {
    return { squares: input.squares ? [...input.squares] as [number, number] : [0, 0], turn: 0, lastRoll: null, winner: null, botDelay: input.botDelay ?? 700, random: input.random ?? Math.random };
}

export function newGame(ctx: LaddersContext): Step {
    return { context: createContext({ botDelay: ctx.botDelay, random: ctx.random }), events: [{ type: 'started' }] };
}

/** Whoever is on turn rolls and moves; 100 wins, a six rolls again. */
export function roll(ctx: LaddersContext, value = rollDie(ctx.random)): Step {
    if (ctx.winner !== null) return { context: ctx, events: [] };
    const who = ctx.turn;
    const a = advance(ctx.squares[who], value);
    const squares = [...ctx.squares] as [number, number];
    squares[who] = a.to;
    const won = a.to === LAST;
    const again = !won && value === 6;
    const events: LaddersEmitted[] = [
        { type: 'rolled', who, value },
        { type: 'moved', who, path: a.path, ride: a.ride, to: a.to, again },
    ];
    if (won) events.push({ type: 'won', who });
    return { context: { ...ctx, squares, lastRoll: value, winner: won ? who : null, turn: again || won ? who : who === 0 ? 1 : 0 }, events };
}
