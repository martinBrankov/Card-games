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

// What a play page makes of the choice (glass, the Emerald table, classic) is core's `pageLook`:
// the parts get it through the theme, never from a global here.
