import { animationFrames } from 'rxjs';
import { setup, assign } from 'xstate';
import type { Settings } from '../../components';
import { WildView } from '../../components/WildView';
import type { Controls, Valley } from '../../components/wild/valley';
import { Game } from '../base/Game';
import { GameLogic } from '../base/GameLogic';
import type { GameHost, SceneSize } from '../base/GameHost';
import { GameFactory } from '../base/GameFactory';
import { fresh, pause, tick } from './moves';
import { WILD_TEXTS } from './config';

const machine = setup({
    types: { context: {} as Valley, events: {} as { type: 'frame'; keys: Controls; dt: number } | { type: 'pause' } | { type: 'restart' } },
}).createMachine({
    id: 'wild',
    context: () => fresh(),
    on: {
        frame: { actions: assign(({ context, event }) => tick(context, event.dt, event.keys)) },
        pause: { actions: assign(({ context }) => pause(context)) },
        restart: { actions: assign(() => fresh()) },
    },
});
class WildLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
type Config = { assetPack: string };
class WildFactory extends GameFactory<Config, WildView, WildLogic> {
    protected readonly assetRoles = [];
    createComponents() {
        return this.create(WildView, { texts: WILD_TEXTS, models: this.host.packUrl('wild') });
    }
    createLogic() {
        return new WildLogic();
    }
}
/** Wire the catalog host to the same valley simulation as wolf.html. */
export class WildGame extends Game<Config, { restart: void }, { hunt: void; win: void; howl: void }> {
    private factory: WildFactory;
    private view!: WildView;
    private logic!: WildLogic;
    constructor(settings: Settings<Config>, host: GameHost) {
        super('Wild', { assetPack: 'gold' }, settings, host);
        this.factory = new WildFactory(host, this.config);
    }
    protected get assetPack() {
        return this.factory.assetPack;
    }
    protected build() {
        this.view = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(this.view);
        this.listen(this.view.output.on('action'), (type) => { if (!this.host.menuOpen) this.logic.send({ type }); });
        this.onCommand('restart', () => this.logic.send({ type: 'restart' }));
    }
    protected layout(size: SceneSize) {
        this.view.commands.emit('resize', size);
    }
    protected run() {
        let last = 0;
        this.listen(this.view.output.on('controls'), (keys) => {
            const before = this.logic.snapshot!.context;
            this.logic.send({ type: 'frame', keys, dt: this.dt });
            const after = this.logic.snapshot!.context;
            if (after.phase === 'won') this.notify('win');
            else if (after.kills[0] > before.kills[0]) this.notify('hunt');
            if (after.howl > before.howl) this.notify('howl');
        });
        this.listen(this.logic.state$, (s) => this.view.commands.emit('frame', s.context));
        this.logic.start(undefined);
        this.listen(animationFrames(), ({ timestamp }) => {
            this.dt = last ? Math.min(0.08, (timestamp - last) / 1000) : 0;
            last = timestamp;
            if (this.host.menuOpen) return;
            this.view.commands.emit('sample', this.dt);
        });
    }
    private dt = 0;
    protected teardown() {
        this.logic?.destroy();
        if (this.view) {
            this.host.scene.remove(this.view);
            this.view.destroy();
        }
    }
}
