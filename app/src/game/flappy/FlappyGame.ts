import { animationFrames, type Subscription } from 'rxjs';
import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { FlappyFactory, type FlappyComponents } from './FlappyFactory';
import type { FlappyLogic } from './FlappyLogic';
import { DEFAULT_FLAPPY_CONFIG, type FlappyConfig } from './config';
import { LEVELS, gapAt } from './rules';
import type { FlappyEmitted, FlappyPhase } from './types';

export interface FlappyCommands {
    restart: void;
}

export interface FlappyOutput {
    phase: FlappyPhase;
    flap: void;
    passed: void;
    coin: void;
    crashed: void;
}

type Emitted<T extends FlappyEmitted['type']> = Extract<FlappyEmitted, { type: T }>;

const BEST_KEY = 'flappy.best';
const MAX_FRAME = 0.05;

function loadBest(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function saveBest(level: string, score: number): void {
    try {
        globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify({ ...loadBest(), [level]: score }));
    } catch {
        // no storage
    }
}

/** „Летящо птиче“: every animation frame a TICK, a tap on the sky (`FlyerField`) a FLAP; the sky gets the state each frame. */
export class FlappyGame extends PuzzleGame<FlappyConfig, FlappyCommands, FlappyOutput> {
    private readonly factory: FlappyFactory;
    private logic!: FlappyLogic;
    private loop: Subscription | null = null;
    private shown = { score: '', best: '', status: '', phase: '' };

    constructor(settings: Settings<FlappyConfig> | undefined, host: GameHost) {
        super('Flappy', DEFAULT_FLAPPY_CONFIG, settings, host);
        this.factory = new FlappyFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): FlappyComponents {
        return this.parts as FlappyComponents;
    }

    protected screen(): FlappyComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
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
        const lv = LEVELS[ctx.level] ?? LEVELS.easy;
        this.p.sky.commands.emit('setState', {
            y: ctx.y,
            vy: ctx.vy,
            columns: ctx.columns.map((c) => ({ x: c.x, middle: gapAt(c, lv.sway, ctx.time), gap: lv.gap, coin: c.coin })),
            time: ctx.time,
            over: ctx.over,
        });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.sky.output.on('tap'), () => this.logic.send({ type: 'FLAP' }));
        this.listen(p.tools.output.on('action'), (id) => id === 'NEW' && this.newGame(this.level));
        const on = <T extends FlappyEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('flap', () => this.notify('flap'));
        on('passed', () => this.notify('passed'));
        on('coin', () => this.notify('coin'));
        on('crashed', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{coins}', String(e.coins)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('crashed');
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
        const phase: FlappyPhase = s.hasTag('over') ? 'over' : 'playing';
        if (phase !== this.shown.phase) {
            this.shown.phase = phase;
            this.notify('phase', phase);
            p.sky.commands.emit('setInteractive', phase === 'playing');
            p.tools.commands.emit('showOnly', phase === 'playing' ? [] : ['NEW']);
        }
        const score = `${t.score} ${ctx.score}`;
        if (score !== this.shown.score) p.score.commands.emit('setText', (this.shown.score = score));
        const best = `${t.best} ${Math.max(loadBest()[ctx.level] ?? 0, ctx.score)}`;
        if (best !== this.shown.best) p.best.commands.emit('setText', (this.shown.best = best));
        const status = phase === 'over' ? '' : ctx.waiting ? t.start : ctx.score < 2 ? t.flying : '';
        if (status !== this.shown.status) p.status.commands.emit('setText', (this.shown.status = status));
    }
}
