import { ArrowCubeView, Backdrop, type Settings } from '../../components';
import { Game } from '../base/Game';
import { GameFactory } from '../base/GameFactory';
import type { GameHost, SceneSize } from '../base/GameHost';
import { ArrowCubeLogic } from './ArrowCubeLogic';
import { DEFAULT_ARROW_CUBE_CONFIG, type ArrowCubeConfig } from './config';

const BACKGROUND = GameFactory.backgroundRole('arrow-cube');
const SAVE = 'arrow-cube.level.v1';
interface Parts { sky: Backdrop; cube: ArrowCubeView }

/** The board stays transparent over one shared full-screen sky. */
class ArrowCubeFactory extends GameFactory<ArrowCubeConfig, Parts, ArrowCubeLogic> {
    protected readonly assetRoles = [];
    protected readonly optionalAssetRoles = [BACKGROUND];
    createComponents() {
        return {
            sky: this.create(Backdrop, { assets: { background: { fill: 0x080f34, radius: 0 }, cover: this.optionalAsset(BACKGROUND) } }),
            cube: this.create(ArrowCubeView, { texts: this.config.texts }),
        };
    }
    createLogic() { return new ArrowCubeLogic(); }
}

/** Connect the cube's gestures and feedback to a deterministic level. */
export class ArrowCubeGame extends Game<ArrowCubeConfig, { restart: void }, { removed: void; blocked: void; won: void }> {
    private readonly factory: ArrowCubeFactory;
    private parts!: Parts;
    private logic!: ArrowCubeLogic;

    constructor(settings: Settings<ArrowCubeConfig>, host: GameHost) {
        super('ArrowCube', DEFAULT_ARROW_CUBE_CONFIG, settings, host);
        this.factory = new ArrowCubeFactory(host, this.config);
    }
    protected get assetPack() { return this.factory.assetPack; }
    protected build() {
        this.parts = this.factory.createComponents();
        const { sky, cube } = this.parts;
        this.host.scene.add(sky, cube);
        this.logic = this.factory.createLogic();
        this.listen(cube.output.on('action'), (action) => this.logic.send(action));
        this.onCommand('restart', () => this.logic.send({ type: 'restart' }));
        this.listen(this.logic.state$, ({ context }) => {
            cube.commands.emit('frame', context);
            if (context.effect.kind === 'blocked') this.notify('blocked');
            if (context.effect.kind === 'fly') {
                if (context.remaining) this.notify('removed');
                else {
                    this.notify('won');
                    try { localStorage.setItem(SAVE, String(context.level + 1)); } catch { /* private browsing */ }
                }
            }
        });
    }
    protected layout(size: SceneSize) {
        this.parts.sky.commands.emit('setTopInset', size.topInset ?? 0);
        this.parts.sky.commands.emit('setSize', size);
        this.parts.cube.commands.emit('resize', size);
    }
    protected run() {
        let level = 1;
        try {
            const saved = Number(localStorage.getItem(SAVE));
            if (Number.isSafeInteger(saved) && saved > 0) level = saved;
        } catch { /* storage is optional */ }
        this.logic.start({ level });
    }
    protected teardown() {
        this.logic?.destroy();
        if (!this.parts) return;
        const { sky, cube } = this.parts;
        this.host.scene.remove(sky, cube);
        cube.destroy();
        sky.destroy();
    }
}
