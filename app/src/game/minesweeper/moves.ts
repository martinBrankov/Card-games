import { LEVELS, countAround, flood, layMines, neighbours } from './rules';
import type { MinesContext, MinesEmitted } from './types';

/** Every change to a game as a pure function: context in → next context + announcements out. */
export interface Step {
    context: MinesContext;
    events: MinesEmitted[];
}

export interface MinesInput {
    level?: string;
    random?: () => number;
    /** Fixed mines (tests): the field is laid already. */
    field?: boolean[];
}

export function createContext(input: MinesInput = {}): MinesContext {
    const level = LEVELS[input.level ?? ''] ? input.level! : 'easy';
    const { rows, cols, mines } = LEVELS[level];
    const size = rows * cols;
    const field = input.field ? [...input.field] : [];
    return {
        level,
        rows,
        cols,
        mines: input.field ? input.field.filter(Boolean).length : mines,
        field,
        counts: field.length ? countAround(field, rows, cols) : [],
        revealed: new Array<boolean>(size).fill(false),
        flags: new Array<boolean>(size).fill(false),
        exploded: null,
        startedAt: null,
        finishedAt: null,
    };
}

export function newGame(level: string): Step {
    const context = createContext({ level });
    return { context, events: [{ type: 'started', level: context.level, rows: context.rows, cols: context.cols, mines: context.mines }] };
}

const unchanged = (ctx: MinesContext): Step => ({ context: ctx, events: [] });
export const over = (ctx: MinesContext) => ctx.finishedAt !== null;
export const won = (ctx: MinesContext) => ctx.exploded === null && ctx.revealed.filter(Boolean).length === ctx.rows * ctx.cols - ctx.mines;
export const lost = (ctx: MinesContext) => ctx.exploded !== null;
export const flagsLeft = (ctx: MinesContext) => ctx.mines - ctx.flags.filter(Boolean).length;

/**
 * Opens a closed cell (the first one lays the mines around it); a mine ends the game.
 * On an open number whose flags around are complete it opens the rest around it („chord“).
 */
export function reveal(ctx: MinesContext, cell: number, random: () => number = Math.random, now = Date.now()): Step {
    if (over(ctx) || cell < 0 || cell >= ctx.rows * ctx.cols || ctx.flags[cell]) return unchanged(ctx);
    let c = ctx;
    if (!c.field.length) {
        const field = layMines({ rows: c.rows, cols: c.cols, mines: c.mines }, cell, random);
        c = { ...c, field, counts: countAround(field, c.rows, c.cols), startedAt: now };
    } else if (c.startedAt === null) c = { ...c, startedAt: now };
    let targets = [cell];
    if (c.revealed[cell]) {
        // an open number: when its flags are all placed, open everything else around it
        const around = neighbours(cell, c.rows, c.cols);
        const closed = around.filter((n) => !c.revealed[n] && !c.flags[n]);
        const flagged = around.filter((n) => c.flags[n]).length;
        targets = closed.length && flagged === c.counts[cell] ? closed : [];
    }
    if (!targets.length) return c === ctx ? unchanged(ctx) : { context: c, events: [] };
    const mine = targets.find((t) => c.field[t]);
    if (mine !== undefined) {
        const revealed = [...c.revealed];
        revealed[mine] = true;
        const context = { ...c, revealed, exploded: mine, finishedAt: now };
        return { context, events: [{ type: 'exploded', cell: mine }, { type: 'lost' }] };
    }
    const revealed = [...c.revealed];
    const opened: number[] = [];
    for (const t of targets) for (const o of flood(t, c.counts, revealed, c.flags, c.rows, c.cols)) {
        revealed[o] = true;
        opened.push(o);
    }
    let context: MinesContext = { ...c, revealed };
    const events: MinesEmitted[] = [{ type: 'revealed', cells: opened }];
    if (won(context)) {
        // every mine gets its flag
        context = { ...context, flags: context.field.map(Boolean), finishedAt: now };
        events.push({ type: 'won', time: now - (context.startedAt ?? now) });
    }
    return { context, events };
}

/** Puts or takes a flag on a closed cell. */
export function flag(ctx: MinesContext, cell: number): Step {
    if (over(ctx) || cell < 0 || cell >= ctx.rows * ctx.cols || ctx.revealed[cell]) return unchanged(ctx);
    const flags = [...ctx.flags];
    flags[cell] = !flags[cell];
    return { context: { ...ctx, flags }, events: [{ type: 'flagged', cell, on: flags[cell] }] };
}
