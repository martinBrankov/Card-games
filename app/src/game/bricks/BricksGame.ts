import { animationFrames, type Subscription } from 'rxjs';
import type { FieldBody, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BricksFactory, type BricksComponents } from './BricksFactory';
import type { BricksLogic } from './BricksLogic';
import { DEFAULT_BRICKS_CONFIG, type BricksConfig } from './config';
import { paddleWidth } from './moves';
import { BALL_R, BRICK, CAPSULE, PADDLE, STAGES, type Brick, type CapsuleKind } from './rules';
import type { BricksContext, BricksEmitted, BricksPhase } from './types';

export interface BricksCommands {
    restart: void;
}

export interface BricksOutput {
    phase: BricksPhase;
    bounced: void;
    hit: void;
    broke: void;
    caught: void;
    lost: void;
    cleared: void;
    over: void;
}

type Emitted<T extends BricksEmitted['type']> = Extract<BricksEmitted, { type: T }>;

const BEST_KEY = 'bricks.best';
/** A frame longer than this counts as this long (a hidden tab, a slow phone), s. */
const MAX_FRAME = 0.05;
/** Body ids on the field. */
const PADDLE_ID = 1;
const BALL_ID = 2;
const BRICK_ID = 100;
const CAPSULE_ID = 1000;
/** A note in the line stays this long once the ball flies, ms. */
const NOTE_MS = 2500;
/** Bricks by hits left (1, 2, 3, steel). */
const BRICK_ART = { '1': 'blue', '2': 'purple', '3': 'gold', '-1': 'steel' } as const;
const BRICK_COLOURS: Record<string, number> = { '1': 0x1e88e5, '2': 0x8e24aa, '3': 0xe2b13c, '-1': 0x8d9299 };
const CAPSULE_LOOK: Record<CapsuleKind, { label: string; color: number }> = { wide: { label: 'Ш', color: 0x43a047 }, slow: { label: 'Б', color: 0x00acc1 }, life: { label: '♥', color: 0xe53935 } };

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
 * „Тухлички“: the finger on the field (`PhysicsField` press / drag) moves the paddle, lifting it launches; every
 * animation frame sends the logic a TICK and moves the ball, the paddle and the capsules on the field. The logic
 * (pure geometry) decides bounces, hits, capsules, lives and stages.
 */
export class BricksGame extends PuzzleGame<BricksConfig, BricksCommands, BricksOutput> {
    private readonly factory: BricksFactory;
    private logic!: BricksLogic;
    private loop: Subscription | null = null;
    private shownWidth = 0;
    private shownCapsules = new Set<number>();
    private noteText = '';
    private noteAt = 0;
    private lastBounce = 0;

