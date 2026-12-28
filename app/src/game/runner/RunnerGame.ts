import { readLevels, writeLevel } from '../base/GameStorage';
import { animationFrames, type Subscription } from 'rxjs';
import type { Modal, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { RunnerFactory, type RunnerComponents } from './RunnerFactory';
import type { RunnerLogic } from './RunnerLogic';
import { DEFAULT_RUNNER_CONFIG, type RunnerConfig } from './config';
import { metres } from './moves';
import { CATCH_SECONDS, FOX, GROUND, LEVELS, obstacleBox } from './rules';
import type { RunnerEmitted, RunnerPhase } from './types';

export interface RunnerCommands {
    restart: void;
}

export interface RunnerOutput {
    phase: RunnerPhase;
    jumped: void;
    ducked: void;
    landed: void;
    step: void;
    picked: void;
    heart: void;
    hit: void;
    over: void;
}

type Emitted<T extends RunnerEmitted['type']> = Extract<RunnerEmitted, { type: T }>;

const BEST_KEY = 'runner.best';
const MAX_FRAME = 0.05;

/** Endless runner with on-screen controls and optional gestures. */
export class RunnerGame extends PuzzleGame<RunnerConfig, RunnerCommands, RunnerOutput> {
    private readonly factory: RunnerFactory;
    private logic!: RunnerLogic;
    private loop: Subscription | null = null;
    private phase?: RunnerPhase;

    constructor(settings: Settings<RunnerConfig> | undefined, host: GameHost) {
        super('Runner', DEFAULT_RUNNER_CONFIG, settings, host);
        this.factory = new RunnerFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): RunnerComponents {
        return this.parts as RunnerComponents;
    }

    protected screen(): RunnerComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected override layout(size: SceneSize): void {
        super.layout(size);
        const { track, tools, again } = this.p;
        // Reuse the control row without shifting the landscape when the run ends.
        again.scale.copyFrom(tools.scale);
        again.position.set(
            tools.x + (tools.layoutWidth - again.layoutWidth) * tools.scale.x / 2,
            tools.y + (tools.layoutHeight - again.layoutHeight) * tools.scale.y / 2,
        );
        const inset = size.topInset ?? 0;
        track.commands.emit('setViewport', {
            left: -track.x / track.scale.x, top: -(track.y + inset) / track.scale.y,
            width: size.width / track.scale.x, height: (size.height + inset) / track.scale.y,
        });
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        let last: number | null = null;
        this.loop = animationFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        this.logic?.destroy();
    }

    private frame(dt: number): void {
        const s = this.logic?.snapshot;
        if (!s || this.dialogOpen || dt <= 0) return;
        if (s.hasTag('playing')) this.logic.send({ type: 'TICK', dt });
        const ctx = this.logic.snapshot!.context;
        if (!ctx.over && !ctx.catchLeft && ctx.grounded && !ctx.waiting) {
            if (!s.context.grounded) this.notify('landed');
            else if (!ctx.duck && Math.floor(ctx.time * 4) !== Math.floor(s.context.time * 4)) this.notify('step');
        }
        this.p.track.commands.emit('setState', {
            runner: { slideSince: ctx.slideSince, duck: ctx.duck, y: ctx.y, vy: ctx.vy, waiting: ctx.waiting, pose: !ctx.grounded ? 'jump' : ctx.duck > 0 ? 'duck' : 'run', safe: ctx.safe > 0 },
            obstacles: ctx.obstacles.map((o) => ({ id: o.id, kind: o.kind, ...obstacleBox(o.kind, o.x) })),
            items: ctx.items.map((i) => ({ kind: i.kind, x: i.x, y: i.y })),
            distance: ctx.distance,
            speed: ctx.speed,
            stage: ctx.stage,
            capture: this.phase === 'complete' ? 1 : ctx.catchLeft ? 1 - ctx.catchLeft / CATCH_SECONDS : undefined,
            stageLabel: this.config.texts.stage + ' ' + ctx.stage,
            time: ctx.time,
            hearts: ctx.hearts,
            coins: ctx.coins,
            distanceLabel: `${metres(ctx)}${this.config.texts.metres}`,
            dt,
            maxHearts: (LEVELS[ctx.level] ?? LEVELS.easy).hearts,
            over: ctx.over,
        });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.track.output.on('jump'), () => this.logic.send({ type: 'JUMP' }));
        this.listen(p.track.output.on('duck'), () => this.logic.send({ type: 'DUCK' }));
        this.listen(p.again.output.on('action'), () => {
            if (!this.dialogOpen && this.phase === 'over') this.newGame(this.level);
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (this.dialogOpen) return;
            if (id === 'JUMP' || id === 'DUCK') this.logic.send({ type: id });
        });
        const on = <T extends RunnerEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            p.track.commands.emit('resetPickups');
        });
        on('ducked', () => this.notify('ducked'));
        on('jumped', () => this.notify('jumped'));
        on('picked', (e) => {
            p.track.commands.emit('collectItem', { kind: e.kind, x: e.x, y: e.y });
            p.track.commands.emit('burst', { x: e.x, y: e.y, colour: e.kind === 'heart' ? 0xff5469 : 0xffe0b2 });
            this.notify(e.kind === 'heart' ? 'heart' : 'picked');
        });
        on('hit', () => {
            const y = this.logic.snapshot?.context.y ?? GROUND;
            p.track.commands.emit('burst', { x: FOX.x + FOX.w, y: y - FOX.h / 2, colour: 0xff6b6b });
            this.notify('hit');
        });
        on('over', (e) => {
            const best = readLevels(this.host.storage, BEST_KEY)[this.level] ?? 0;
            const record = e.score > best;
            if (record) writeLevel(this.host.storage, BEST_KEY, this.level, e.score);
            const coins = this.logic.snapshot?.context.coins ?? 0;
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{metres}', String(e.metres)).replace('{coins}', String(coins)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const phase: RunnerPhase = s.hasTag('over') ? 'over' : s.hasTag('complete') ? 'complete' : 'playing';
        if (phase === this.phase) return;
        this.phase = phase;
        this.notify('phase', phase);
        this.p.track.commands.emit('setInteractive', phase === 'playing');
        this.p.tools.commands.emit('showOnly', phase === 'playing' ? ['DUCK', 'JUMP'] : []);
        this.p.again.visible = phase === 'over';
        if (phase === 'complete') {
            const t = this.config.texts;
            const dialog = this.makeDialog({
                title: t.caught,
                message: t.nextStage.replace('{stage}', String(s.context.stage + 1)),
                buttons: [{ value: 'continue', label: t.confirm, gold: true }],
            });
            dialog.configure({ dismissValue: null });
            this.openDialog(dialog, value => {
                if (value === 'continue') this.logic.send({ type: 'CONTINUE' });
            });
        }
    }
}
