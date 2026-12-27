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
import { FOX, GROUND, LEVELS, obstacleBox } from './rules';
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
    private display = { metres: '', acorns: '', phase: '' };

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
        const track = this.p.track;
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
        if (!ctx.over && ctx.grounded && !ctx.waiting) {
            if (!s.context.grounded) this.notify('landed');
            else if (!ctx.duck && Math.floor(ctx.time * 4) !== Math.floor(s.context.time * 4)) this.notify('step');
        }
        this.p.track.commands.emit('setState', {
            runner: { slideSince: ctx.slideSince, duck: ctx.duck, y: ctx.y, vy: ctx.vy, waiting: ctx.waiting, pose: !ctx.grounded ? 'jump' : ctx.duck > 0 ? 'duck' : 'run', safe: ctx.safe > 0 },
            obstacles: ctx.obstacles.map((o) => ({ id: o.id, kind: o.kind, ...obstacleBox(o.kind, o.x) })),
            items: ctx.items.map((i) => ({ kind: i.kind, x: i.x, y: i.y })),
            distance: ctx.distance,
            time: ctx.time,
            hearts: ctx.hearts,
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
        this.listen(p.tools.output.on('action'), (id) => {
            if (this.dialogOpen) return;
            if (id === 'NEW') this.newGame(this.level);
            if (id === 'JUMP' || id === 'DUCK') this.logic.send({ type: id });
        });
        const on = <T extends RunnerEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('ducked', () => this.notify('ducked'));
        on('jumped', () => this.notify('jumped'));
        on('picked', (e) => {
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
            const acorns = this.logic.snapshot?.context.acorns ?? 0;
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{metres}', String(e.metres)).replace('{acorns}', String(acorns)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Counters and buttons – only when they change (this runs every frame). */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: RunnerPhase = s.hasTag('over') ? 'over' : 'playing';
        if (phase !== this.display.phase) {
            this.display.phase = phase;
            this.notify('phase', phase);
            p.track.commands.emit('setInteractive', phase === 'playing');
            p.tools.commands.emit('showOnly', phase === 'playing' ? ['DUCK', 'JUMP'] : ['NEW']);
        }
        const m = `${t.metres} ${metres(ctx)}`;
        if (m !== this.display.metres) p.metres.commands.emit('setText', (this.display.metres = m));
        const a = `${t.acorns} ${ctx.acorns}`;
        if (a !== this.display.acorns) p.acorns.commands.emit('setText', (this.display.acorns = a));
    }
}
