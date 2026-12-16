import type { FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import { clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BasketballFactory, type BasketballComponents } from './BasketballFactory';
import type { BasketballLogic } from './BasketballLogic';
import { DEFAULT_BASKETBALL_CONFIG, type BasketballConfig } from './config';
import { BALL_R, BOARD, FLOOR_Y, HOLD_Y, MAX_PULL, PULL_POWER, RIM, arc, buildCourt, launch, rimY, shotOver, watch, type Court, type Watch } from './court';
import { LEVELS, THREE_DISTANCE } from './rules';
import type { BasketballEmitted, BasketballPhase } from './types';

export interface BasketballCommands {
    restart: void;
}

export interface BasketballOutput {
    phase: BasketballPhase;
    thrown: void;
    scored: { fire: boolean };
    missed: void;
    rim: void;
    over: void;
}

type Emitted<T extends BasketballEmitted['type']> = Extract<BasketballEmitted, { type: T }>;

const BEST_KEY = 'basketball.best';
/** A press this close to the ball takes it, px. */
const GRAB = 70;
/** Seconds between a shot's end and the ball at the next spot. */
const NEXT_S = 0.6;
const RIM_MID = (RIM.front + RIM.back) / 2;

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
 * „Баскетбол“: the court in the shared physics `World` (`court.ts`) on a `PhysicsField`; the ball is pulled back
 * like a slingshot and let go (dots show its flight on the easier levels); the game watches the shot (a basket,
 * a touch of rim or board) and gives the result to `BasketballLogic` (points, streak, clock).
 */
export class BasketballGame extends PhysicsGame<BasketballConfig, BasketballCommands, BasketballOutput> {
    private readonly factory: BasketballFactory;
    private logic!: BasketballLogic;
    private court!: Court;
    private shot: Watch | null = null;
    private pull: { x: number; y: number } | null = null;
    private wait = -1;
    private note = '';
    private lastRim = 0;

    constructor(settings: Settings<BasketballConfig> | undefined, host: GameHost) {
        super('Basketball', DEFAULT_BASKETBALL_CONFIG, settings, host);
        this.factory = new BasketballFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BasketballComponents {
        return this.parts as BasketballComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): BasketballComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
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

    private get level_(): (typeof LEVELS)[string] {
        return LEVELS[this.logic.snapshot!.context.level] ?? LEVELS.easy;
    }

    /** The ball at the next spot, the hoop at rest. */
    private setUp(): void {
        const ctx = this.logic.snapshot!.context;
        this.clearWorld();
        this.court = buildCourt(ctx.spot, this.level_.sway);
        this.world = this.court.world;
        this.show(this.court.board, {
            picture: this.factory.picture('backboard'), pictureSize: { width: 46, height: 184 },
            pictureAnchor: { x: 0.08, y: 0.31 }, color: 0xf5f5f5, edge: 0x8a8a8a, layer: 1 });
        this.show(this.court.front, {
            picture: this.factory.picture('rim'), pictureSize: { width: RIM.back - RIM.front + 6, height: 39 },
            pictureAnchor: { x: 0.05, y: 0.06 }, color: 0xe65100, edge: 0x7a2a00, layer: 3 });
        this.show(this.court.back, { color: 0xe65100, edge: 0x7a2a00, layer: 1 });
        this.show(this.court.ball, { picture: this.factory.picture('ball'), color: 0xe8782a, edge: 0x5a2a0a, layer: 2 });
        this.shot = null;
        this.pull = null;
        this.wait = -1;
        this.drawGuides();
    }

    /** The net, the pole, the spot, the three-point mark; while pulling, the band and the flight's dots. */
    private drawGuides(): void {
        const y = rimY(this.court);
        const guides: FieldGuide[] = [];
        if (this.factory.picture('backboard')) {
            // Fixed lower mast, with the upper sleeve following the moving board.
            const mast = [{ x: BOARD.x + 41, y: y + 70 }, { x: BOARD.x + 41, y: FLOOR_Y }];
            guides.push({ points: mast, color: 0x102039, width: 11 }, { points: mast, color: 0x536982, width: 3 });
        } else {
            guides.push(
                { points: [{ x: BOARD.x + BOARD.width + 6, y: y + 20 }, { x: BOARD.x + BOARD.width + 6, y: FLOOR_Y }], color: 0x9aa3ad, width: 6 },
                { points: [{ x: BOARD.x - 1, y: BOARD.top + (y - RIM.y) + 30 }, { x: BOARD.x - 1, y: y - 4 }], color: 0xe65100, width: 2, alpha: 0.8 },
            );
        }
        if (!this.factory.picture('rim')) {
            guides.push(
                { points: [{ x: RIM.front, y }, { x: RIM.back, y }], color: 0xe65100, width: 3 },
                { points: [{ x: RIM.front, y }, { x: RIM.front + 9, y: y + 34 }, { x: RIM.back - 9, y: y + 34 }, { x: RIM.back, y }], color: 0xffffff, width: 1.5, alpha: 0.8 },
                { points: [{ x: RIM.front + 4, y }, { x: RIM_MID, y: y + 34 }, { x: RIM.back - 4, y }], color: 0xffffff, width: 1.2, alpha: 0.6 },
            );
        }
        const threeX = RIM_MID - Math.sqrt(Math.max(0, THREE_DISTANCE ** 2 - (HOLD_Y - RIM.y) ** 2));
        guides.push({ points: [{ x: threeX, y: FLOOR_Y + 2 }, { x: threeX, y: FLOOR_Y + 22 }], color: 0xffffff, width: 3, alpha: 0.8 });
        const ctx = this.logic.snapshot!.context;
        guides.push({ circle: { x: ctx.spot, y: FLOOR_Y + 8, radius: 5 }, color: 0xffd54f, width: 2 });
        if (this.pull && this.court.ball) {
            const b = this.court.ball;
            guides.push({ points: [{ x: b.x, y: b.y }, this.pull], color: 0xffffff, width: 2, alpha: 0.5, dashed: true });
            const preview = this.level_.preview;
            if (preview > 0) {
                const v = this.velocity();
                for (const p of arc(b.x, b.y, v.vx, v.vy, preview)) guides.push({ circle: { x: p.x, y: p.y, radius: 2.5 }, color: 0xffffff, width: 2.5, alpha: 0.75 });
            }
        }
        this.p.field.commands.emit('setGuides', guides);
    }

    /** The throw the pull would give now. */
    private velocity(): { vx: number; vy: number } {
        const b = this.court.ball;
        if (!this.pull) return { vx: 0, vy: 0 };
        const dx = this.pull.x - b.x;
        const dy = this.pull.y - b.y;
        const len = Math.hypot(dx, dy);
        const k = len > MAX_PULL ? MAX_PULL / len : 1;
        return { vx: -dx * k * PULL_POWER, vy: -dy * k * PULL_POWER };
    }

    protected afterStep(events: StepEvents, dt: number): void {
        const s = this.logic.snapshot!;
        if (s.hasTag('playing') && !this.dialogOpen) this.logic.send({ type: 'TICK', dt });
        if (this.level_.sway) this.drawGuides();
        if (this.shot) {
            const ball = this.court.ball;
            const touched = events.began.some((c) => (c.a === ball || c.b === ball) && [c.a.tag, c.b.tag].some((t) => t === 'rim' || t === 'board'));
            if (touched && Date.now() - this.lastRim > 150) {
                this.lastRim = Date.now();
                this.notify('rim');
            }
            const before = this.shot.made;
            watch(this.court, this.shot, dt, touched);
            if (!before && this.shot.made) this.p.field.commands.emit('burst', { x: RIM_MID, y: rimY(this.court) + 20, color: 0xffd54f, count: 14 });
            if (shotOver(this.court, this.shot)) {
                const w = this.shot;
                this.shot = null;
                const ctx = this.logic.snapshot!.context;
                const far = Math.hypot(RIM_MID - ctx.spot, RIM.y - HOLD_Y) > THREE_DISTANCE;
                this.logic.send({ type: 'SHOT', made: w.made, clean: w.made && !w.touched, far });
                this.wait = NEXT_S;
            }
        } else if (this.wait > 0) {
            this.wait -= dt;
            if (this.wait <= 0 && this.logic.snapshot!.hasTag('playing')) this.setUp();
        }
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), ({ x, y }) => {
            if (this.shot || this.wait > 0 || !this.logic.snapshot!.hasTag('playing')) return;
            const b = this.court.ball;
            if (Math.hypot(x - b.x, y - b.y) > GRAB + BALL_R) return;
            this.pull = { x: b.x, y: b.y };
        });
        this.listen(p.field.output.on('drag'), ({ x, y }) => {
            if (!this.pull) return;
            this.pull = { x, y };
            this.drawGuides();
        });
        this.listen(p.field.output.on('release'), () => this.release());
        this.listen(p.field.output.on('cancel'), () => {
            this.pull = null;
            this.drawGuides();
        });
        this.listen(p.tools.output.on('action'), (id) => id === 'NEW' && this.newGame(this.level));
        const on = <T extends BasketballEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.note = '';
            this.setUp();
        });
        on('scored', (e) => {
            this.note = t.scored.replace('{points}', String(e.points)) + (e.clean ? t.clean : '') + (e.far ? t.far : '') + (e.fire ? t.fire : '');
            this.notify('scored', { fire: e.fire });
        });
        on('missed', () => {
            this.note = t.missed;
            this.notify('missed');
        });
        on('buzzer', () => (this.note = t.buzzer));
        on('over', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{made}', String(e.made)).replace('{shots}', String(e.shots)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Lets the ball go: a pull long enough throws it. */
    private release(): void {
        if (!this.pull) return;
        const b = this.court.ball;
        const dx = this.pull.x - b.x;
        const dy = this.pull.y - b.y;
        this.pull = null;
        if (Math.hypot(dx, dy) < 20) {
            this.drawGuides();
            return;
        }
        const old = this.court.ball;
        launch(this.court, dx, dy);
        this.forget(old);
        this.show(this.court.ball, { picture: this.factory.picture('ball'), color: 0xe8782a, edge: 0x5a2a0a, layer: 2 });
        this.shot = { prevY: this.court.ball.y, made: false, touched: false, time: 0 };
        this.logic.send({ type: 'THROWN' });
        this.note = '';
        this.drawGuides();
        this.notify('thrown');
    }

    private display = { score: '', time: '', status: '', phase: '' };

    /** Counters, line and buttons – only when they change (this runs every frame). */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: BasketballPhase = s.hasTag('over') ? 'over' : 'playing';
        if (phase !== this.display.phase) {
            this.display.phase = phase;
            this.notify('phase', phase);
            p.field.commands.emit('setInteractive', phase === 'playing');
            p.tools.commands.emit('showOnly', phase === 'playing' ? [] : ['NEW']);
        }
        const score = `${t.score} ${ctx.score}`;
        if (score !== this.display.score) p.score.commands.emit('setText', (this.display.score = score));
        const time = `${t.time} ${clock(Math.ceil(ctx.timeLeft) * 1000)}`;
        if (time !== this.display.time) p.time.commands.emit('setText', (this.display.time = time));
        const status = phase === 'over' ? '' : this.note || t.aim;
        if (status !== this.display.status) p.status.commands.emit('setText', (this.display.status = status));
    }
}
