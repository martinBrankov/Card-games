import type { Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BowlingFactory, type BowlingComponents } from './BowlingFactory';
import type { BowlingLogic } from './BowlingLogic';
import { DEFAULT_BOWLING_CONFIG, type BowlingConfig } from './config';
import { BALL_R, FIELD, GUTTER, LANE, PIN_SPOTS, START_Y, buildLane, inGutter, knocked, roll, settled, steer, type LaneBodies } from './lane';
import { FRAMES, LEVELS, frames, marks, scoreOf } from './rules';
import type { BowlingEmitted, BowlingPhase } from './types';

export interface BowlingCommands {
    restart: void;
}

export interface BowlingOutput {
    phase: BowlingPhase;
    rolled: void;
    pins: number;
    strike: void;
    over: void;
}

type Emitted<T extends BowlingEmitted['type']> = Extract<BowlingEmitted, { type: T }>;

const BEST_KEY = 'bowling.best';
/** A throw: the finger's speed over its last moments, px/s → the ball's, clamped. */
const SWIPE_MS = 140;
/** A slide up shorter than this does not throw, px. */
const MIN_THROW = 60;
const MAX_ANGLE = 0.14;
/** Seconds the pins stay after a roll before they are swept / set up again. */
const SHOW_S = 1.1;
const MID = (LANE.left + LANE.right) / 2;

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
 * „Боулинг“: the lane in the shared physics `World` (`lane.ts`) on a `PhysicsField`. A slide sideways near the
 * foul line places the ball, a quick slide up rolls it (its way and speed); the hook button curves it. When the
 * roll settles, the pins down go to `BowlingLogic` (frames and score), which says whether the pins are set up again.
 */
export class BowlingGame extends PhysicsGame<BowlingConfig, BowlingCommands, BowlingOutput> {
    private readonly factory: BowlingFactory;
    private logic!: BowlingLogic;
    private lane!: LaneBodies;
    private ballX = MID;
    private curve = 0;
    /** The roll's time, s, or −1 before a roll; then the pause after it. */
    private rolling = -1;
    private after = -1;
    private samples: { x: number; y: number; t: number }[] = [];
    private note = '';

    constructor(settings: Settings<BowlingConfig> | undefined, host: GameHost) {
        super('Bowling', DEFAULT_BOWLING_CONFIG, settings, host);
        this.factory = new BowlingFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BowlingComponents {
        return this.parts as BowlingComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): BowlingComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.drawLane();
        this.setUp();
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.stopLoop();
        this.logic?.destroy();
    }

    private get bumpers(): boolean {
        return (LEVELS[this.level] ?? LEVELS.easy).bumpers;
    }

    /** The lane's wood, gutters or kerbs, the foul line, the aiming arrows and the pin spots (they never move). */
    private drawLane(): void {
        const field = this.p.field;
        const rect = (l: number, r: number, t: number, b: number) => [{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }];
        const bumpers = (LEVELS[this.logic.snapshot!.context.level] ?? LEVELS.easy).bumpers;
        const left = LANE.left - GUTTER;
        const right = LANE.right + GUTTER;
        field.commands.emit('setAreas', [
            { points: rect(left - 9, right + 9, LANE.top - 32, FIELD.height), color: 0x0c0914, alpha: 0.7 },
            { points: rect(left - 5, right + 5, LANE.top - 28, FIELD.height), color: 0x573321, edge: 0xd7ae74 },
            { points: rect(LANE.left - GUTTER, LANE.left, LANE.top - 20, FIELD.height), color: bumpers ? 0x8a2b2b : 0x2a2a2e },
            { points: rect(LANE.right, LANE.right + GUTTER, LANE.top - 20, FIELD.height), color: bumpers ? 0x8a2b2b : 0x2a2a2e },
            { points: rect(LANE.left, LANE.right, LANE.top - 20, FIELD.height), picture: this.factory.picture('lane'), tile: FIELD.height, color: 0xd29a5c },
            ...[left, LANE.right].flatMap((x) => [
                { points: rect(x, x + 3, LANE.top - 20, FIELD.height), color: 0xffffff, alpha: 0.24 },
                { points: rect(x + 5, x + 15, LANE.top - 20, FIELD.height), color: 0x05040a, alpha: 0.42 },
            ]),
        ]);
        const arrows = [-2, -1, 0, 1, 2].map((k) => {
            const x = MID + k * 22;
            const y = LANE.foul - 130 + Math.abs(k) * 12;
            return { points: [{ x: x - 5, y: y + 8 }, { x, y }, { x: x + 5, y: y + 8 }], color: 0x6b3e16, width: 2, alpha: 0.8 };
        });
        field.commands.emit('setGuides', [
            { points: [{ x: LANE.left - GUTTER, y: LANE.foul }, { x: LANE.right + GUTTER, y: LANE.foul }], color: 0xc62828, width: 3, alpha: 0.9 },
            ...arrows,
            ...PIN_SPOTS.map((s) => ({ circle: { x: s.x, y: s.y, radius: 2 }, color: 0x6b3e16, width: 2, alpha: 0.5 })),
        ]);
    }

