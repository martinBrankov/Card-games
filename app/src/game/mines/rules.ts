/**
 * Pure „Мини“ rules (the casino game): Square boards hide a number of mines; open tiles one by one – every safe tile
 * raises the multiplier (the fair odds of getting this far × 0,97), a mine loses the bet; take the win at any time.
 */

export const TILES = 25;
export const SIZE = 5;
/** What a pick returns on average (the house keeps the rest). */
export const RETURN = 0.97;

/** The multiplier after `safe` safe tiles with `mines` mines (1 before any). */
export function multiplier(safe: number, mines: number, tiles = TILES): number {
    if (safe <= 0) return 1;
    let fair = 1;
    for (let i = 0; i < safe; i++) fair *= (tiles - i) / (tiles - mines - i);
    return Math.floor(Math.round(RETURN * 100) * fair) / 100;
}

/** `count` different tiles for the mines, from a random source (the game's). */
export function placeMines(count: number, random: () => number, total = TILES): number[] {
    const tiles = Array.from({ length: total }, (_, i) => i);
    for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    return tiles.slice(0, count).sort((a, b) => a - b);
}
