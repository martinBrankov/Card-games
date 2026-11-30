import type { Container } from 'pixi.js';
import type { Buildable } from '../../components';
import type { Injector } from '../di/Injector';
import type { Stage } from '../Stage';

export interface StoryContext {
    /** Scoped injector: everything created here is disposed when the story closes. Services via `injector.get(TOKEN)`. */
    injector: Injector;
    stage: Stage;
    /** Create an element / component (dependency injection). With `id` it joins the app bus. */
    create<T extends object>(type: Buildable<T>, settings?: object): T;
    /** Write a line to the log panel. */
    log(text: string): void;
    /** Add a button to the action bar (only while this story is open). Returns the DOM button. */
    action(label: string, fn: () => void | Promise<void>): HTMLButtonElement;
}

export interface StoryInstance {
    /** What to show. Added to the stage for you. */
    view: Container;
    /** Position things for the current stage size. Default: center `view`. */
    layout?(width: number, height: number): void;
    /** Extra cleanup. `view` and everything created through the context are destroyed automatically. */
    destroy?(): void;
}

/**
 * One entry in the showcase menu.
 * New story: `src/core/showcase/stories/<name>.story.ts`, then add it to `stories/index.ts`.
 */
export interface Story {
    /** Stable id, used in the URL (#story=<id>). */
    id: string;
    name: string;
    /** Menu section. */
    group?: string;
    create(ctx: StoryContext): StoryInstance;
}
