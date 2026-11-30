import { Assets, Container } from 'pixi.js';
import { BehaviorSubject } from 'rxjs';
import type { Buildable } from '../../components';
import type { AnyComponent, ComponentClass, GameAsset, GameHost, GameScene, SceneSize } from '../../game';
import type { Injector } from '../di/Injector';

/** Pictures drawn from SVG are rasterized at this resolution (sharp on phone screens). */
const SVG_RESOLUTION = 2;

/**
 * Core's side of the GameHost contract: a game runs inside `view`.
 * - components are built by the (scoped) injector, so they get the theme, assets, overlay…
 * - assets are loaded with Pixi Assets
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

    async load(assets: readonly GameAsset[]): Promise<void> {
        const missing = assets.filter((a) => !Assets.cache.has(a.alias));
        if (!missing.length) return;
        await Assets.load(missing.map((a) => ({ alias: a.alias, src: a.src, data: a.src.endsWith('.svg') ? { resolution: SVG_RESOLUTION } : undefined })));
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
