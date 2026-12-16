import type { Container } from 'pixi.js';
import type { Buildable } from '@app/components';
import type { Injector } from '@app/core/di/Injector';
import type { GoldSkin } from '@app/game';

/** The three levels of the app, in the same order as its packages. */
export type Level = 'elements' | 'components' | 'games';

export const LEVEL_NAMES: Record<Level, string> = { elements: 'Елементи', components: 'Компоненти', games: 'Игри' };

/** The gold skin, loaded once from the `gold` pack: parts made with `create` get its theme. */
export interface GoldKit {
    skin: GoldSkin;
    create<T extends object>(type: Buildable<T>, settings?: object): T;
    /** Card back + 52 faces from the pack, for `PlayingCardAssets`. */
    cards: { back: string; faces: Record<string, string>; style: 'classic' };
}

/** What an entry gets to build its frame. */
export interface BuildContext {
    /** Create an element / component with the app's default theme (dependency injection, like the app). */
    create<T extends object>(type: Buildable<T>, settings?: object): T;
    /** The gold skin, or null when the pack could not be loaded. */
    gold: GoldKit | null;
    /** A scope of the design tool's injector (disposed with the frame) – games launch in it. */
    injector: Injector;
}

/** A built frame content. */
export interface Built {
    view: Container;
    width: number;
    height: number;
    /** Resolves when the content is complete (a game has loaded and laid out). */
    ready?: Promise<void>;
    /** A game's state machine now: its state and tags (the phase), for scenes. */
    state?(): { value: unknown; tags: string[] } | undefined;
    /** Root under which parts are addressed (default: `view`). */
    root?: Container;
    dispose?(): void;
}

/**
 * One thing on the canvas: an element, a component or a game of the app, shown with the
 * real class from `app/src` (same code, same look). `file` tells the agent where to change it.
 */
export interface LibraryEntry {
    /** `<level>/<name>`, e.g. `components/hand`; the address in design.json. */
    id: string;
    level: Level;
    /** Class name in the app. */
    name: string;
    /** Source file, relative to the repo root. */
    file: string;
    /** Games load their code on demand, so they build asynchronously. */
    build(ctx: BuildContext): Built | Promise<Built>;
}
