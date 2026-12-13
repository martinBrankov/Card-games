import { animationFrames, type Subscription } from 'rxjs';
import type { Modal, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { FishingFactory, type FishingComponents } from './FishingFactory';
import type { FishingLogic } from './FishingLogic';
import { DEFAULT_FISHING_CONFIG, type FishingConfig } from './config';
import { KINDS, SESSION } from './rules';
import type { FishingEmitted, FishingPhase } from './types';

export interface FishingCommands {
    restart: void;
}

export interface FishingOutput {
    phase: FishingPhase;
    cast: void;
    bite: void;
    hooked: void;
    caught: number;
    lost: void;
    over: void;
}

type Emitted<T extends FishingEmitted['type']> = Extract<FishingEmitted, { type: T }>;

const BEST_KEY = 'fishing.best';
const MAX_FRAME = 0.05;
/** A note in the line stays this long, ms. */
const NOTE_MS = 1800;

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

/**
 * „Риболов“: every animation frame sends the logic a TICK with whether the finger is down, and the lake
 * (`FishingLake`) gets the whole state; a tap casts, strikes (when the hook is in the water) – a held finger reels
 * during a fight.
 */
export class FishingGame extends PuzzleGame<FishingConfig, FishingCommands, FishingOutput> {
    private readonly factory: FishingFactory;
    private logic!: FishingLogic;
    private loop: Subscription | null = null;
    private holding = false;
    private landed: { kind: number; until: number } | null = null;
    private note = '';
    private noteAt = 0;
    private shown = { time: '', score: '', status: '', phase: '' };

    protected override layout(size: SceneSize): void {
        super.layout(size);
        const lake = this.p.lake;
        lake.commands.emit('setViewport', {
            left: -lake.x / lake.scale.x, width: size.width / lake.scale.x, bottom: (size.height - lake.y) / lake.scale.y,
        });
    }

    constructor(settings: Settings<FishingConfig> | undefined, host: GameHost) {
        super('Fishing', DEFAULT_FISHING_CONFIG, settings, host);
        this.factory = new FishingFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): FishingComponents {
        return this.parts as FishingComponents;
    }

    protected screen(): FishingComponents {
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
        if (s.hasTag('playing')) this.logic.send({ type: 'TICK', dt, holding: this.holding });
        const ctx = this.logic.snapshot!.context;
        const hooked = ctx.fight && ctx.fish.find((f) => f.id === ctx.fight?.fish);
        const landed = this.landed && this.landed.until > Date.now() && ctx.hook.state === 'none' ? this.landed.kind : undefined;
        this.p.lake.commands.emit('setState', {
            landed,
            fish: ctx.fish.map((f) => ({ x: f.x, y: f.y, dir: f.dir, kind: f.kind })),
            hook: hooked ? { ...ctx.hook, x: hooked.x + hooked.dir * KINDS[hooked.kind].size * 0.45, y: hooked.y } : ctx.hook,
            bite: ctx.bite ? (ctx.bite.nibble > 0 ? 'nibble' : 'bite') : 'none',
            tension: ctx.fight ? ctx.fight.tension : null,
            time: ctx.time,
        });
    }

    private say(text: string): void {
        this.note = text;
        this.noteAt = Date.now();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.lake.output.on('press'), ({ x, y }) => {
            const ctx = this.logic.snapshot!.context;
            if (ctx.fight) {
                this.holding = true;
                return;
            }
            if (ctx.hook.state === 'none') this.logic.send({ type: 'CAST', x, y });
            else this.logic.send({ type: 'STRIKE' });
        });
        this.listen(p.lake.output.on('release'), () => (this.holding = false));
        this.listen(p.tools.output.on('action'), (id) => id === 'NEW' && this.newGame(this.level));
        const on = <T extends FishingEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.landed = null;
            this.note = '';
        });
        on('cast', () => { this.landed = null; this.notify('cast'); });
        on('bite', () => this.notify('bite'));
        on('hooked', () => {
            this.holding = false;
            this.notify('hooked');
        });
        on('missed', (e) => this.say(e.early ? t.early : t.late));
        on('caught', (e) => {
            this.holding = false;
            this.landed = { kind: e.kind, until: Date.now() + NOTE_MS };
            const k = KINDS[e.kind];
            this.say(k.speed === 0 ? t.boot : t.caught.replace('{name}', k.name.toLowerCase()).replace('{points}', String(e.points)));
            this.notify('caught', e.points);
        });
        on('lost', (e) => {
            this.holding = false;
            this.say(e.snapped ? t.snapped : t.escaped);
            this.notify('lost');
        });
        on('over', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{count}', String(e.caught.length)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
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
        const phase: FishingPhase = s.hasTag('over') ? 'over' : 'playing';
        if (phase !== this.shown.phase) {
            this.shown.phase = phase;
            this.notify('phase', phase);
            p.lake.commands.emit('setInteractive', phase === 'playing');
            p.tools.commands.emit('showOnly', phase === 'playing' ? [] : ['NEW']);
        }
        const time = `${t.time} ${clock(Math.max(0, Math.ceil(SESSION - ctx.time)) * 1000)}`;
        if (time !== this.shown.time) p.time.commands.emit('setText', (this.shown.time = time));
        const score = `${t.score} ${ctx.score}`;
        if (score !== this.shown.score) p.score.commands.emit('setText', (this.shown.score = score));
        if (this.note && Date.now() - this.noteAt > NOTE_MS) this.note = '';
        const status =
            phase === 'over' ? ''
            : ctx.fight ? t.fight
            : ctx.bite ? (ctx.bite.nibble > 0 ? t.nibble : t.bite)
            : this.note || (ctx.hook.state === 'none' ? t.cast : t.wait);
        if (status !== this.shown.status) p.status.commands.emit('setText', (this.shown.status = status));
    }
}
