/** UI material is independent of the game's asset pack. */
export type GameSkin = 'classic' | 'glass';
const key = 'gamuko.gameSkin';
export function readSkin(): GameSkin {
    const preview = new URLSearchParams(location.search).get('skin');
    if (preview === 'classic' || preview === 'glass') return preview;
    try { return localStorage.getItem(key) === 'glass' ? 'glass' : 'classic'; }
    catch { return 'classic'; }
}
export function saveSkin(value: GameSkin) {
    try { localStorage.setItem(key, value); } catch { /* Links also carry the choice. */ }
}

// One play page owns one game. Do not apply a player's preference to editor previews.
export let glass = false;
export function initGameSkin() {
    glass = readSkin() === 'glass';
    document.documentElement.dataset.skin = glass ? 'glass' : 'classic';
}
