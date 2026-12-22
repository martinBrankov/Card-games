import { Subscription, filter, type Observable } from 'rxjs';
import { SignalBus, mergeConfig, type PayloadArgs, type Settings, type SignalMap } from '../../components';
import type { AnyComponent, AssetPackRequest, GameHost, SceneSize } from './GameHost';

let nextNumber = 1;

/**
 * A game. It decides which components are on the scene (through its factory), runs the
 * game logic (an XState machine) and connects the two:
 * component output → logic events, logic announcements → component commands.
 *
 * Same three layers as elements and components:
 * `config` (input), `commands` (communication), `output` (what happened in the game).
 *
 * Lifecycle: `start()` loads the asset pack, builds the components, then runs the logic.
 */
export abstract class Game<C extends object, Cmd extends SignalMap = object, Out extends SignalMap = object> {
    readonly id: string;
    /** Communication layer. */
    readonly commands = new SignalBus<Cmd>();
    /** Output layer. */
    readonly output = new SignalBus<Out>();

    /** Input layer. */
    protected config: C;
    private readonly subscriptions = new Subscription();
    private state: 'new' | 'loading' | 'running' | 'destroyed' = 'new';

    protected constructor(
        readonly kind: string,
        defaults: C,
        settings: Settings<C> = {} as Settings<C>,
        protected readonly host: GameHost,
    ) {
        const { id, ...config } = settings;
        this.id = id ?? `${kind.toLowerCase()}-${nextNumber++}`;
        this.config = mergeConfig(defaults, config as never);
    }

    get isRunning(): boolean {
        return this.state === 'running';
    }

    /** The game has its own menu (the page's menu button opens it with the `menu` command). */
    get hasMenu(): boolean {
        return this.ownMenu;
    }

    /** Whether the shared menu can offer a local restart. */
    get canRestartFromMenu(): boolean {
        return this.isRunning;
    }

    get destroyed(): boolean {
        return this.state === 'destroyed';
    }

    /** Load the assets, build the components, start the logic. */
    async start(): Promise<void> {
        if (this.state !== 'new') return;
        this.state = 'loading';
        await this.host.loadPack(this.assetPack);
        if (this.destroyed) return;
        this.build();
        const visibleSize$ = this.host.scene.size$.pipe(filter((size) => size.width > 0 && size.height > 0));
        this.listen(visibleSize$, (size) => this.layout(size));
        this.state = 'running';
        this.run();
    }

    /** Join a shared bus: its signals with `target: id` become commands, output goes out with `source: id`. */
    connect(bus: SignalBus, id: string = this.id): this {
        this.listen(bus.to(id), (s) => this.commands.send({ type: s.type, payload: s.payload, source: s.source }));
        this.listen(this.output.signals$, (s) => bus.send({ type: s.type, payload: s.payload, source: id }));
        return this;
    }

    destroy(): void {
        if (this.destroyed) return;
        this.state = 'destroyed';
        this.cancelDelays();
        this.subscriptions.unsubscribe();
        this.teardown();
        this.commands.close();
        this.output.close();
    }

    // ---------------------------------------------------------------- for subclasses

    /** The asset pack to load before `build()` (usually the factory's request). */
    protected abstract get assetPack(): AssetPackRequest;

    /** Get the components and the logic from the factory, put the components on the scene, wire them. */
    protected abstract build(): void;

    /** Place the components for the scene size. Called after `build()` and on every resize. */
    protected abstract layout(size: SceneSize): void;

    /** Start the logic. */
    protected abstract run(): void;

    /** Stop the logic and remove the components. */
    protected abstract teardown(): void;

    protected onCommand<K extends keyof Cmd & string>(type: K, handler: (payload: Cmd[K]) => void): void {
        this.listen(this.commands.on(type), handler);
    }

    protected notify<K extends keyof Out & string>(type: K, ...args: PayloadArgs<Out[K]>): void {
        this.output.emit(type, ...args);
    }

    /** React to a stream for the lifetime of the game. */
    protected listen<T>(stream: Observable<T>, handler: (value: T) => void): void {
        this.subscriptions.add(stream.subscribe(handler));
    }

    /**
     * Run `fn` after `ms`, unless `cancelDelays()` (a new game / round) or `destroy()` comes first.
     * For the effects of one round: a dealt card landing, a banner after a pause. Never use
     * `listen(timer(…))` for them – it lives as long as the game, so it fires on the next table.
     * A plain `setTimeout`, so the design tool's pause freezes it.
     */
    protected afterDelay(ms: number, fn: () => void): void {
        const handle = setTimeout(() => {
            this.roundDelays.delete(handle);
            if (!this.destroyed) fn();
        }, ms);
        this.roundDelays.add(handle);
    }

    /** Forget every `afterDelay` still waiting. */
    protected cancelDelays(): void {
        for (const handle of this.roundDelays) clearTimeout(handle);
        this.roundDelays.clear();
    }

    private readonly roundDelays = new Set<ReturnType<typeof setTimeout>>();

    /**
     * A game with its own menu calls this in `build()`: the page's menu button opens it (`menu` command) and, where
     * the page has that button (`host.pageMenu`), the game's own MENU button is not shown.
     */
    protected useMenu(button: AnyComponent | null, open: () => void): void {
        this.ownMenu = true;
        if (button && this.host.pageMenu) button.visible = false;
        this.listen((this.commands as unknown as SignalBus<{ menu: void }>).on('menu'), open);
    }

    private ownMenu = false;
}
