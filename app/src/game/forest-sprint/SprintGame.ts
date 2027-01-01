import { readNumber } from '../base/GameStorage';
import { SprintView, type Settings, type SprintTexts } from '../../components';
import { SPRINT_TEXTS } from './config';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { GameFactory } from '../base/GameFactory';
import { SprintLogic } from './SprintLogic';
import { score, type Action } from './moves';
interface Config {
    assetPack: string;
    lite: boolean;
    texts: SprintTexts;
}
/** The best score on this device. */
const BEST_KEY = 'forest-sprint.best';

class SprintFactory extends GameFactory<Config, SprintView, SprintLogic> {
    protected readonly assetRoles = [];
    protected readonly optionalAssetRoles = ['sprintTitle', 'sprintCoin', 'rabbitHeart'];
    createComponents() {
        return this.create(SprintView, {
            lite: this.config.lite,
            models: this.host.packUrl('forest-sprint'),
            title: this.optionalAsset('sprintTitle') ?? '',
            coin: this.optionalAsset('sprintCoin') ?? '',
            heart: this.optionalAsset('rabbitHeart') ?? '',
            texts: this.config.texts,
        });
    }
    createLogic() {
        return new SprintLogic();
    }
}
export class SprintGame extends Game<Config, { restart: void }, { collect: void; heart: void; hit: void; jump: void; land: void; step: void; slide: void; running: boolean; over: void }> {
    private factory: SprintFactory;
    private view!: SprintView;
    private logic!: SprintLogic;
    private best = 0;
    constructor(settings: Settings<Config>, host: GameHost) {
        super('ForestSprint', { assetPack: 'gold', lite: false, texts: SPRINT_TEXTS }, settings, host);
        this.factory = new SprintFactory(host, this.config);
        this.best = readNumber(host.storage, BEST_KEY);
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
        this.listen(this.host.page.hidden$, (hidden) => {
            if (hidden && this.logic.snapshot?.context.phase === 'running') this.input('pause');
        });
    }
    private input(action: Action) {
        if (this.host.menuOpen) return;
        const c = this.logic.snapshot?.context;
        this.logic.send({ type: 'input', action });
        const next = this.logic.snapshot!.context;
        if (c && next.vy > 0 && c.vy <= 0) this.notify('jump');
        if (c && next.slide && !c.slide) this.notify('slide');
    }
    protected layout(size: SceneSize) {
        this.view.commands.emit('resize', size);
    }
    protected run() {
        this.logic.start({ seed: Math.floor(Math.random() * 4294967296) });
        let last = 0,
            previous = this.logic.snapshot!.context;
        this.listen(this.sceneFrames(), ({ timestamp }) => {
            const dt = last ? Math.min(0.1, (timestamp - last) / 1000) : 0;
            last = timestamp;
            if (this.host.menuOpen) return;
            const before = this.logic.snapshot!.context;
            if (before.phase === 'running') this.logic.send({ type: 'frame', dt });
            const c = this.logic.snapshot!.context;
            if ((c.phase === 'paused' || c.phase === 'over') && previous === c) return;
            if (c.phase !== previous.phase) {
                this.notify('running', c.phase === 'running');
                if (c.phase === 'over') this.notify('over');
            }
            if (c.phase === 'running' && !c.y) {
                if (before.y > 0) this.notify('land');
                else if (!c.slide && Math.floor(c.time * 4) !== Math.floor(before.time * 4)) this.notify('step');
            }
            if (c.coins > previous.coins) this.notify('collect');
            if (c.hearts > previous.hearts && previous.phase === 'running') this.notify('heart');
            if (c.hearts < previous.hearts) this.notify('hit');
            if (c.phase === 'over' && score(c) > this.best) {
                this.best = score(c);
                this.host.storage.set(BEST_KEY, String(this.best));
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
