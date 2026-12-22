/**
 * What the casino games share (Рулетка, Слот, Колело на късмета, Кено, Бинго, Скратч, Полет): the chips a
 * player starts with, the bets, a bet step, and the bank kept on the device per game. Pure except the
 * storage helpers (which only the games call with `host.storage`, never the logic).
 */
import { readJson, writeJson, type GameStorage } from '../base/GameStorage';

/** A new bank, and what „Нови жетони“ fills it with. */
export const START_BALANCE = 1000;
/** The bets of a round, smallest first. */
export const CASINO_BETS: readonly number[] = [10, 20, 50, 100, 200, 500];

/** The next bet of `bets` up or down from `bet` (`step` ±1); stays at the ends. */
export function stepBet(bets: readonly number[], bet: number, step: number): number {
    const at = bets.indexOf(bet);
    const i = Math.max(0, Math.min(bets.length - 1, (at < 0 ? 0 : at) + Math.sign(step)));
    return bets[i];
}

/** A bank from storage, or a new one (a saved bank below `min` starts again). */
export function startBalance(saved: number | undefined, min: number): number {
    return saved !== undefined && Number.isFinite(saved) && saved >= min ? Math.floor(saved) : START_BALANCE;
}

/** The bank kept on this device under `key` (undefined = none yet, or no storage). */
export function loadBank(storage: GameStorage, key: string): number | undefined {
    const saved = Number(storage.get(key));
    return Number.isFinite(saved) && saved > 0 ? saved : undefined;
}

export function saveBank(storage: GameStorage, key: string, balance: number): void {
    storage.set(key, String(balance));
}

/** „1,5“ – a multiplier as written in Bulgarian. */
export function times(m: number): string {
    return String(Math.round(m * 100) / 100).replace('.', ',');
}

/** „12 500“ – chips with a thin space between thousands. */
export function chips(n: number): string {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Numbers a player picked last time under `key` (Кено, Лото), or undefined. */
export function loadPicks(storage: GameStorage, key: string): number[] | undefined {
    const saved = readJson<unknown>(storage, key, null);
    return Array.isArray(saved) ? saved.filter((n): n is number => typeof n === 'number') : undefined;
}

export function savePicks(storage: GameStorage, key: string, picks: number[]): void {
    writeJson(storage, key, picks);
}
