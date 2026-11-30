import { COMPONENTS } from './components';
import { ELEMENTS } from './elements';
import { GAME_ENTRIES } from './games';
import type { LibraryEntry } from './types';

export * from './types';
export { PHONE } from './games';
export { sceneEntry } from './scenes';

/** Everything the canvas shows, level by level (elements → components → games), like the app's packages. */
export const LIBRARY: LibraryEntry[] = [...ELEMENTS, ...COMPONENTS, ...GAME_ENTRIES];

export function entry(id: string): LibraryEntry | null {
    return LIBRARY.find((e) => e.id === id) ?? null;
}

/** A page of the canvas (like a Figma page): one per package of the app, one per game. */
export interface Page {
    id: string;
    name: string;
}

/** Elements, components, then each game on its own page. */
export const PAGES: Page[] = [
    { id: 'elements', name: 'Елементи' },
    { id: 'components', name: 'Компоненти' },
    ...GAME_ENTRIES.map((game) => ({ id: game.id, name: `Игра: ${game.name}` })),
];

/** The page an entry is on: its package, or its own page for a game. */
export function pageOf(e: LibraryEntry): string {
    return e.level === 'games' ? baseFrameId(e.id) : e.level;
}

/** `games/belot` for a scene frame `games/belot@s1`; other ids unchanged. */
export function baseFrameId(id: string): string {
    return id.split('@')[0];
}

/** The page of a frame id (scenes are on their game's page). */
export function pageOfId(id: string): string | null {
    const e = entry(baseFrameId(id));
    return e ? pageOf(e) : null;
}
