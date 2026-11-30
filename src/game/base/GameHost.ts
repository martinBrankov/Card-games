import type { Observable } from 'rxjs';
import type { Component } from '../../components';

/** Any component. The game puts only components on the scene, never elements. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyComponent = Component<any, any, any>;

/** A component class (`new (settings, context)`); the context is injected by the host. */
export type ComponentClass<S, T extends AnyComponent> = new (settings?: S, context?: never) => T;

/** A file the game needs before its components are built. */
export interface GameAsset {
    /** Name the components use, e.g. 'blackjack/felt'. */
    alias: string;
    /** URL relative to the page, e.g. 'assets/blackjack/felt.svg'. */
    src: string;
}

export interface SceneSize {
    width: number;
    height: number;
}

/** The part of the screen a game draws on. */
export interface GameScene {
    add(...components: AnyComponent[]): void;
    remove(...components: AnyComponent[]): void;
    /** The current size on subscribe, then every change. */
    readonly size$: Observable<SceneSize>;
}

/**
 * Everything a game needs from the app. The game package defines it and core implements it,
 * so the game never imports core (dependency inversion).
 */
export interface GameHost {
    /** Build a component with its dependencies injected (theme, assets, overlay…). */
    create<S, T extends AnyComponent>(type: ComponentClass<S, T>, settings?: S): T;
    /** Load files by alias; resolves when all of them are ready. */
    load(assets: readonly GameAsset[]): Promise<void>;
    readonly scene: GameScene;
}
