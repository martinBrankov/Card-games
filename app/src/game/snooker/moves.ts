/** „Снукър“ rules as pure steps: a shot settled → points or a foul, what goes back on the spots, whose turn, the ball on, the end. */
import type { BallPlace, CueShot } from '../cue-kit/online';
import { COLOUR_ID, colourOf, isRed, judge, levelOf, lowestColour, other, redIds, type On, type Player, type ShotResult } from './rules';
import type { SnookerContext, SnookerEmitted } from './types';

export interface Step {
    context: SnookerContext;
    events: SnookerEmitted[];
}

export interface SnookerInput {
    level?: string;
    balls?: BallPlace[];
}

export function createContext(input: SnookerInput = {}): SnookerContext {
    const level = input.level ?? 'medium';
    const { reds } = levelOf(level);
    return {
        level,
        turn: 'player',
        scores: { player: 0, bot: 0 },
        onTable: [...redIds(reds), ...Object.values(COLOUR_ID)],
        on: 'red',
        breakPoints: 0,
        best: { player: 0, bot: 0 },
        ballInHand: true,
        respottedBlack: false,
        winner: null,
        shots: 0,
        lastFoul: null,
        ...(input.balls ? { balls: input.balls } : {}),
    };
}

/** The ball on for a player coming to the table: a red while any are left, then the lowest colour. */
export function onForNewVisit(onTable: readonly number[]): On {
    return onTable.some(isRed) ? 'red' : (lowestColour(onTable) ?? 'black');
}

export function shoot(ctx: SnookerContext, shot?: CueShot): Step {
    const online = shot ? { shot } : {};
    return { context: { ...ctx, ...online, shots: ctx.shots + 1, ballInHand: false }, events: [{ type: 'shot', by: ctx.turn, ...online }] };
}

/** A shot has ended: what it means. */
export function settle(ctx: SnookerContext, result: ShotResult): Step {
    const me = ctx.turn;
    const you = other(me);
    const verdict = judge(ctx.on, result);
    const { foul, penalty, points } = verdict;
    // colours come back while reds are in play (the colour after a red, even the last one) and after every foul
    const respot = result.pocketed.filter((ball) => colourOf(ball) !== null && (foul !== null || ctx.on === 'colour'));
    const onTable = [...ctx.onTable.filter((ball) => !result.pocketed.includes(ball)), ...respot];
    const scores = { ...ctx.scores, [me]: ctx.scores[me] + points };
    if (foul) scores[you] += penalty;
    const keep = !foul && points > 0;
    const breakPoints = keep ? ctx.breakPoints + points : 0;
    const best = { ...ctx.best, [me]: Math.max(ctx.best[me], keep ? breakPoints : ctx.breakPoints) };
    const settled = (respottedBlack: boolean): SnookerEmitted => ({ type: 'settled', by: me, pocketed: result.pocketed, foul, penalty, points, respot, scratch: result.scratch, keep, respottedBlack });

    // the black alone on the table: the first score or foul ends the frame (a tie: the black goes back)
    if (ctx.on === 'black' && (foul !== null || points > 0)) {
        if (scores.player === scores.bot) {
            const context: SnookerContext = { ...ctx, scores, best, onTable: [COLOUR_ID.black], on: 'black', turn: you, breakPoints: 0, ballInHand: true, respottedBlack: true, lastFoul: foul };
            return { context, events: [settled(true)] };
        }
        const winner: Player = scores.player > scores.bot ? 'player' : 'bot';
        const context: SnookerContext = { ...ctx, scores, best, onTable: onTable.filter((ball) => ball !== COLOUR_ID.black), breakPoints, winner, lastFoul: foul };
        return { context, events: [settled(false), { type: 'over', winner, scores, best }] };
    }

    let on: On;
    if (!keep) on = onForNewVisit(onTable);
    else if (ctx.on === 'red') on = 'colour';
    else on = onForNewVisit(onTable);
    const context: SnookerContext = { ...ctx, scores, best, onTable, on, turn: keep ? me : you, breakPoints, ballInHand: result.scratch, lastFoul: foul };
    return { context, events: [settled(false)] };
}

export function newGame(level: string): Step {
    const context = createContext({ level });
    return { context, events: [{ type: 'started', level, reds: levelOf(level).reds }] };
}