    /** The pins that stand (all, or those left), the ball back at the foul line. */
    private setUp(): void {
        const ctx = this.logic.snapshot!.context;
        this.clearWorld();
        this.lane = buildLane((LEVELS[ctx.level] ?? LEVELS.easy).bumpers, ctx.standing, this.ballX);
        this.world = this.lane.world;
        for (const pin of this.lane.pins) if (pin) this.show(pin, { picture: this.factory.picture('pin'), color: 0xf7f3ea, edge: 0xc62828, layer: 2 });
        this.show(this.lane.ball, { picture: this.factory.picture('ball'), color: 0x1f3f9a, edge: 0x0c1838, layer: 3 });
        this.rolling = -1;
        this.after = -1;
    }

    protected afterStep(_events: StepEvents, dt: number): void {
        if (this.rolling >= 0) {
            this.rolling += dt;
            if (inGutter(this.lane) && this.note !== this.config.texts.gutter) this.note = this.config.texts.gutter;
            if (settled(this.lane, this.rolling)) {
                this.rolling = -1;
                this.after = SHOW_S;
                this.logic.send({ type: 'ROLLED', down: knocked(this.lane) });
            }
        } else if (this.after > 0) {
            this.after -= dt;
            if (this.after <= 0 && this.logic.snapshot!.hasTag('playing')) this.setUp();
        }
    }

    /** Places the ball (a slide sideways) or rolls it (a quick slide up). */
    private onPress(x: number, y: number): void {
        if (this.rolling >= 0 || this.after > 0 || !this.logic.snapshot!.hasTag('playing')) return;
        this.samples = [{ x, y, t: Date.now() }];
    }

    private onDrag(x: number, y: number): void {
        if (!this.samples.length) return;
        const now = Date.now();
        this.samples.push({ x, y, t: now });
        // near the foul line, mostly sideways: the ball follows
        const first = this.samples[0];
        if (y > LANE.foul - 80 && Math.abs(x - first.x) > Math.abs(y - first.y)) {
            const min = this.bumpers ? LANE.left + BALL_R : LANE.left + 4;
            const max = this.bumpers ? LANE.right - BALL_R : LANE.right - 4;
            this.ballX = Math.max(min, Math.min(max, x));
            this.lane.ball.x = this.ballX;
            this.lane.ball.y = START_Y;
        }
    }

    /** A slide up of at least `MIN_THROW` px throws: its way is the ball's way, its speed (clamped) the ball's. */
    private onRelease(): void {
        const samples = this.samples;
        this.samples = [];
        if (samples.length < 2 || this.rolling >= 0) return;
        const first = samples[0];
        const b = samples[samples.length - 1];
        const up = first.y - b.y;
        if (up < MIN_THROW || up < Math.abs(b.x - first.x)) {
            if (up > 10) this.note = this.config.texts.faster;
            this.showState();
            return;
        }
        const now = Date.now();
        const a = samples.find((s) => now - s.t <= SWIPE_MS) ?? first;
        const ms = Math.max(16, b.t - a.t);
        const vx = ((b.x - a.x) / ms) * 1000;
        const vy = ((b.y - a.y) / ms) * 1000;
        const speed = Math.max(380, Math.min(880, Math.hypot(vx, vy) * 0.9));
        const angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, Math.atan2(b.x - first.x, first.y - b.y)));
        const oil = (LEVELS[this.level] ?? LEVELS.easy).oil;
        this.lane.world.forces = steer(this.lane, this.curve, oil);
        roll(this.lane, angle, speed);
        this.rolling = 0;
        this.note = '';
        this.showState();
        this.notify('rolled');
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), ({ x, y }) => this.onPress(x, y));
        this.listen(p.field.output.on('drag'), ({ x, y }) => this.onDrag(x, y));
        this.listen(p.field.output.on('release'), () => this.onRelease());
        this.listen(p.field.output.on('cancel'), () => (this.samples = []));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'CURVE') {
                this.curve = this.curve === 0 ? -1 : this.curve === -1 ? 1 : 0;
                p.tools.commands.emit('setLabel', { id: 'CURVE', label: t.curves[this.curve === 0 ? 0 : this.curve === -1 ? 1 : 2] });
            }
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends BowlingEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.drawLane();
            this.ballX = MID;
            this.setUp();
        });
        on('rolled', (e) => {
            this.note = e.strike ? t.strike : e.spare ? t.spare : t.down.replace('{n}', String(e.count));
            const down = knocked(this.lane);
            for (const [i, pin] of this.lane.pins.entries()) if (pin && down[i]) this.p.field.commands.emit('burst', { x: pin.x, y: pin.y, color: 0xffffff, count: 4, size: 3 });
            this.notify('pins', e.count);
            if (e.strike) this.notify('strike');
        });
        on('over', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: BowlingPhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        p.field.commands.emit('setInteractive', phase === 'playing');
        p.frame.commands.emit('setText', `${t.frame} ${Math.min(FRAMES, ctx.frame + 1)}/${FRAMES}`);
        p.score.commands.emit('setText', `${t.score} ${scoreOf(ctx.rolls)}`);
        const sheet = frames(ctx.rolls).map((f, i) => marks(f, i === FRAMES - 1)).join(' ');
        p.sheet.commands.emit('setText', this.note && phase === 'playing' ? `${this.note}${sheet ? ` · ${sheet}` : ''}` : sheet || t.aim);
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['CURVE'] : ['NEW']);
    }
}
