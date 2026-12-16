/** „Мини“ as pure steps: the bank, the bet, a round of opened tiles, taking the win. */
import { CASINO_BETS, START_BALANCE, startBalance, stepBet } from '../casino-kit/bank';
import { SIZE, multiplier } from './rules';
import type { CasinoMinesContext, CasinoMinesEmitted } from './types';

export interface Step {
    context: CasinoMinesContext;
    events: CasinoMinesEmitted[];
}

export interface CasinoMinesInput {
    balance?: number;
    bet?: number;
    size?: number;
    mineCount?: number;
}

export const MINE_COUNTS: readonly number[] = [3, 5, 10];

export const maxMines = (size: number) => size * size - 1;
const validSize = (size: number) => Number.isInteger(size) && size >= 3 && size <= 9;

export function createContext(input: CasinoMinesInput = {}): CasinoMinesContext {
    const size = validSize(input.size ?? 0) ? input.size! : SIZE;
    return {
        size,
        balance: startBalance(input.balance, CASINO_BETS[0]),
        bet: CASINO_BETS.includes(input.bet ?? -1) ? (input.bet as number) : CASINO_BETS[0],
        mineCount: Number.isInteger(input.mineCount) ? Math.min(maxMines(size), Math.max(1, input.mineCount!)) : 3,
        mines: [],
        opened: [],
        hit: null,
        playing: false,
        lastWin: null,
    };
}

export const broke = (ctx: CasinoMinesContext) => ctx.balance < CASINO_BETS[0] && !ctx.playing;
export const winNow = (ctx: CasinoMinesContext) => Math.floor(ctx.bet * multiplier(ctx.opened.length, ctx.mineCount, ctx.size ** 2));

/** A round: the bet leaves the bank, the mines (from the game) are hidden. */
export function start(ctx: CasinoMinesContext, mines: readonly number[]): Step {
    if (ctx.playing || ctx.balance < ctx.bet) return { context: ctx, events: [{ type: 'denied' }] };
    const valid = [...new Set(mines)].filter((i) => Number.isInteger(i) && i >= 0 && i < ctx.size ** 2);
    if (valid.length !== ctx.mineCount) return { context: ctx, events: [{ type: 'denied' }] };
    const context = { ...ctx, balance: ctx.balance - ctx.bet, mines: valid.slice(0, ctx.mineCount), opened: [], hit: null, playing: true, lastWin: null };
    return { context, events: [{ type: 'started', balance: context.balance }] };
}

/** Takes the win into the bank and ends the round. */
export function cash(ctx: CasinoMinesContext): Step {
    if (!ctx.playing || !ctx.opened.length) return { context: ctx, events: [] };
    const win = winNow(ctx);
    const balance = ctx.balance + win;
    return { context: { ...ctx, balance, playing: false, lastWin: win }, events: [{ type: 'cashed', win, balance, mines: ctx.mines, cleared: ctx.opened.length === ctx.size ** 2 - ctx.mineCount }] };
}

/** Opens a tile: a mine ends the round (the bet is lost); a safe tile raises the multiplier – the last one cashes in. */
export function open(ctx: CasinoMinesContext, index: number): Step {
    if (!ctx.playing || !Number.isInteger(index) || ctx.opened.includes(index) || index < 0 || index >= ctx.size ** 2) return { context: ctx, events: [] };
    if (ctx.mines.includes(index)) {
        const context = { ...ctx, hit: index, playing: false, lastWin: 0 };
        const events: CasinoMinesEmitted[] = [{ type: 'exploded', index, mines: ctx.mines }];
        if (broke(context)) events.push({ type: 'broke' });
        return { context, events };
    }
    const next = { ...ctx, opened: [...ctx.opened, index] };
    const events: CasinoMinesEmitted[] = [{ type: 'opened', index, safe: next.opened.length, multiplier: multiplier(next.opened.length, ctx.mineCount, ctx.size ** 2) }];
    if (next.opened.length === ctx.size ** 2 - ctx.mineCount) {
        const done = cash(next);
        return { context: done.context, events: [...events, ...done.events] };
    }
    return { context: next, events };
}

export function betStep(ctx: CasinoMinesContext, step: number): Step {
    const bet = stepBet(CASINO_BETS, ctx.bet, step);
    return bet === ctx.bet ? { context: ctx, events: [] } : { context: { ...ctx, bet }, events: [{ type: 'betChanged', bet }] };
}

export function setMines(ctx: CasinoMinesContext, count: number, size = ctx.size): Step {
    return validSize(size) && Number.isInteger(count) && count >= 1 && count <= maxMines(size) && !ctx.playing ? { context: { ...ctx, size, mineCount: count, mines: [], opened: [], hit: null, lastWin: null }, events: [] } : { context: ctx, events: [] };
}

export function refill(ctx: CasinoMinesContext): Step {
    if (!broke(ctx)) return { context: ctx, events: [] };
    return { context: { ...ctx, balance: START_BALANCE }, events: [{ type: 'refilled', balance: START_BALANCE }] };
}
