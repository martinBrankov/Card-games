import { Subscription, animationFrames, filter, type Observable } from 'rxjs';
import { SignalBus, mergeConfig, type PayloadArgs, type Settings, type SignalMap } from '../../components';
import { GameLogic } from './GameLogic';
import type { GameTable } from './GameTable';
import { forViewer } from './viewerTexts';
import type { AnyComponent, AssetPackRequest, GameHost, SceneSize } from './GameHost';

let nextNumber = 1;
/** Stands for the watched player's name until the other names are in place (it may look like one of them). */
const WATCHED = ['\u0001', '\u0002'] as const;

/** Changes every text of a config, in place: the factory and the parts read the same object. `made`: also those its functions make. */
function rewriteIn(value: object, change: (text: string) => string, made = false, seen = new Set<object>()): void {
    if (seen.has(value)) return;
    seen.add(value);
    const fields = value as Record<string, unknown>;
    for (const [key, inner] of Object.entries(fields)) {
        if (typeof inner === 'string') {
            const text = change(inner);
            if (text !== inner) fields[key] = text;
        } else if (made && typeof inner === 'function' && !Object.getOwnPropertyDescriptor(inner, 'prototype')) {
            fields[key] = (...args: unknown[]) => {
                const text = (inner as (...args: unknown[]) => unknown)(...args);
                return typeof text === 'string' ? change(text) : text;
            };
        } else if (inner && typeof inner === 'object' && (Array.isArray(inner) || Object.getPrototypeOf(inner) === Object.prototype)) rewriteIn(inner, change, made, seen);
    }
}

/** Puts the players' names (also written in capitals) in a text. */
function renamer(names: ReadonlyMap<string, string>): (text: string) => string {
    if (!names.size) return (text) => text;
    const pattern = new RegExp([...names.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    return (text) => text.replace(pattern, (name) => names.get(name)!);
}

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
        // A game at a table of the server first finds its players; their names take the places of the computer's.
        const table = await this.host.joinTable?.();
        if (this.destroyed) return;
        if (table) this.namePlayers(table.names, table.watching);
        this.onlineTable = table ?? null;
        this.build();
        if (table) this.sitAt(table);
        const visibleSize$ = this.host.scene.size$.pipe(filter((size) => size.width > 0 && size.height > 0));
        this.listen(visibleSize$, (size) => this.layout(size));
        await this.host.firstScene?.();
        if (this.destroyed) return;
        this.state = 'running';
        this.run();
    }

    /** The names of the people in the game's texts; `watching`: they speak about this player instead of to them. */
    protected namePlayers(names: readonly (readonly [string, string])[], watching?: string): void {
        const all = new Map(names.flatMap(([from, to]) => [[from, to], [from.toUpperCase(), to.toUpperCase()]]));
        if (watching === undefined) return void (all.size && rewriteIn(this.config, renamer(all)));
        all.set(WATCHED[0], watching).set(WATCHED[1], watching.toUpperCase());
        const rename = renamer(all);
        rewriteIn(this.config, (text) => rename(forViewer(text, ...WATCHED)), true);
    }

    /** The game is played with other people at a table of the server. */
    protected onlineTable: GameTable | null = null;

    protected get spectating(): boolean {
        return this.onlineTable?.watching !== undefined;
    }

    /** Play at a table of the server: the logic's machine runs there. A game with other rules than a `GameLogic` overrides this. */
    protected sitAt(table: GameTable): void {
        const { logic } = this as unknown as { logic?: unknown };
        if (!(logic instanceof GameLogic)) throw new Error(`${this.kind}: no table for this game`);
        logic.joinTable(table);
        this.listen(logic.side$, (side) => this.takeSide(side));
    }

    /**
     * At a table of the server everybody is „the player“ of the game, but the colours are shared out: this player has
     * the ones of `side` (0 = the player's against the computer), the player `s` places further those of `side + s`.
     * A game with colours repaints its parts here; the players' places on the screen stay.
     */
    protected takeSide(_side: number): void {}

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

    /** Every frame of the screen, except while the scene waits for its pictures (`GameHost.sceneHeld`). */
    protected sceneFrames(): ReturnType<typeof animationFrames> {
        return animationFrames().pipe(filter(() => !this.host.sceneHeld));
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
