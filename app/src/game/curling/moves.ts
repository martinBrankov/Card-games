/**
 * „Кърлинг“ as pure steps: after each throw the stones in play are kept; turns alternate; after the eighth stone
 * the end is scored, the hammer moves, the next end starts – or the game ends (an extra end on a tie). When it is
 * the bot's turn its throw is planned here (a seeded search on a headless sheet).
 */
import { botThrow } from './bot';
import { ENDS, STONES, scoreEnd } from './rules';
import type { Stone, Team, Throw } from './sheet';
import type { CurlingContext, CurlingEmitted } from './types';

export interface Step {
    context: CurlingContext;
    events: CurlingEmitted[];
}

export interface CurlingInput {
    level?: string;
    seed?: number;
    /** Skip planning the bot's throws (tests that feed the stones). */
    noBot?: boolean;
}

const other = (t: Team): Team => (t === 'player' ? 'bot' : 'player');
const same = (context: CurlingContext): Step => ({ context, events: [] });

/** Plans the bot's throw when it is its turn. */
function withPlan(ctx: CurlingContext, events: CurlingEmitted[], noBot = false): Step {
    if (ctx.winner || ctx.turn !== 'bot' || noBot) return { context: { ...ctx, plan: null }, events };
    const b = botThrow(ctx.stones, ctx.level, ctx.seed);
    events.push({ type: 'aim', plan: b.throw });
    return { context: { ...ctx, plan: b.throw, seed: b.seed }, events };
}

export function createContext(input: CurlingInput = {}): CurlingContext {
    // the bot has the hammer in the first end: the player throws first
    return { level: input.level ?? 'easy', end: 0, ends: [], stones: [], thrown: { player: 0, bot: 0 }, turn: 'player', hammer: 'bot', plan: null, seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)), winner: null };
}

export function newGame(_ctx: CurlingContext, level: string, seed?: number): Step {
    return withPlan(createContext({ level, seed }), [{ type: 'started', level }]);
}

const totals = (ends: [number, number][]) => ends.reduce((t, e) => [t[0] + e[0], t[1] + e[1]] as [number, number], [0, 0] as [number, number]);

/** A throw is over: the stones in play now. */
/** At a table of the server: a stone leaves the hand; where it stops comes with `thrown`. */
export function throwStone(ctx: CurlingContext, t: Throw, at = 0): Step {
    if (ctx.winner || ctx.moving) return same(ctx);
    return { context: { ...ctx, moving: { throw: t, sweeps: [], at } }, events: [{ type: 'thrown', team: ctx.turn, throw: t }] };
}

export function sweep(ctx: CurlingContext, on: boolean, frame: number): Step {
    const { moving } = ctx;
    if (!moving) return same(ctx);
    const last = moving.sweeps.at(-1);
    if (moving.sweeps.length >= 40 || (last?.on ?? false) === on || frame < (last?.frame ?? 0)) return same(ctx);
    return { context: { ...ctx, moving: { ...moving, sweeps: [...moving.sweeps, { on, frame }] } }, events: [{ type: 'sweep', on, frame }] };
}

/** A throw is over: the stones in play now. */
export function thrown(ctx: CurlingContext, stones: Stone[], noBot = false): Step {
    if (ctx.winner) return same(ctx);
    ctx = ctx.moving ? { ...ctx, moving: null } : ctx;
    const count = { ...ctx.thrown, [ctx.turn]: ctx.thrown[ctx.turn] + 1 };
    const events: CurlingEmitted[] = [];
    if (count.player < STONES || count.bot < STONES) {
        return withPlan({ ...ctx, stones, thrown: count, turn: other(ctx.turn) }, events, noBot);
    }
    // the end is over
    const result = scoreEnd(stones);
    const row: [number, number] = result.team === 'player' ? [result.points, 0] : result.team === 'bot' ? [0, result.points] : [0, 0];
    const ends = [...ctx.ends, row];
    events.push({ type: 'end', team: result.team, points: result.points, end: ctx.end });
    const [p, b] = totals(ends);
    if (ends.length >= ENDS && p !== b) {
        const winner: Team = p > b ? 'player' : 'bot';
        events.push({ type: 'over', winner, player: p, bot: b });
        return { context: { ...ctx, stones, thrown: count, ends, winner, plan: null }, events };
    }
    // the side that scored throws first next end (the other gets the hammer); a blank end keeps it
    const hammer = result.team ? other(result.team) : ctx.hammer;
    return withPlan({ ...ctx, end: ctx.end + 1, ends, stones: [], thrown: { player: 0, bot: 0 }, hammer, turn: other(hammer) }, events, noBot);
}
