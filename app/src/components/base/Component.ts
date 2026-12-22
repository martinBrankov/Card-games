import type { Container, Texture } from 'pixi.js';
import type { Observable } from 'rxjs';
import { Element, defaultContext, type ElementContext, type PayloadArgs, type Settings, type SignalBus, type SignalMap } from '../../elements';

/** A class that builds an element / component from settings + an injected context. */
export type Buildable<T> = new (settings: never, context: never) => T;

/**
 * Dependencies a component gets (dependency injection): the element context,
 * plus a factory to create its own elements.
 */
export interface ComponentContext extends ElementContext {
    readonly dialogCrest?: Texture;
    create<T>(type: Buildable<T>, settings?: object): T;
}

/** Context for components created without the app (tests, quick experiments). */
export function defaultComponentContext(): ComponentContext {
    const base = defaultContext();
    const context: ComponentContext = {
        ...base,
        create: <T>(type: Buildable<T>, settings?: object) => new (type as unknown as new (s?: object, c?: ElementContext) => T)(settings, context),
    };
    return context;
}

/** Anything with a communication layer. */
interface Commandable<C extends SignalMap> {
    readonly commands: SignalBus<C>;
}

/**
 * A component = several elements working together (chat panel, lobby, hand of cards…).
 * Same three layers as an element: `config` (input), `commands` (communication), `output`.
 *
 * Inside, it creates its elements with `make()` and talks to them only through signals:
 * `tell(element, 'command', payload)` and `listen(element.output.on('event'), handler)`.
 */
export abstract class Component<C extends object, Cmd extends SignalMap = object, Out extends SignalMap = object> extends Element<C, Cmd, Out> {
    protected declare readonly context: ComponentContext;
    /** A part that draws its scene later (a 3D view) sets this; the page waits for it before showing the game. */
    declare readonly sceneReady?: Promise<void>;

    protected constructor(kind: string, defaults: C, settings?: Settings<C>, context?: ComponentContext) {
        super(kind, defaults, settings, context ?? defaultComponentContext());
    }

    /** Create an element through dependency injection (not added to the stage yet). */
    protected make<T extends Container>(type: Buildable<T>, settings?: object): T {
        return this.context.create(type, settings);
    }

    /** The loaded picture of an asset alias, or null (no alias, or the pack lacks it): the component then draws instead. */
    protected loadedTexture(alias: string | null | undefined): Texture | null {
        return alias ? this.context.assets.texture(alias) : null;
    }

    /** Send a command to one of this component's elements. */
    protected tell<M extends SignalMap, K extends keyof M & string>(target: Commandable<M>, type: K, ...args: PayloadArgs<M[K]>): void {
        target.commands.emit(type, ...args);
    }

    /** React to a stream (usually an element's output) for the lifetime of the component. */
    protected listen<T>(stream: Observable<T>, handler: (value: T) => void): void {
        this.addSubscription(stream.subscribe(handler));
    }
}
