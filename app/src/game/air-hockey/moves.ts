/** „Аерохокей“ rules as pure steps: goals, who serves, the end. */
import { GOALS_TO_WIN, otherSide, type Side } from './rules';
import type { AirHockeyContext, AirHockeyEmitted } from './types';

export interface Step {
    context: AirHockeyContext;
    events: AirHockeyEmitted[];
}

export interface AirHockeyInput {
    level?: string;
}

export function createContext(input: AirHockeyInput = {}): AirHockeyContext {
    return { level: input.level ?? 'medium', score: { player: 0, bot: 0 }, serve: 'player', winner: null };
}

export function goal(ctx: AirHockeyContext, scorer: Side): Step {
    if (ctx.winner) return { context: ctx, events: [] };
    const score = { ...ctx.score, [scorer]: ctx.score[scorer] + 1 };
    const serve = otherSide(scorer);
    const winner = score[scorer] >= GOALS_TO_WIN ? scorer : null;
    const events: AirHockeyEmitted[] = [{ type: 'goal', scorer, score, serve }];
    if (winner) events.push({ type: 'over', winner, score });
    return { context: { ...ctx, score, serve, winner }, events };
}

export function newGame(level: string): Step {
    return { context: createContext({ level }), events: [{ type: 'started', level }] };
}
