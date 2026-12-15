import { animationFrames } from 'rxjs';
import { setup, assign } from 'xstate';
import { defineGame, type GameSettings } from '../base/GameEntry';
import { ExpeditionView } from '../../components/ExpeditionView';
import type { Input, State, Mode } from '../../components/expeditions/world';
import { Game } from '../base/Game';
import { GameLogic } from '../base/GameLogic';
import type { GameHost, SceneSize } from '../base/GameHost';
import { GameFactory } from '../base/GameFactory';
import { fresh, pause, step } from './moves';

const machine = setup({
    types: {
        context: {} as State,
        input: {} as Mode,
        events: {} as { type: 'frame'; keys: Input; dt: number } | { type: 'pause' } | { type: 'restart' },
    },
}).createMachine({
    id: 'expeditions',
    context: ({ input }) => fresh(input),
    on: {
        frame: { actions: assign(({ context, event }) => step(context, event.keys, event.dt)) },
        pause: { actions: assign(({ context }) => pause(context)) },
        restart: { actions: assign(({ context }) => fresh(context.mode)) },
    },
});
class ExpeditionLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
type Config = { assetPack: string };
class ExpeditionFactory extends GameFactory<Config, ExpeditionView, ExpeditionLogic> {
    protected readonly assetRoles = [];
    createComponents() {
        return this.create(ExpeditionView, {});
    }
    createLogic() {
        return new ExpeditionLogic();
    }
}

export class ExpeditionGame extends Game<Config, { restart: void }, { point: void; win: void; lose: void }> {
    private factory: ExpeditionFactory;
    private view!: ExpeditionView;
    private logic!: ExpeditionLogic;
    constructor(
        private readonly mode: Mode,
        settings: GameSettings,
        host: GameHost,
    ) {
        super(mode, { assetPack: 'gold' }, settings, host);
        this.factory = new ExpeditionFactory(host, this.config);
    }
    protected get assetPack() {
        return this.factory.assetPack;
    }
    protected build() {
        this.view = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(this.view);
        this.listen(this.view.output.on('action'), (type) => this.logic.send({ type }));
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
            else if (after.phase === 'lost') this.notify('lose');
            else if (after.score > before.score || after.carried > before.carried) this.notify('point');
        });
        this.listen(this.logic.state$, (s) => this.view.commands.emit('frame', s.context));
        this.logic.start(this.mode);
        this.listen(animationFrames(), ({ timestamp }) => {
            this.dt = last ? Math.min(0.08, (timestamp - last) / 1000) : 0;
            last = timestamp;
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

export function expeditionEntry(GameType: new (settings: GameSettings, host: GameHost) => ExpeditionGame) {
    return defineGame({
        create: (settings, host) => new GameType(settings, host),
        sounds(game: ExpeditionGame, play) {
            game.output.on('point').subscribe(() => play('chip'));
            game.output.on('win').subscribe(() => play('win'));
            game.output.on('lose').subscribe(() => play('lose'));
        },
    });
}
