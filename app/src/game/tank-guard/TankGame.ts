import { TankArena, type Settings } from '../../components';
import { Game } from '../base/Game';
import { GameFactory } from '../base/GameFactory';
import type { GameHost, SceneSize } from '../base/GameHost';
import { TankLogic } from './TankLogic';

type Config = { assetPack: string };
class TankFactory extends GameFactory<Config, TankArena, TankLogic> {
    protected readonly assetRoles = ['tankGuardAtlas', 'tankGuardUnits', 'tankGuardSky'];
    protected readonly eagerAssetRoles = this.assetRoles;
    createComponents() {
        return this.create(TankArena, {
            assets: { atlas: this.asset('tankGuardAtlas'), tanks: this.asset('tankGuardUnits'), sky: this.asset('tankGuardSky') },
        });
    }
    createLogic() {
        return new TankLogic();
    }
}
const BEST = 'tank-guard.best';
export class TankGame extends Game<Config, { restart: void }, { effect: 'shot' | 'boom' | 'power' | 'hurt' | 'win' | 'lose' }> {
    private factory: TankFactory;
    private view!: TankArena;
    private logic!: TankLogic;
    private turn = 0;
    private relative = false;
    private input = { dir: -1, fire: false };
    // Retain a quick tap even if both touch events arrive between animation frames.
    private tap = { dir: -1, fire: false };
    constructor(settings: Settings<Config>, host: GameHost) {
        super('TankGuard', { assetPack: 'gold' }, settings, host);
        this.factory = new TankFactory(host, this.config);
    }
    protected get assetPack() {
        return this.factory.assetPack;
    }
    protected layout(size: SceneSize) {
        this.view.commands.emit('resize', size);
    }
    protected build() {
        this.view = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(this.view);
        this.listen(this.view.output.on('control'), (input) => {
            this.relative = input.relative;
            if (input.turn) this.turn = input.turn;
            if (!this.relative) this.turn = 0;
            this.input = input;
            if (input.dir >= 0) this.tap.dir = input.dir;
            if (input.fire) this.tap.fire = true;
        });
        this.listen(this.view.output.on('pause'), () => {
            if (!this.host.menuOpen) this.logic.send({ type: 'pause' });
        });
        this.listen(this.view.output.on('confirm'), () => {
            if (!this.host.menuOpen) this.logic.send({ type: 'confirm' });
        });
        this.listen(this.host.page.hidden$, (hidden) => {
            if (hidden && this.logic.snapshot?.context.phase === 'active') this.logic.send({ type: 'pause' });
        });
        this.onCommand('restart', () => {
            this.view.commands.emit('release');
            this.logic.send({ type: 'restart' });
        });
    }
    protected run() {
        let best = Number(this.host.storage.get(BEST)) || 0;
        this.listen(this.logic.state$, ({ context: frame }) => {
            if (frame.score > best) {
                best = frame.score;
                this.host.storage.set(BEST, String(best));
            }
            if (frame.phase !== 'active') {
                this.turn = 0;
                this.tap = { dir: -1, fire: false };
                this.view.commands.emit('release');
            }
            this.view.commands.emit('paint', { frame, best });
            if (frame.phase === 'lost' || frame.phase === 'clear')
                this.notify('effect', frame.phase === 'clear' ? 'win' : 'lose');
            else if (frame.sound) this.notify('effect', frame.sound);
        });
        this.logic.start(undefined);
        let last = 0;
        this.listen(this.sceneFrames(), ({ timestamp }) => {
            const dt = last ? (timestamp - last) / 1000 : 0;
            last = timestamp;
            if (this.host.menuOpen) {
                this.turn = 0;
                this.tap = { dir: -1, fire: false };
                this.view.commands.emit('release');
                return;
            }
            const phase = this.logic.snapshot?.context.phase;
            const input = {
                turn: this.turn,
                relative: this.relative,
                dir: this.input.dir >= 0 ? this.input.dir : this.tap.dir,
                fire: this.input.fire || this.tap.fire,
            };
            if (dt && (phase === 'active' || (phase === 'ready' && (input.dir >= 0 || input.fire || input.turn)))) {
                this.turn = 0;
                this.tap = { dir: -1, fire: false };
                this.logic.send({ type: 'frame', dt, input });
            }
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
