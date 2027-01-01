import { Assets, Container, getResolutionOfUrl } from 'pixi.js';
import { BehaviorSubject } from 'rxjs';
import { Backdrop, Component, Lobby, Modal, type Buildable } from '../../components';
import type { Theme } from '../../elements';
// game/base directly, not the `game` barrel: the barrel re-exports every game and would put them all in this chunk.
import { packAsset, type AnyComponent, type AssetPackRequest, type ComponentClass, type GameHost, type GameScene, type LoadedPack, type SceneSize } from '../../game/base/GameHost';
import type { GameNetwork, GameNetworkOptions } from '../../game/base/GameNetwork';
import type { GameTable } from '../../game/base/GameTable';
import type { GamePage, GameStorage } from '../../game/base/GameStorage';
import { browserPage, browserStorage } from './browserPage';
import { GameNetworkClient } from '../net/GameNetworkClient';
import { WatchNetwork } from '../net/WatchNetwork';
import { WatchPanel } from '../net/WatchPanel';
import type { PictureQueue } from './PictureQueue';
import type { SceneGate } from './SceneGate';
import type { Injector } from '../di/Injector';
import { Notices } from '../net/Notices';
import { TurnClock } from '../net/TurnClock';
import { THEME } from '../di/tokens';
import { ASSET_PACKS_URL, RENAMED_PACKS, loadPackManifest, packTheme, type AssetPackManifest } from './assetPacks';

/** Pictures drawn from SVG are rasterized at this resolution (sharp on phone screens). */
const SVG_RESOLUTION = 2;

/**
 * Core's side of the GameHost contract: a game runs inside `view`.
 * - components are built by the (scoped) injector, so they get the theme, assets, overlay…
 * - asset packs are read from `asset-packs/<pack>/pack.json` and loaded with Pixi Assets;
 *   a pack's theme replaces the app theme in the game's own scope
 * - the scene size comes from whoever owns `view` (call `resize`)
 */
export class ContainerGameHost implements GameHost {
    readonly view = new Container({ label: 'game' });
    readonly content = this.view.addChild(new Container({ label: 'game-content' }));
    readonly scene: GameScene;
    private readonly size = new BehaviorSubject<SceneSize>({ width: 0, height: 0 });
    private readonly packs = new Map<string, LoadedPack>();
    private readonly networks = new Set<GameNetwork>();
    /** The game's own scope: the pack's theme goes here, not into the app's. */
    private readonly injector: Injector;

    menuOpen = false;
    /** A play page loads the visible pictures first (`App.play`); without it a pack is loaded whole. */
    priority: { pictures: PictureQueue; gate: SceneGate } | null = null;
    /** Something of the page covers the game (an ad): it stands still. */
    covered: (() => boolean) | null = null;
    /** Hears that a level that goes on by itself is over (an ad may show). */
    onLevelBreak: (() => void) | null = null;
    /** The page has its own menu button (set by `launchGame`). */
    pageMenu = false;
    /** Finds the game's table on the server (set by `launchGame` when the page asks for one). */
    findTable: (() => Promise<GameTable & { destroy(): void }>) | null = null;
    private table: { destroy(): void } | null = null;
    /** Somebody only watches: the code of their link (set by `launchGame`). */
    watch: string | null = null;
    private watchPanel: WatchPanel | null = null;

    /**
     * @param storage where the game keeps its data (the browser's storage by default)
     * @param page what the game may know about the page (the browser page by default)
     */
    constructor(parent: Injector, readonly rulesText = '', readonly storage: GameStorage = browserStorage, readonly page: GamePage = browserPage()) {
        this.injector = parent.child();
        this.scene = {
            add: (...components) => this.add(components),
            remove: (...components) => this.remove(components),
            size$: this.size.asObservable(),
        };
    }

    get sceneHeld(): boolean {
        return (this.priority?.gate.held ?? false) || (this.covered?.() ?? false);
    }

    get sceneSize(): SceneSize {
        return this.size.value;
    }

    levelBreak(): void {
        this.onLevelBreak?.();
    }

    async firstScene(): Promise<void> {
        await this.priority?.gate.clear();
    }

    get look(): { glass: boolean; table: boolean; tableLayout: boolean } {
        const look = this.injector.get(THEME).look;
        return { glass: Boolean(look?.glass), table: Boolean(look?.table), tableLayout: Boolean(look?.tableLayout) };
    }

    create<S, T extends AnyComponent>(type: ComponentClass<S, T>, settings?: S): T {
        return this.injector.create(type as unknown as Buildable<T>, (settings ?? {}) as object);
    }

    /** Use the game's own theme, inset and resize stream for the shared menu. */
    openRulesMenu(title: string, restart?: () => void): void {
        if (this.menuOpen || this.view.destroyed) return;
        const dialog = this.injector.create(Modal, {
            texts: { title },
            rulesText: this.rulesText,
            buttons: [...(restart ? [{ label: 'Нова игра', value: 'restart' }] : []), { label: 'Правила', value: 'rules' }, { label: 'Назад', value: 'back', secondary: true }],
            buttonLayout: 'column',
            dismissValue: 'back',
            width: 320,
            textColor: 0xfafbfc,
            assets: { dialog: { fill: 0x191c23, fillAlpha: 0.97, border: 0x878991, borderWidth: 1.5, radius: 16 }, dim: 0.6 },
        });
        this.menuOpen = true;
        this.scene.add(dialog);
        const resize = this.size.subscribe(size => dialog.commands.emit('setScreen', size));
        dialog.once('destroyed', () => {
            this.menuOpen = false;
            resize.unsubscribe();
        });
        dialog.output.on('close').subscribe(value => {
            if (value === 'restart') restart?.();
        });
        dialog.output.on('closed').subscribe(() => dialog.destroy({ children: true }));
    }