    constructor(settings: Settings<BricksConfig> | undefined, host: GameHost) {
        super('Bricks', DEFAULT_BRICKS_CONFIG, settings, host);
        this.factory = new BricksFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BricksComponents {
        return this.parts as BricksComponents;
    }

    protected screen(): BricksComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.buildField();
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

    /** One frame: the logic's step, then the moving bodies follow. */
    private frame(dt: number): void {
        const s = this.logic?.snapshot;
        if (!s || !s.hasTag('playing') || this.dialogOpen || dt <= 0) return;
        this.logic.send({ type: 'TICK', dt });
        this.syncMoving();
    }

    private brickLook(b: Brick, i: number): FieldBody {
        return { id: BRICK_ID + i, shape: { type: 'box', width: BRICK.width, height: BRICK.height }, x: b.x + BRICK.width / 2, y: b.y + BRICK.height / 2, picture: this.factory.picture(BRICK_ART[String(b.hits) as keyof typeof BRICK_ART] ?? 'blue'), color: BRICK_COLOURS[String(b.hits)] ?? 0x1e88e5, edge: 0xffffff, layer: 1 };
    }

    private paddleLook(ctx: BricksContext): FieldBody {
        return { id: PADDLE_ID, shape: { type: 'box', width: paddleWidth(ctx), height: PADDLE.height }, x: ctx.paddle, y: PADDLE.y + PADDLE.height / 2, picture: this.factory.picture('paddle'), color: 0xc9a24b, edge: 0x5a4320, layer: 2 };
    }

    /** All bodies anew (a new game or stage). */
    private buildField(): void {
        const ctx = this.logic.snapshot!.context;
        const bodies: FieldBody[] = ctx.bricks.flatMap((b, i) => (b.hits === 0 ? [] : [this.brickLook(b, i)]));
        bodies.push(this.paddleLook(ctx));
        bodies.push({ id: BALL_ID, shape: { type: 'circle', radius: BALL_R }, x: ctx.ball.x, y: ctx.ball.y, picture: this.factory.picture('ball'), color: 0xf5f0e0, edge: 0x6b5a3a, layer: 3 });
        this.p.field.commands.emit('setBodies', bodies);
        this.shownWidth = paddleWidth(ctx);
        this.shownCapsules.clear();
    }

    private syncMoving(): void {
        const ctx = this.logic.snapshot!.context;
        const field = this.p.field;
        if (paddleWidth(ctx) !== this.shownWidth) {
            this.shownWidth = paddleWidth(ctx);
            field.commands.emit('addBody', this.paddleLook(ctx));
        }
        const now = new Set(ctx.capsules.map((c) => c.id));
        for (const id of this.shownCapsules) if (!now.has(id)) field.commands.emit('removeBody', CAPSULE_ID + id);
        for (const c of ctx.capsules) {
            if (this.shownCapsules.has(c.id)) continue;
            const look = CAPSULE_LOOK[c.kind];
            field.commands.emit('addBody', { id: CAPSULE_ID + c.id, shape: { type: 'box', width: CAPSULE.width, height: CAPSULE.height }, x: c.x, y: c.y, color: look.color, edge: 0xffffff, label: look.label, labelColor: 0xffffff, layer: 2 });
        }
        this.shownCapsules = now;
        field.commands.emit('moveBodies', [
            { id: PADDLE_ID, x: ctx.paddle, y: PADDLE.y + PADDLE.height / 2, angle: 0 },
            { id: BALL_ID, x: ctx.ball.x, y: ctx.ball.y, angle: 0 },
            ...ctx.capsules.map((c) => ({ id: CAPSULE_ID + c.id, x: c.x, y: c.y, angle: 0 })),
        ]);
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), ({ x }) => this.logic.send({ type: 'AIM', x }));
        this.listen(p.field.output.on('drag'), ({ x }) => this.logic.send({ type: 'AIM', x }));
        this.listen(p.field.output.on('release'), () => this.logic.send({ type: 'LAUNCH' }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'LAUNCH') this.logic.send({ type: 'LAUNCH' });
            if (id === 'NEXT') this.logic.send({ type: 'NEXT' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends BricksEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            this.note = t.stageName.replace('{name}', STAGES[e.stage % STAGES.length].name);
            this.buildField();
        });
        on('bounced', () => {
            const now = Date.now();
            if (now - this.lastBounce > 70) this.notify('bounced');
            this.lastBounce = now;
        });
        on('hit', (e) => {
            const ctx = this.logic.snapshot!.context;
            if (e.broken) {
                p.field.commands.emit('removeBody', BRICK_ID + e.index);
                p.field.commands.emit('burst', { x: e.x, y: e.y, color: BRICK_COLOURS[String(ctx.bricks[e.index]?.of ?? 1)] ?? 0xffffff, count: 10 });
                this.notify('broke');
            } else {
                p.field.commands.emit('addBody', this.brickLook(ctx.bricks[e.index], e.index));
                this.notify('hit');
            }
        });
        on('caught', (e) => {
            this.note = e.kind === 'wide' ? t.wide : e.kind === 'slow' ? t.slow : t.life;
            this.notify('caught');
        });
        on('lost', () => {
            this.note = t.lost;
            this.notify('lost');
        });
        on('cleared', (e) => {
            this.showBanner({ title: t.cleared, subtitle: t.clearedDetails.replace('{bonus}', String(e.bonus)), tone: 'success' });
            this.notify('cleared');
        });
        on('over', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{stage}', String(e.stage + 1)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private shown = { score: -1, state: '', status: '', phase: '' };

    /** The counters, the line and the buttons – only when they change (this runs every frame). */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: BricksPhase = s.hasTag('over') ? 'over' : s.hasTag('cleared') ? 'cleared' : 'playing';
        if (phase !== this.shown.phase) {
            this.shown.phase = phase;
            this.notify('phase', phase);
            p.field.commands.emit('setInteractive', phase === 'playing');
        }
        if (ctx.score !== this.shown.score) {
            this.shown.score = ctx.score;
            p.score.commands.emit('setText', `${t.score} ${ctx.score}`);
        }
        const state = t.state.replace('{stage}', String(ctx.stage + 1)).replace('{lives}', String(ctx.lives));
        if (state !== this.shown.state) {
            this.shown.state = state;
            p.state.commands.emit('setText', state);
        }
        if (this.note && Date.now() - this.noteAt > NOTE_MS && !ctx.ball.stuck) this.note = '';
        const status = phase !== 'playing' ? '' : this.note || (ctx.ball.stuck ? t.start : '');
        if (status !== this.shown.status) {
            this.shown.status = status;
            p.status.commands.emit('setText', status);
        }
        const buttons = phase === 'playing' ? (ctx.ball.stuck ? ['LAUNCH'] : []) : phase === 'cleared' ? ['NEXT'] : ['NEW'];
        const key = buttons.join();
        if (key !== this.shownButtons) {
            this.shownButtons = key;
            p.tools.commands.emit('showOnly', buttons);
        }
    }

    private shownButtons = '';

    private get note(): string {
        return this.noteText;
    }

    private set note(text: string) {
        this.noteText = text;
        this.noteAt = Date.now();
    }
}
