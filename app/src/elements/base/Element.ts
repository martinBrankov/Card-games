import { Container } from 'pixi.js';
import { Subscription, type Unsubscribable } from 'rxjs';
import { SignalBus, type PayloadArgs, type SignalMap } from './SignalBus';
import { changesNothing, mergeConfig, type DeepPartial } from './config';
import { defaultContext, type ElementContext } from './context';
import { CLASSIC_LOOK, DEFAULT_GLASS, type GlassLook, type UiLook } from './look';

/** What you pass when creating an element: any part of its config, plus an optional id. */
export type Settings<C> = DeepPartial<C> & { id?: string };

const counters = new Map<string, number>();

function nextId(kind: string): string {
    const n = (counters.get(kind) ?? 0) + 1;
    counters.set(kind, n);
    return `${kind.charAt(0).toLowerCase()}${kind.slice(1)}-${n}`;
}

/**
 * Base class of every element (and component). Three layers:
 *
 * - **Input layer** – `config`: assets per state, texts, sizes. Given in the constructor,
 *   changed later with `configure()`.
 * - **Communication layer** – `commands`: signals from outside that control the element
 *   (`button.commands.emit('setDisabled', true)`).
 * - **Output layer** – `output`: signals the element sends about itself
 *   (`button.output.on('press').subscribe(…)`).
 *
 * Elements never reference each other; they talk only through these buses
 * (directly, or through a shared bus after `connect()`).
 *
 * Subclasses: build their children in the constructor, register command handlers with
 * `onCommand()`, then call `this.render()` at the end of their constructor.
 */
export abstract class Element<C extends object, Cmd extends SignalMap = object, Out extends SignalMap = object> extends Container {
    /** Unique id; used as address on a shared bus. */
    readonly id: string;
    /** Communication layer. */
    readonly commands = new SignalBus<Cmd>();
    /** Output layer. */
    readonly output = new SignalBus<Out>();

    /** Input layer. */
    protected config: C;
    protected readonly context: ElementContext;
    private readonly subscriptions = new Subscription();

    protected constructor(kind: string, defaults: C, settings: Settings<C> = {} as Settings<C>, context?: ElementContext) {
        super({ label: kind });
        const { id, ...config } = settings;
        this.id = id ?? nextId(kind);
        this.label = `${kind}:${this.id}`;
        this.config = mergeConfig(defaults, config as DeepPartial<C>);
        this.context = context ?? defaultContext();
    }

    /** The page's UI material (classic, glass, the Emerald table), from the theme. */
    protected get uiLook(): UiLook {
        return this.context.theme.look ?? CLASSIC_LOOK;
    }

    /** The glass look to draw with: the page's, or the default preset where glass is drawn anyway (previews). */
    protected get frost(): GlassLook {
        return this.uiLook.glass ?? DEFAULT_GLASS;
    }

    /** Input layer at runtime: merge new settings and redraw (nothing is drawn again when they change nothing). */
    configure(settings: DeepPartial<C>): this {
        if (changesNothing(this.config, settings)) return this;
        this.config = mergeConfig(this.config, settings);
        this.onConfigure();
        this.render();
        return this;
    }

    /** Read-only copy of the current configuration. */
    get settings(): Readonly<C> {
        return this.config;
    }

    /**
     * Join a shared bus under `id`:
     * signals on the bus with `target === id` arrive as commands,
     * output signals are re-sent on the bus with `source = id`.
     */
    connect(bus: SignalBus, id: string = this.id): this {
        this.addSubscription(bus.to(id).subscribe((s) => this.commands.send({ type: s.type, payload: s.payload, source: s.source })));
        this.addSubscription(this.output.signals$.subscribe((s) => bus.send({ type: s.type, payload: s.payload, source: id })));
        return this;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        if (this.destroyed) return;
        this.subscriptions.unsubscribe();
        this.commands.close();
        this.output.close();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- for subclasses

    /** Draw everything from `config` and the current state. */
    protected abstract render(): void;

    /** Hook after `configure()` – rebuild things that depend on config (sizes, texts). */
    protected onConfigure(): void {}

    /** Handle a command (communication layer). */
    protected onCommand<K extends keyof Cmd & string>(type: K, handler: (payload: Cmd[K]) => void): void {
        this.addSubscription(this.commands.on(type).subscribe(handler));
    }

    /** Send an output signal. */
    protected notify<K extends keyof Out & string>(type: K, ...args: PayloadArgs<Out[K]>): void {
        this.output.emit(type, ...args);
    }

    /** Keep a subscription until the element is destroyed. */
    protected addSubscription(sub: Unsubscribable | (() => void)): void {
        this.subscriptions.add(typeof sub === 'function' ? sub : () => sub.unsubscribe());
    }
}