    async loadPack({ pack, roles, optional = [], eager = [] }: AssetPackRequest): Promise<LoadedPack> {
        const manifest = await loadPackManifest(pack);
        const missing = roles.filter((role) => !manifest.assets[role]);
        if (missing.length) throw new Error(`Пакетът „${pack}“ няма: ${missing.join(', ')}`);

        const wanted = [...new Set([...roles, ...optional.filter((role) => manifest.assets[role])])];
        const toLoad = wanted.map((role) => ({ alias: packAsset(pack, role), src: manifest.urls[role] })).filter((asset) => !Assets.cache.has(asset.alias));
        if (this.priority) await this.queuePictures(pack, manifest, toLoad, new Set(eager.map((role) => packAsset(pack, role))));
        if (toLoad.length) await Assets.load(toLoad.map((a) => ({ ...a, data: a.src.endsWith('.svg') ? { resolution: SVG_RESOLUTION } : undefined })));

        if (manifest.theme) this.injector.value(THEME, { ...this.injector.get(THEME), ...packTheme(manifest) } as Theme);
        const loaded: LoadedPack = { pack, skin: manifest.skin ?? null, roles: new Set(wanted) };
        this.packs.set(pack, loaded);
        return loaded;
    }

    /** Gives the pictures of known size their empty textures and takes them out of `toLoad`; what stays is loaded at once. */
    private async queuePictures(pack: string, manifest: AssetPackManifest, toLoad: { alias: string; src: string }[], eager: ReadonlySet<string>): Promise<void> {
        const { PICTURE_SIZES } = await import('./pictureSizes.generated');
        const sizes = PICTURE_SIZES[RENAMED_PACKS[pack] ?? pack] ?? {};
        for (const asset of toLoad.splice(0)) {
            const size = sizes[manifest.assets[asset.alias.slice(pack.length + 1)]];
            if (!size || eager.has(asset.alias)) toLoad.push(asset);
            else Assets.cache.set(asset.alias, this.priority!.pictures.texture(asset.src, size[0], size[1], getResolutionOfUrl(asset.src)));
        }
    }

    network(options: GameNetworkOptions): GameNetwork {
        const network = this.watch && options.url ? new WatchNetwork(options.url, this.watch) : new GameNetworkClient(options);
        if (options.url) {
            TurnClock.scene = this.view;
            Notices.host = this;
            this.tellLost(network);
        }
        if (network instanceof WatchNetwork) this.watchPanel = new WatchPanel(network);
        this.networks.add(network);
        return network;
    }

    /** A connection that was there and is lost: every online game says it in the same place, in red. */
    private tellLost(network: GameNetwork): void {
        const line = {};
        let opened = false;
        network.state$.subscribe({
            next: (state) => {
                opened ||= state === 'open';
                if (state === 'reconnecting' && opened) Notices.set(line, { text: 'Връзката прекъсна. Свързваме те отново…', tone: 'error' });
                else if (state === 'open' || state === 'closed') Notices.set(line, null);
            },
            complete: () => Notices.set(line, null),
        });
    }

    async joinTable(): Promise<GameTable | null> {
        if (!this.findTable) return null;
        const table = await this.findTable();
        this.table = table;
        if (this.view.destroyed) table.destroy();
        return table;
    }

    /** Resolves when every part on the scene is drawn (3D views load their scene later: `Component.sceneReady`). */
    async sceneReady(): Promise<void> {
        await Promise.all(this.content.children.map((part) => (part instanceof Component ? part.sceneReady : undefined)));
    }

    packUrl(pack: string): string {
        return `${ASSET_PACKS_URL}${RENAMED_PACKS[pack] ?? pack}/`;
    }

    loadedPack(pack: string): LoadedPack | null {
        return this.packs.get(pack) ?? null;
    }

    resize(width: number, height: number, topInset = 0, controlRightInset?: number): void {
        const current = this.size.value;
        const top = Math.min(topInset, Math.max(0, height - 1));
        const playable = height - top;
        if (current.width === width && current.height === playable && (current.topInset ?? 0) === top && current.controlRightInset === controlRightInset) return;
        if ((current.topInset ?? 0) !== top) {
            this.view.y = top;
            for (const part of this.content.children) {
                if (part instanceof Backdrop) part.commands.emit('setTopInset', top);
            }
        }
        this.size.next({ width, height: playable, topInset: top, controlRightInset });
    }

    dispose(): void {
        this.table?.destroy();
        this.watchPanel?.destroy();
        for (const network of this.networks) network.destroy();
        this.networks.clear();
        if (Notices.host === this) Notices.host = null;
        this.size.complete();
        if (!this.view.destroyed) this.view.destroy({ children: true });
        this.injector.dispose();
    }

    private add(components: AnyComponent[]): void {
        for (const part of components) {
            if (part instanceof Backdrop) part.commands.emit('setTopInset', this.size.value.topInset ?? 0);
            // Dialogs stay sharp above the filtered gameplay and controls.
            (part instanceof Modal || part instanceof Lobby ? this.view : this.content).addChild(part);
        }
    }

    private remove(components: AnyComponent[]): void {
        for (const component of components) {
            if (component.parent === this.view || component.parent === this.content) component.removeFromParent();
        }
    }
}
