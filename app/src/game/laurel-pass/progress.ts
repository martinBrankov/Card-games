/** „Лавровият проход“: which levels are open and their best stars, kept in this browser. */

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

/** localStorage that never throws (private mode, tests in Node). */
export function loadProgress(): StageProgress {
    try {
        const saved = JSON.parse(globalThis.localStorage?.getItem(PROGRESS_KEY) ?? 'null') as Partial<StageProgress> | null;
        return { opened: Math.max(1, saved?.opened ?? 1), stars: Array.isArray(saved?.stars) ? saved.stars : [], last: Math.max(0, saved?.last ?? 0) };
    } catch {
        return { opened: 1, stars: [], last: 0 };
    }
}

export function saveProgress(progress: StageProgress): void {
    try {
        globalThis.localStorage?.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
        // nowhere to keep it: the levels stay open for this visit only
    }
}

/** Stars for a won level by the base left. */
export function starsFor(base: number): number {
    return STARS.find((s) => base >= s.base)?.stars ?? 1;
}

/** ★★☆ */
export const starText = (stars: number) => '★'.repeat(stars) + '☆'.repeat(3 - stars);
