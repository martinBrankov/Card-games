/**
 * „Боулинг“ as pure steps: a roll's result (which pins are down after it) goes into the rolls, decides whether
 * the pins are set up again (a new frame, or a bonus roll after a strike / spare in the tenth) and ends the game
 * after the tenth frame.
 */
import { FRAMES, PINS, gameOver, scoreOf } from './rules';
import type { BowlingContext, BowlingEmitted } from './types';

export interface Step {
    context: BowlingContext;
    events: BowlingEmitted[];
}

export interface BowlingInput {
    level?: string;
}

const allUp = (): boolean[] => Array.from({ length: PINS }, () => true);
const same = (context: BowlingContext): Step => ({ context, events: [] });

export function createContext(input: BowlingInput = {}): BowlingContext {
    return { level: input.level ?? 'easy', rolls: [], frame: 0, ball: 0, standing: allUp(), over: false };
}

export function newGame(_ctx: BowlingContext, level: string): Step {
    return { context: createContext({ level }), events: [{ type: 'started', level }, { type: 'reset' }] };
}

/** A roll is over: `down` = which pins are down now (those already down count as down). */
export function rolled(ctx: BowlingContext, down: boolean[]): Step {
    if (ctx.over) return same(ctx);
    const before = ctx.standing.filter(Boolean).length;
    const standing = ctx.standing.map((up, i) => up && !down[i]);
    const left = standing.filter(Boolean).length;
    const count = before - left;
    const rolls = [...ctx.rolls, count];
    const strike = before === PINS && left === 0;
    const spare = !strike && left === 0;
    const events: BowlingEmitted[] = [{ type: 'rolled', count, strike, spare, frame: ctx.frame }];
    let next: BowlingContext = { ...ctx, rolls, standing };
    if (gameOver(rolls)) {
        events.push({ type: 'over', score: scoreOf(rolls) });
        return { context: { ...next, over: true }, events };
    }
    const tenth = ctx.frame === FRAMES - 1;
    if (!tenth) {
        if (strike || ctx.ball === 1) {
            next = { ...next, frame: ctx.frame + 1, ball: 0, standing: allUp() };
            events.push({ type: 'reset' });
        } else next = { ...next, ball: 1 };
        return { context: next, events };
    }
    // the tenth frame: pins stand up again after each mark
    if (left === 0) {
        next = { ...next, standing: allUp() };
        events.push({ type: 'reset' });
    }
    return { context: { ...next, ball: ctx.ball + 1 }, events };
}
