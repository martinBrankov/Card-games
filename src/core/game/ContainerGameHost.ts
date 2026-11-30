import { Assets, Container } from 'pixi.js';
import { BehaviorSubject } from 'rxjs';
import type { Buildable } from '../../components';
import { packAsset, type AnyComponent, type AssetPackRequest, type ComponentClass, type GameHost, type GameScene, type SceneSize } from '../../game';
import type { Injector } from '../di/Injector';
import { loadPackManifest } from './assetPacks';

/** Pictures drawn from SVG are rasterized at this resolution (sharp on phone screens). */
const SVG_RESOLUTION = 2;

/**
 * Core's side of the GameHost contract: a game runs inside `view`.
 * - components are built by the (scoped) injector, so they get the theme, assets, overlay…
 * - asset packs are read from `asset-packs/<pack>/pack.json` and loaded with Pixi Assets
 * - the scene size comes from whoever owns `view` (call `resize`)
 */
export class ContainerGameHost implements GameHost {
    readonly view = new Container({ label: 'game' });
    readonly scene: GameScene;
    private readonly size = new BehaviorSubject<SceneSize>({ width: 0, height: 0 });

    constructor(private readonly injector: Injector) {
        this.scene = {
            add: (...components) => this.add(components),
            remove: (...components) => this.remove(components),
            size$: this.size.asObservable(),
        };
    }

    create<S, T extends AnyComponent>(type: ComponentClass<S, T>, settings?: S): T {
        return this.injector.create(type as unknown as Buildable<T>, (settings ?? {}) as object);
    }

    async loadPack({ pack, roles, optional = [] }: AssetPackRequest): Promise<void> {
        const manifest = await loadPackManifest(pack);
        const missing = roles.filter((role) => !manifest.assets[role]);
        if (missing.length) throw new Error(`Пакетът „${pack}“ няма: ${missing.join(', ')}`);

        const toLoad = [...roles, ...optional.filter((role) => manifest.assets[role])]
            .map((role) => ({ alias: packAsset(pack, role), src: manifest.urls[role] }))
            .filter((asset) => !Assets.cache.has(asset.alias));
        if (!toLoad.length) return;
        await Assets.load(toLoad.map((a) => ({ ...a, data: a.src.endsWith('.svg') ? { resolution: SVG_RESOLUTION } : undefined })));
    }

    resize(width: number, height: number): void {
        const current = this.size.value;
        if (current.width !== width || current.height !== height) this.size.next({ width, height });
    }

    dispose(): void {
        this.size.complete();
        if (!this.view.destroyed) this.view.destroy({ children: true });
    }

    private add(components: AnyComponent[]): void {
        this.view.addChild(...components);
    }

    private remove(components: AnyComponent[]): void {
        for (const component of components) if (component.parent === this.view) this.view.removeChild(component);
    }
}
