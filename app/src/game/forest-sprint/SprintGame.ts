import { animationFrames, fromEvent } from 'rxjs';
import { SprintView, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { GameFactory } from '../base/GameFactory';
import { SprintLogic } from './SprintLogic';
import { score, type Action } from './moves';
interface Config {
    assetPack: string;
    lite: boolean;
}
class SprintFactory extends GameFactory<Config, SprintView, SprintLogic> {
    protected readonly assetRoles = [];
    protected readonly optionalAssetRoles = ['sprintTitle', 'runnerAcorn'];
    createComponents() {
        return this.create(SprintView, {
            lite: this.config.lite,
            title: this.optionalAsset('sprintTitle') ?? '',
            nut: this.optionalAsset('runnerAcorn') ?? '',
        });
    }
    createLogic() {
        return new SprintLogic();
    }
}
export class SprintGame extends Game<Config, { restart: void }, { collect: void; hit: void; jump: void }> {
    private factory: SprintFactory;
    private view!: SprintView;
    private logic!: SprintLogic;
    private best = 0;
    constructor(settings: Settings<Config>, host: GameHost) {
        super('ForestSprint', { assetPack: 'gold', lite: false }, settings, host);
        this.factory = new SprintFactory(host, this.config);
        try {
            this.best = Number(localStorage.getItem('forest-sprint.best')) || 0;
        } catch {
            /* optional */
        }
    }
    protected get assetPack() {
        return this.factory.assetPack;
    }
    protected build() {
        this.view = this.factory.createComponents();
        this.host.scene.add(this.view);
        this.logic = this.factory.createLogic();
        this.listen(this.view.output.on('action'), (a) => this.input(a));
        this.onCommand('restart', () => this.logic.send({ type: 'restart' }));
        this.listen(fromEvent(document, 'visibilitychange'), () => {
            if (document.hidden && this.logic.snapshot?.context.phase === 'running') this.input('pause');
        });
    }
    private input(action: Action) {
        const c = this.logic.snapshot?.context;
        if (action === 'up' && c?.phase === 'running' && !c.y) this.notify('jump');
        this.logic.send({ type: 'input', action });
    }
    protected layout(size: SceneSize) {
        this.view.commands.emit('resize', size);
    }
    protected run() {
        this.logic.start({ seed: Math.floor(Math.random() * 4294967296) });
        let last = 0,
            previous = this.logic.snapshot!.context;
        this.listen(animationFrames(), ({ timestamp }) => {
            const dt = last ? Math.min(0.1, (timestamp - last) / 1000) : 0;
            last = timestamp;
            const before = this.logic.snapshot!.context;
            if (before.phase === 'running') this.logic.send({ type: 'frame', dt });
            const c = this.logic.snapshot!.context;
            if ((c.phase === 'paused' || c.phase === 'over') && previous === c) return;
            if (c.nuts > previous.nuts) this.notify('collect');
            if (c.hearts < previous.hearts) this.notify('hit');
            if (c.phase === 'over' && score(c) > this.best) {
                this.best = score(c);
                try {
                    localStorage.setItem('forest-sprint.best', String(this.best));
                } catch {
                    /* optional */
                }
            }
            previous = c;
            this.view.commands.emit('frame', { ...c, best: this.best, score: score(c) });
        });
    }
    protected teardown() {
        this.logic?.destroy();
        if (this.view) {
            this.host.scene.remove(this.view);
            this.view.destroy();
        }
    }
}
