import { SamuraiView, type SamuraiTexts, type Settings } from '../../components';
import { SAMURAI_TEXTS } from './config';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { GameFactory } from '../base/GameFactory';
import { SamuraiLogic } from './SamuraiLogic';
import { bets, pay, offers, tiers, ranks, type Action } from './moves';
interface Config {
    assetPack: string;
    texts: SamuraiTexts;
}
class Factory extends GameFactory<Config, SamuraiView, SamuraiLogic> {
    protected readonly assetRoles = ['castle', 'lake', 'warrior', 'title', ...ranks.map((_, i) => String(i)), 'palm'].map(
        (id) => 'samurai' + id,
    );
    protected readonly eagerAssetRoles = this.assetRoles;
    createComponents() {
        return this.create(SamuraiView, { art: this.assetRoles.map((role) => this.asset(role)), bets, pay, offers, tiers, ranks, texts: this.config.texts });
    }
    createLogic() {
        return new SamuraiLogic();
    }
}
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export class SamuraiGame extends Game<Config, { restart: void }, { spin: void; win: void; bonus: void; click: void }> {
    private factory: Factory;
    private view!: SamuraiView;
    private logic!: SamuraiLogic;
    override get canRestartFromMenu(): boolean {
        return this.logic.snapshot?.context.phase === 'idle';
    }

    constructor(settings: Settings<Config>, host: GameHost) {
        super('Samurai', { assetPack: 'gold', texts: SAMURAI_TEXTS }, settings, host);
        this.factory = new Factory(host, this.config);
    }
    protected get assetPack() {
        return this.factory.assetPack;
    }
    protected build() {
        this.view = this.factory.createComponents();
        this.host.scene.add(this.view);
        this.logic = this.factory.createLogic();
        this.listen(this.view.output.on('action'), (a) => {
            this.logic.send({ type: 'action', a: a as Action });
            this.notify('click');
        });
        this.onCommand('restart', () => this.logic.send({ type: 'restart', seed: seed() }));
    }
    protected layout(size: SceneSize) {
        this.view.commands.emit('resize', size);
    }
    protected run() {
        this.logic.start({ seed: seed() });
        let last = 0,
            phase = 'idle';
        this.listen(this.sceneFrames(), ({ timestamp }) => {
            const dt = Math.min(0.09, (timestamp - last) / 1000);
            last = timestamp;
            if (this.host.menuOpen) return;
            if (this.host.page.hidden) return;
            if (this.logic.snapshot!.context.phase !== 'idle') this.logic.send({ type: 'tick', dt });
            const state = this.logic.snapshot!.context;
            if (state.phase !== phase) {
                if (state.phase === 'spin') this.notify('spin');
                if (state.phase === 'show' && state.won) this.notify('win');
                if (['intro', 'big', 'outro'].includes(state.phase)) this.notify('bonus');
                phase = state.phase;
            }
            this.view.commands.emit('frame', { state, t: timestamp / 1000 });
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
