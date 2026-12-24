import { AdventureDialog } from '../base/AdventureDialog';
import { animationFrames } from 'rxjs';
import { setup, assign } from 'xstate';
import { defineGame, type GameSettings } from '../base/GameEntry';
import { ExpeditionView } from '../../components/ExpeditionView';
import { missionCount, missions, type Input, type State, type Mode } from '../../components/expeditions/world';
import { Game } from '../base/Game';
import { GameLogic } from '../base/GameLogic';
import type { GameHost, SceneSize } from '../base/GameHost';
import { GameFactory } from '../base/GameFactory';
import { fresh, pause, step } from './moves';
import { EXPEDITION_TEXTS, objective } from './objectives';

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
    createComponents(mode?: Mode) {
        return this.create(ExpeditionView, {
            pirate: mode === 'pirate',
            texts: EXPEDITION_TEXTS,
            models: this.host.packUrl('adventures'),
            voyage: mode === 'pirate' ? this.host.packUrl('gold') + 'games/pirate-seas/' : '',
        });
    }
    createLogic() {
        return new ExpeditionLogic();
    }
}

export class ExpeditionGame extends Game<Config, { restart: void }, { point: Mode; healed: void; win: void; lose: void; active: Mode | null }> {
    private factory: ExpeditionFactory;
    private readonly dialog = new AdventureDialog(this.host);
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
        this.view = this.factory.createComponents(this.mode);
        this.logic = this.factory.createLogic();
        this.host.scene.add(this.view);
        this.listen(this.view.output.on('action'), (type) => {
            if (this.host.menuOpen) return;
            if (this.dialog.open) this.dialog.confirm(this.logic.snapshot!.context.phase === 'pause');
            else this.logic.send({ type });
        });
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
            if (before.phase === 'won' || before.phase === 'lost') return;
            if (after.phase === 'won') this.notify('win');
            else if (after.phase === 'lost') this.notify('lose');
            else if (after.hp > before.hp) this.notify('healed');
            else if (after.score > before.score || after.carried > before.carried) this.notify('point', this.mode);
        });
        let active = false;
        this.listen(this.logic.state$, (s) => {
            this.view.commands.emit('frame', { ...s.context, objective: objective(s.context) });
            if (s.context.phase === 'pause' || s.context.phase === 'won' || s.context.phase === 'lost') this.showDialog(s.context);
            else this.dialog.clear();
            const playing = s.context.phase === 'playing';
            if (active !== playing) {
                active = playing;
                this.notify('active', playing ? this.mode : null);
            }
        });
        this.logic.start(this.mode);
        this.listen(animationFrames(), ({ timestamp }) => {
            this.dt = last ? Math.min(0.08, (timestamp - last) / 1000) : 0;
            last = timestamp;
            if (this.host.menuOpen) return;
            this.view.commands.emit('sample', this.dt);
        });
    }
    private showDialog(s: State) {
        const t = EXPEDITION_TEXTS;
        const mission = t.missions[s.mode];
        const total = missions[s.mode][0];
        const score = missionCount(s);
        const progress = t.progress.replace('{label}', mission.label).replace('{score}', String(score))
            .replace('{total}', String(total)).replace('{time}', String(Math.ceil(s.time)));
        const paused = s.phase === 'pause';
        this.dialog.show({
            title: paused ? t.pause : s.phase === 'won' ? t.won : s.hp <= 0 ? t.spent : t.timeUp,
            summary: {
                caption: mission.title, lines: [progress],
                progress: { label: mission.label, count: score, total, elapsed: Math.ceil(s.time) },
            },
            resume: paused ? t.resume : undefined,
            restart: paused ? t.restart : t.again,
        }, action => this.logic.send({ type: action === 'resume' ? 'pause' : 'restart' }));
    }

    private dt = 0;
    protected teardown() {
        this.dialog.clear();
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
        sounds(game: ExpeditionGame, play, ambience) {
            game.output.on('active').subscribe({
                next: (mode) => ambience(mode === 'city' ? 'rain' : mode === 'eagle' || mode === 'dragon' ? 'wind' : null),
                complete: () => ambience(null),
            });
            game.output.on('point').subscribe((mode) => {
                if (mode === 'space') play('portal');
                else if (mode === 'jeep' || mode === 'city') play('checkpoint');
                else play('chip');
            });
            game.output.on('healed').subscribe(() => play('heal'));
            game.output.on('win').subscribe(() => play('win'));
            game.output.on('lose').subscribe(() => play('lose'));
        },
    });
}
