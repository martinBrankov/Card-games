import type { Container } from 'pixi.js';
import type { Core } from '../core/Core';
import type { Stage } from '../stage/Stage';

export interface StoryContext {
    stage: Stage;
    core: Core;
    /** Write a line to the log panel at the bottom. */
    log(text: string): void;
    /**
     * Add a button to the action bar under the toolbar (only while this story is open).
     * Returns the DOM button, e.g. to change its text.
     */
    action(label: string, fn: () => void | Promise<void>): HTMLButtonElement;
}

export interface StoryInstance {
    /** What to show. Added to the stage for you. */
    view: Container;
    /** Position things for the current stage size. Default: center `view`. */
    layout?(width: number, height: number): void;
    /** Extra cleanup. `view` is destroyed automatically. */
    destroy?(): void;
}

/**
 * One entry in the showcase list.
 * To add a component: create `src/showcase/stories/<name>.story.ts`
 * exporting a Story, then add it to `src/showcase/stories/index.ts`.
 */
export interface Story {
    /** Stable id, used in the URL (#story=<id>). */
    id: string;
    /** Name shown in the list. */
    name: string;
    /** Section in the list. */
    group?: string;
    create(ctx: StoryContext): StoryInstance;
}
