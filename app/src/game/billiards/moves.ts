/** „Билярд“ rules as pure steps: a shot settled → fouls, groups, whose turn, the end. */
import type { BallPlace, CueShot } from '../cue-kit/online';
import { BALLS, foulOf, groupOf, other, otherGroup, type BallGroup, type Player, type ShotResult } from './rules';
import type { BilliardsContext, BilliardsEmitted } from './types';

export interface Step {
    context: BilliardsContext;
    events: BilliardsEmitted[];
}

export interface BilliardsInput {
    level?: string;
    balls?: BallPlace[];
}

export function createContext(input: BilliardsInput = {}): BilliardsContext {
    return { level: input.level ?? 'medium', turn: 'player', groups: { player: null, bot: null }, onTable: [...BALLS], breakShot: true, ballInHand: false, winner: null, reason: null, shots: 0, lastFoul: null, ...(input.balls ? { balls: input.balls } : {}) };
}

/** Balls of `group` still on the table. */
export function left(ctx: BilliardsContext, group: BallGroup | null): number {
    return group ? ctx.onTable.filter((n) => groupOf(n) === group).length : ctx.onTable.filter((n) => n !== 8).length;
}

export function shoot(ctx: BilliardsContext, shot?: CueShot): Step {
    const online = shot ? { shot } : {};
    return { context: { ...ctx, ...online, shots: ctx.shots + 1, ballInHand: false }, events: [{ type: 'shot', by: ctx.turn, ...online }] };
}

/** A shot has ended: what it means. */
export function settle(ctx: BilliardsContext, result: ShotResult): Step {
    const me = ctx.turn;
    const group = ctx.groups[me];
    const mineBefore = left(ctx, group);
    const foul = foulOf(result, group, group ? mineBefore : 1);
    const events: BilliardsEmitted[] = [];
    let onTable = ctx.onTable.filter((n) => !result.pocketed.includes(n));
    let respot8 = false;
    if (result.pocketed.includes(8)) {
        if (ctx.breakShot) {
            // the 8 on the break goes back to the foot spot
            onTable = [...onTable, 8];
            respot8 = true;
        } else {
            const win = !foul && group !== null && mineBefore === 0;
            const winner: Player = win ? me : other(me);
            const reason = win ? 'eight' : foul ? 'eightFoul' : 'eightEarly';
            const context = { ...ctx, onTable, winner, reason, breakShot: false, lastFoul: foul } as BilliardsContext;
            events.push({ type: 'settled', by: me, pocketed: result.pocketed, foul, scratch: result.scratch, respot8: false, groups: ctx.groups, keep: false });
            events.push({ type: 'over', winner, reason });
            return { context, events };
        }
    }
    let groups = ctx.groups;
    if (!group && !foul && !ctx.breakShot) {
        const first = result.pocketed.find((n) => n !== 8);
        if (first !== undefined) {
            const g = groupOf(first) as BallGroup;
            groups = me === 'player' ? { player: g, bot: otherGroup(g) } : { player: otherGroup(g), bot: g };
            events.push({ type: 'groups', player: groups.player as BallGroup });
        }
    }
    const mine = groups[me];
    const potted = result.pocketed.filter((n) => n !== 8 && (mine === null || groupOf(n) === mine));
    const keep = !foul && potted.length > 0;
    const turn = keep ? me : other(me);
    const context: BilliardsContext = { ...ctx, onTable, groups, turn, breakShot: false, ballInHand: foul !== null, lastFoul: foul };
    events.unshift({ type: 'settled', by: me, pocketed: result.pocketed, foul, scratch: result.scratch, respot8, groups, keep });
    return { context, events };
}

export function newGame(level: string): Step {
    return { context: createContext({ level }), events: [{ type: 'started', level }] };
}
