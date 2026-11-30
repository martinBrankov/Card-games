import { COMPONENTS } from './components';
import { ELEMENTS } from './elements';
import { GAME_ENTRIES } from './games';
import type { LibraryEntry } from './types';

export * from './types';
export { PHONE } from './games';

/** Everything the canvas shows, level by level (elements → components → games), like the app's packages. */
export const LIBRARY: LibraryEntry[] = [...ELEMENTS, ...COMPONENTS, ...GAME_ENTRIES];

export function entry(id: string): LibraryEntry | null {
    return LIBRARY.find((e) => e.id === id) ?? null;
}
