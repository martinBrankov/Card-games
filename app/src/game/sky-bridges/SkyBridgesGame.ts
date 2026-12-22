import { AdventureDialog } from '../base/AdventureDialog';
import { animationFrames } from 'rxjs';
import type { VoxelView } from '../../components';
import type { GameSettings } from '../base/GameEntry';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { DEFAULT_CONFIG, type SkyBridgesConfig } from './config';
import { SkyBridgesFactory } from './SkyBridgesFactory';
import type { SkyBridgesLogic } from './SkyBridgesLogic';
import type { Block, State } from './types';
import { toFrame } from './view';

/** Longest frame the rules take (a slow phone or a tab that was hidden). */
const MAX_DT = 0.08;

type Output = {
    dug: Block;
    placed: void;
    crystal: void;
    fell: void;
    won: void;
    lost: void;
    playing: boolean;
};

/**
 * „Небесни мостове“: wiring of the voxel view and the rules. Every display frame the view's controls go to the
 * logic; every new state goes back to the view as a `VoxelFrame` (with the cells the buttons act on and the HUD in
 * words). Each game gets new islands (a random seed).
 */
export class SkyBridgesGame extends Game<SkyBridgesConfig, { restart: void }, Output> {
    private readonly factory: SkyBridgesFactory;
    private readonly dialog = new AdventureDialog(this.host);
    private view!: VoxelView;
    private logic!: SkyBridgesLogic;
    private dt = 0;

    constructor(settings: GameSettings, host: GameHost) {
        super('SkyBridges', DEFAULT_CONFIG, settings, host);
        this.factory = new SkyBridgesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    protected build() {
        this.view = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(this.view);
        this.onCommand('restart', () => this.restart());
    }

    protected layout(size: SceneSize) {
        this.view.commands.emit('resize', size);
    }

    protected run() {
        this.listen(this.view.output.on('controls'), (input) => {
            const before = this.logic.snapshot!.context;
            this.logic.send({ type: 'frame', input, dt: this.dt });
            this.announce(before, this.logic.snapshot!.context);
        });
        let playing: boolean | null = null;
        this.listen(this.logic.state$, (snapshot) => {
            const s = snapshot.context;
            const frame = toFrame(s, this.config.texts);
            this.view.commands.emit('frame', frame);
            const result = frame.hud.result;
            if (result) {
                this.dialog.show({
                    title: result.title,
                    summary: { lines: result.lines, stars: result.stars },
                    restart: this.config.texts.again,
                }, () => this.restart());
            } else this.dialog.clear();
            if (playing !== (s.phase === 'playing')) {
                playing = s.phase === 'playing';
                this.notify('playing', playing);
            }
        });
        this.logic.start(this.seed());
        let last = 0;
        this.listen(animationFrames(), ({ timestamp }) => {
            this.dt = last ? Math.min(MAX_DT, (timestamp - last) / 1000) : 0;
            last = timestamp;
            if (this.host.menuOpen) {
                this.dt = 0;
                return;
            }
            this.view.commands.emit('sample', this.dt);
        });
    }

    private seed(): number {
        return Math.floor(Math.random() * 2 ** 31);
    }

    private restart() {
        this.logic.send({ type: 'restart', seed: this.seed() });
    }

    /** Sounds: what changed in this frame. */
    private announce(before: State, after: State) {
        if (after.dug > before.dug) this.notify('dug', after.lastDug);
        if (after.placed > before.placed) this.notify('placed');
        if (after.crystals > before.crystals) this.notify('crystal');
        if (after.falls > before.falls) this.notify('fell');
        if (before.phase === 'playing' && after.phase === 'won') this.notify('won');
        if (before.phase === 'playing' && after.phase === 'lost') this.notify('lost');
    }

    protected teardown() {
        this.dialog.clear();
        this.logic?.destroy();
        if (this.view) {
            this.host.scene.remove(this.view);
            this.view.destroy();
        }
    }
}
