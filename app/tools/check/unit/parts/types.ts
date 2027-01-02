import type { Container } from 'pixi.js';
import type { Buildable } from '@app/components';
import type { GoldSkin } from '@app/game';

/** The gold skin, loaded once from the `gold` pack: parts made with `create` get its theme. */
export interface GoldKit {
    skin: GoldSkin;
    create<T extends object>(type: Buildable<T>, settings?: object): T;
    /** Card back + 52 faces from the pack, for `PlayingCardAssets`. */
    cards: { back: string; faces: Record<string, string>; style: 'classic' };
}

/** What an entry gets to build its samples. */
export interface BuildContext {
    /** Create an element / component with the app's default theme (dependency injection, like the app). */
    create<T extends object>(type: Buildable<T>, settings?: object): T;
    gold: GoldKit | null;
}

export interface Built {
    view: Container;
    width: number;
    height: number;
}

/** One element or component of the app with its samples. */
export interface PartEntry {
    /** `<level>/<name>`, e.g. `components/hand`. */
    id: string;
    level: 'elements' | 'components';
    /** Class name in the app. */
    name: string;
    /** Source file, relative to the repo root. */
    file: string;
    build(ctx: BuildContext): Built;
}
