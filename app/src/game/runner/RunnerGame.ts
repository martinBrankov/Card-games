import { animationFrames, type Subscription } from 'rxjs';
import type { Modal, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { RunnerFactory, type RunnerComponents } from './RunnerFactory';
import type { RunnerLogic } from './RunnerLogic';
import { DEFAULT_RUNNER_CONFIG, type RunnerConfig } from './config';
import { metres, score } from './moves';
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
    leaf: void;
    hit: void;
    over: void;
}

type Emitted<T extends RunnerEmitted['type']> = Extract<RunnerEmitted, { type: T }>;

const BEST_KEY = 'runner.best';
const MAX_FRAME = 0.05;
/** How long a short message stays in the line, s. */
const MESSAGE_S = 1.4;

function loadBest(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function saveBest(level: string, value: number): void {
    try {
        globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify({ ...loadBest(), [level]: value }));
    } catch {
        // no storage
    }
}

/**
 * „Безкрайно бягане“: every animation frame a TICK; a tap or a slide up on the track (`RunnerTrack`) is a JUMP, a
 * slide down a DUCK. The track gets the state each frame and a sparkle for every pickup or hit; short messages (a
 * gold leaf, a lost heart) stay a moment, otherwise the line shows the controls, then the best score.
 */
export class RunnerGame extends PuzzleGame<RunnerConfig, RunnerCommands, RunnerOutput> {
    private readonly factory: RunnerFactory;
    private logic!: RunnerLogic;
    private loop: Subscription | null = null;
    private message = { text: '', until: 0 };
    private display = { metres: '', acorns: '', status: '', phase: '' };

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
        track.commands.emit('setViewport', {
            left: -track.x / track.scale.x, top: -track.y / track.scale.y,
            width: size.width / track.scale.x, height: size.height / track.scale.y,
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
        this.message = { text: '', until: 0 };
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
        if (this.message.text && ctx.time > this.message.until) {
            this.message.text = '';
            this.showState();
        }
    }

    /** A short message in the line for a moment. */
    private say(text: string): void {
        this.message = { text, until: (this.logic.snapshot?.context.time ?? 0) + MESSAGE_S };
        this.showState();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.track.output.on('jump'), () => this.logic.send({ type: 'JUMP' }));
        this.listen(p.track.output.on('duck'), () => this.logic.send({ type: 'DUCK' }));
        this.listen(p.tools.output.on('action'), (id) => id === 'NEW' && this.newGame(this.level));
        const on = <T extends RunnerEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('ducked', () => this.notify('ducked'));
        on('jumped', () => this.notify('jumped'));
        on('picked', (e) => {
            p.track.commands.emit('burst', { x: e.x, y: e.y, colour: e.kind === 'leaf' ? 0xffd54f : 0xffe0b2 });
            if (e.kind === 'leaf') this.say(t.leaf);
            this.notify(e.kind === 'leaf' ? 'leaf' : 'picked');
        });
        on('hit', (e) => {
            const y = this.logic.snapshot?.context.y ?? GROUND;
            p.track.commands.emit('burst', { x: FOX.x + FOX.w, y: y - FOX.h / 2, colour: 0xff6b6b });
            if (e.hearts > 0) this.say(t.ouch);
            this.notify('hit');
        });
        on('over', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            const acorns = this.logic.snapshot?.context.acorns ?? 0;
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{metres}', String(e.metres)).replace('{acorns}', String(acorns)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Counters, line and buttons – only when they change (this runs every frame). */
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
            p.tools.commands.emit('showOnly', phase === 'playing' ? [] : ['NEW']);
        }
        const m = `${t.metres} ${metres(ctx)}`;
        if (m !== this.display.metres) p.metres.commands.emit('setText', (this.display.metres = m));
        const a = `${t.acorns} ${ctx.acorns}`;
        if (a !== this.display.acorns) p.acorns.commands.emit('setText', (this.display.acorns = a));
        const best = Math.max(loadBest()[ctx.level] ?? 0, score(ctx));
        const idle = ctx.distance < 2400 || !best ? t.hint : t.best.replace('{best}', String(best));
        const status = phase === 'over' ? '' : ctx.waiting ? t.start : this.message.text || idle;
        if (status !== this.display.status) p.status.commands.emit('setText', (this.display.status = status));
    }
}
