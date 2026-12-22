/** „Лавровият проход“: which levels are open and their best stars, kept in this browser. */
import { readJson, writeJson, type GameStorage } from '../base/GameStorage';

/** Where the levels opened and their best stars are kept (this browser only). */
const PROGRESS_KEY = 'laurel-pass.progress';
/** Stars for a won level by the base left: 9–10 → 3, 5–8 → 2, else 1. */
const STARS = [{ base: 90, stars: 3 }, { base: 50, stars: 2 }];

/** The levels the player opened (1 = only the first), the best stars of each and the last one played. */
export interface StageProgress {
    opened: number;
    stars: number[];
    last: number;
}

/** The opened levels and stars kept on this device (a fresh start when there are none). */
export function loadProgress(storage: GameStorage): StageProgress {
    const saved = readJson<Partial<StageProgress> | null>(storage, PROGRESS_KEY, null);
    return { opened: Math.max(1, saved?.opened ?? 1), stars: Array.isArray(saved?.stars) ? saved.stars : [], last: Math.max(0, saved?.last ?? 0) };
}

export function saveProgress(storage: GameStorage, progress: StageProgress): void {
    writeJson(storage, PROGRESS_KEY, progress);
}

/** Stars for a won level by the base left. */
export function starsFor(base: number): number {
    return STARS.find((s) => base >= s.base)?.stars ?? 1;
}

/** ★★☆ */
export const starText = (stars: number) => '★'.repeat(stars) + '☆'.repeat(3 - stars);
