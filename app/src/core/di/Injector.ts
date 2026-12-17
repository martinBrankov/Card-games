import type { Buildable, ComponentContext } from '../../components';
import type { SignalBus } from '../../elements';
import { Token } from './Token';
import { ASSETS, APP_BUS, DIALOG_CREST, OVERLAY, SCREEN, THEME } from './tokens';

export { Token };

type Factory<T> = (injector: Injector) => T;

interface Provider<T> {
    factory: Factory<T>;
    singleton: boolean;
}

/** Runs for every element / component an injector creates. */
export type CreateHook = (instance: object) => void;

/**
 * Dependency injection container.
 *
 * - Services are registered by token (`value`, `singleton`, `transient`) and read with `get`.
 * - Elements and components are built with `create(Type, settings)`: their context
 *   (theme, assets, overlay, factory…) is injected; giving an `id` connects them to the app bus.
 * - `child()` makes a scope (e.g. one screen) that falls back to its parent and is disposed with it.
 */
export class Injector {
    private readonly providers = new Map<Token<unknown>, Provider<unknown>>();
    private readonly instances = new Map<Token<unknown>, unknown>();
    private readonly hooks: CreateHook[] = [];
    private readonly created: { destroy(): void; destroyed?: boolean }[] = [];

    constructor(private readonly parent: Injector | null = null) {}

    // ---------------------------------------------------------------- registration

    /** A ready-made value. */
    value<T>(token: Token<T>, value: T): this {
        this.providers.set(token, { factory: () => value, singleton: true });
        this.instances.set(token, value);
        return this;
    }

    /** Created on first use, then shared. */
    singleton<T>(token: Token<T>, factory: Factory<T>): this {
        this.providers.set(token, { factory, singleton: true });
        return this;
    }

    /** Created on every `get`. */
    transient<T>(token: Token<T>, factory: Factory<T>): this {
        this.providers.set(token, { factory, singleton: false });
        return this;
    }

    // ---------------------------------------------------------------- lookup

    get<T>(token: Token<T>): T {
        const provider = this.providers.get(token) as Provider<T> | undefined;
        if (!provider) {
            if (this.parent) return this.parent.get(token);
            throw new Error(`Injector: nothing registered for ${token}`);
        }
        if (!provider.singleton) return provider.factory(this);
        if (!this.instances.has(token)) this.instances.set(token, provider.factory(this));
        return this.instances.get(token) as T;
    }

    has(token: Token<unknown>): boolean {
        return this.providers.has(token) || (this.parent?.has(token) ?? false);
    }

    /** A scope: own registrations, falls back to this injector. */
    child(): Injector {
        return new Injector(this);
    }

    // ---------------------------------------------------------------- elements & components

    /** Call `hook` for every element / component created here or in child scopes. */
    onCreate(hook: CreateHook): () => void {
        this.hooks.push(hook);
        return () => this.hooks.splice(this.hooks.indexOf(hook), 1);
    }

    /**
     * Build an element / component with its context injected.
     * With `settings.id` it is also connected to the app bus under that id.
     */
    create<T extends object>(type: Buildable<T>, settings: object = {}): T {
        const Ctor = type as unknown as new (settings: object, context: ComponentContext) => T;
        const instance = new Ctor(settings, this.componentContext());
        const id = (settings as { id?: string }).id;
        if (id && this.has(APP_BUS)) (instance as unknown as { connect(bus: SignalBus, id: string): void }).connect(this.get(APP_BUS), id);
        this.track(instance);
        this.runHooks(instance);
        return instance;
    }

    /** Destroy everything this scope created and its disposable services. */
    dispose(): void {
        for (const el of this.created.splice(0).reverse()) if (!el.destroyed) el.destroy();
        for (const value of this.instances.values()) {
            const d = value as { dispose?: () => void };
            if (this.parent && typeof d.dispose === 'function') d.dispose();
        }
        this.instances.clear();
    }

    private componentContext(): ComponentContext {
        return {
            theme: this.get(THEME),
            dialogCrest: this.has(DIALOG_CREST) ? this.get(DIALOG_CREST) : undefined,
            assets: this.get(ASSETS),
            overlay: this.has(OVERLAY) ? this.get(OVERLAY) : null,
            screen: this.has(SCREEN) ? this.get(SCREEN) : null,
            create: (type, settings) => this.create(type as Buildable<object>, settings) as never,
        };
    }

    /** Scopes remember what they created, so dispose() can clean up. The root scope doesn't. */
    private track(instance: object): void {
        if (!this.parent || typeof (instance as { destroy?: unknown }).destroy !== 'function') return;
        this.created.push(instance as { destroy(): void; destroyed?: boolean });
        if (this.created.length > 500) {
            const alive = this.created.filter((c) => !c.destroyed);
            this.created.length = 0;
            this.created.push(...alive);
        }
    }

    private runHooks(instance: object): void {
        for (const hook of this.hooks) hook(instance);
        this.parent?.runHooks(instance);
    }
}
