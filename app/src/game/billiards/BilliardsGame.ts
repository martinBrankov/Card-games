import type { FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { World, type Body, type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chooseShot } from './bot';
import { BilliardsFactory, type BilliardsComponents } from './BilliardsFactory';
import type { BilliardsLogic } from './BilliardsLogic';
import { DEFAULT_BILLIARDS_CONFIG, type BilliardsConfig } from './config';
import { left } from './moves';
import { colorOf, groupOf, type BallGroup, type Player } from './rules';
import { CLOTH, FOOT_SPOT, HEAD_SPOT, POCKETS, ShotTracker, TABLE, addBall, aimLine, buildTable, freeSpot, numberOf, rack } from './table';
import type { BilliardsEmitted, BilliardsPhase } from './types';

export interface BilliardsCommands {
    restart: void;
}

export interface BilliardsOutput {
    phase: BilliardsPhase;
    clack: void;
    potted: { ball: number };
    foul: void;
    over: { win: boolean };
}

type Emitted<T extends BilliardsEmitted['type']> = Extract<BilliardsEmitted, { type: T }>;

/** Views that are not bodies of the world. */
const CUE_STICK = 300100;
const POCKET_VIEW = 300200;
const DIAMOND_VIEW = 300300;
const STICK_LENGTH = 230;
/** The stick's gap behind the cue ball at no / full power, px. */
const STICK_GAP = { min: 6, max: 40 };
const FLASH_MS = 1600;
/** Two clacks closer than this make one sound, ms. */
const CLACK_MS = 70;

/**
 * „Билярд“ (eight-ball) against Георги on a table seen from above. You aim by dragging on the table (a
 * dashed line, the ghost ball and the object ball's way), set the power and shoot; the balls roll and
 * bounce by physics (`table.ts`), `ShotTracker` notes what fell and what was hit first, and
 * `BilliardsLogic` applies the rules. Георги tries his candidate shots on a copy of the table (`bot.ts`).
 */
export class BilliardsGame extends PhysicsGame<BilliardsConfig, BilliardsCommands, BilliardsOutput> {
    private readonly factory: BilliardsFactory;
    private logic!: BilliardsLogic;
    private tracker: ShotTracker | null = null;
    private angle = -Math.PI / 2;
    private power = 0.6;
    private lastClack = 0;
    private readonly timers = new Set<ReturnType<typeof setTimeout>>();

    constructor(settings: Settings<BilliardsConfig> | undefined, host: GameHost) {
        super('Billiards', DEFAULT_BILLIARDS_CONFIG, settings, host);
        this.factory = new BilliardsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BilliardsComponents {
        return this.parts as BilliardsComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): BilliardsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        for (const timer of this.timers) clearTimeout(timer);
        this.timers.clear();
        this.logic?.destroy();
    }

    private get cue(): Body | undefined {
        return this.world.bodies.find((b) => numberOf(b) === 0);
    }

    private get phase(): BilliardsPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('player') ? 'player' : s?.hasTag('bot') ? 'bot' : s?.hasTag('over') ? 'over' : 'rolling';
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: TABLE.hz, iterations: 8 });
        const { cushions } = buildTable(this.world);
        if (!this.factory.art('table')) {
            // drawn table: the cloth, dark cushions, black pockets and pearl diamonds on the rails
            p.field.commands.emit('setAreas', [{ points: [{ x: CLOTH.left, y: CLOTH.top }, { x: CLOTH.right, y: CLOTH.top }, { x: CLOTH.right, y: CLOTH.bottom }, { x: CLOTH.left, y: CLOTH.bottom }], color: 0x1f6b3c }]);
            for (const c of cushions) this.show(c, { color: 0x145230, edge: 0x0c3a20 });
            POCKETS.forEach((pk, i) => p.field.commands.emit('addBody', { id: POCKET_VIEW + i, shape: { type: 'circle', radius: 12.5 }, x: pk.x, y: pk.y, color: 0x080808, edge: 0x3a2a14, layer: 0 }));
            const diamonds = [
                ...[0.25, 0.5, 0.75].flatMap((k) => [{ x: CLOTH.left + (CLOTH.right - CLOTH.left) * k, y: CLOTH.top / 2 }, { x: CLOTH.left + (CLOTH.right - CLOTH.left) * k, y: TABLE.height - CLOTH.top / 2 }]),
                ...[0.125, 0.25, 0.375, 0.625, 0.75, 0.875].flatMap((k) => [{ x: CLOTH.left / 2, y: CLOTH.top + (CLOTH.bottom - CLOTH.top) * k }, { x: TABLE.width - CLOTH.left / 2, y: CLOTH.top + (CLOTH.bottom - CLOTH.top) * k }]),
            ];
            diamonds.forEach((d, i) => p.field.commands.emit('addBody', { id: DIAMOND_VIEW + i, shape: { type: 'circle', radius: 2.2 }, x: d.x, y: d.y, color: 0xf2ece0, edge: 0xb9aa86, layer: 0 }));
        }
        this.listen(p.field.output.on('press'), (pt) => this.aimAt(pt));
        this.listen(p.field.output.on('drag'), (pt) => this.aimAt(pt));
        this.listen(p.power.output.on('action'), (id) => {
            if (id === 'UP' || id === 'DOWN') {
                this.power = Math.max(0.1, Math.min(1, Math.round((this.power + (id === 'UP' ? 0.1 : -0.1)) * 10) / 10));
                this.showPower();
                this.showAim();
            }
        });
        this.listen(p.shoot.output.on('action'), () => {
            if (this.phase === 'player') this.shoot(this.angle, this.speedOf(this.power));
        });

        const on = <T extends BilliardsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.rackBalls();
            this.angle = -Math.PI / 2;
        });
        on('turn', (e) => this.onTurn(e.turn));
        on('settled', (e) => {
            const t = this.config.texts;
            if (!this.cue) this.placeBall(0, freeSpot(this.world, HEAD_SPOT));
            if (e.respot8) this.placeBall(8, freeSpot(this.world, FOOT_SPOT));
            if (e.foul) {
                this.flash(t.fouls[e.foul]);
                this.notify('foul');
            }
        });
        on('over', (e) => {
            const t = this.config.texts;
            const win = e.winner === 'player';
            this.showBanner({ title: win ? t.won : t.lost, subtitle: t.reasons[e.reason], tone: win ? 'success' : 'danger' });
            this.notify('over', { win });
        });
        this.listen(this.logic.state$, () => this.showState());
        this.showPower();
    }

    // ---------------------------------------------------------------- balls

    private rackBalls(): void {
        for (const b of this.world.bodies.filter((body) => body.tag === 'ball')) this.forget(b);
        this.tracker = null;
        for (const ball of rack(this.world, Math.random)) this.showBall(ball);
        this.placeBall(0, HEAD_SPOT);
    }

    private placeBall(n: number, at: { x: number; y: number }): void {
        this.showBall(addBall(this.world, n, at.x, at.y));
    }

    private showBall(body: Body): void {
        const n = numberOf(body);
        this.show(body, {
            picture: this.factory.ball(n),
            pictureScale: 1.06,
            color: n === 0 ? 0xf6f1e4 : colorOf(n),
            edge: 0x1a1a1a,
            striped: n > 8,
            label: n > 0 ? String(n) : undefined,
            labelColor: 0x141414,
            layer: 2,
        });
    }

    // ---------------------------------------------------------------- aiming and shooting

    private speedOf(power: number): number {
        return 220 + power * (TABLE.maxSpeed - 220);
    }

    private aimAt(pt: { x: number; y: number }): void {
        const cue = this.cue;
        if (!cue || this.phase !== 'player') return;
        if (Math.hypot(pt.x - cue.x, pt.y - cue.y) < 4) return;
        this.angle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
        this.showAim();
    }

    /** The stick behind the cue ball and the guides; hidden when no one aims. */
    private showAim(visible = this.phase === 'player'): void {
        const cue = this.cue;
        const line = visible ? aimLine(this.world, this.angle) : null;
        if (!cue || !line) {
            this.field.commands.emit('setGuides', []);
            this.field.commands.emit('addBody', { id: CUE_STICK, shape: { type: 'capsule', length: STICK_LENGTH, radius: 3.5 }, x: -500, y: -500, alpha: 0 });
            return;
        }
        const guides: FieldGuide[] = [
            { points: [line.from, line.to], color: 0xfff4d6, width: 1.6, alpha: 0.8, dashed: true },
            { circle: { x: line.to.x, y: line.to.y, radius: TABLE.ball }, color: 0xfff4d6, width: 1.4, alpha: 0.75 },
        ];
        if (line.target && line.targetDir) guides.push({ points: [{ x: line.target.x, y: line.target.y }, { x: line.target.x + line.targetDir.x * 46, y: line.target.y + line.targetDir.y * 46 }], color: 0xf6dc95, width: 2, alpha: 0.85 });
        this.field.commands.emit('setGuides', guides);
        const gap = STICK_GAP.min + (STICK_GAP.max - STICK_GAP.min) * this.power;
        const back = TABLE.ball + gap + STICK_LENGTH / 2;
        this.field.commands.emit('addBody', {
            id: CUE_STICK,
            shape: { type: 'capsule', length: STICK_LENGTH, radius: 3.5 },
            x: cue.x - Math.cos(this.angle) * back,
            y: cue.y - Math.sin(this.angle) * back,
            angle: this.angle,
            picture: this.factory.art('cue'),
            pictureScale: 1,
            color: 0xd9b27a,
            edge: 0x5a3a18,
            layer: 3,
        });
    }

    private shoot(angle: number, speed: number): void {
        const cue = this.cue;
        if (!cue) return;
        cue.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        this.tracker = new ShotTracker();
        this.logic.send({ type: 'SHOOT' });
        this.showAim(false);
    }

    private onTurn(turn: Player): void {
        if (turn === 'player') {
            this.showAim(true);
            return;
        }
        this.showAim(false);
        this.later(this.config.botAimMs * 0.5, () => {
            const ctx = this.logic.snapshot?.context;
            if (!ctx || this.phase !== 'bot') return;
            const group = ctx.groups.bot;
            const shot = chooseShot(this.world, group, left(ctx, group), ctx.level, Math.random);
            // Георги takes aim (the stick turns to his shot), then shoots
            this.angle = shot.angle;
            this.power = Math.max(0.1, Math.min(1, (shot.speed - 220) / (TABLE.maxSpeed - 220)));
            this.showAim(true);
            this.later(this.config.botAimMs, () => {
                if (this.phase === 'bot') this.shoot(shot.angle, shot.speed);
                this.power = 0.6;
                this.showPower();
            });
        });
    }

    protected afterStep(events: StepEvents, dt: number): void {
        const tracker = this.tracker;
        if (!tracker) return;
        const now = performance.now();
        if (now - this.lastClack > CLACK_MS && events.began.some((c) => c.a.tag === 'ball' && c.b.tag === 'ball' && c.speed > 120)) {
            this.lastClack = now;
            this.notify('clack');
        }
        for (const body of tracker.read(this.world, events, dt)) {
            const n = numberOf(body);
            const pocket = POCKETS.reduce((a, b) => (Math.hypot(b.x - body.x, b.y - body.y) < Math.hypot(a.x - body.x, a.y - body.y) ? b : a));
            this.field.commands.emit('burst', { x: pocket.x, y: pocket.y, color: n === 0 ? 0xf6f1e4 : colorOf(n), count: 10 });
            this.forget(body);
            if (n > 0) this.notify('potted', { ball: n });
        }
        if (tracker.done) {
            this.tracker = null;
            this.logic.send({ type: 'SETTLED', result: tracker.result });
        }
    }

    // ---------------------------------------------------------------- state

    private showPower(): void {
        this.p.power.commands.emit('setLabel', { id: 'POWER', label: `${this.config.texts.power} ${Math.round(this.power * 100)}%` });
    }

    private groupText(group: BallGroup | null, ctx: { onTable: number[] }): string {
        if (!group) return '';
        const t = this.config.texts;
        return ` · ${group === 'solids' ? t.solids : t.stripes} ${ctx.onTable.filter((n) => groupOf(n) === group).length}`;
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        const ctx = s.context;
        const mark = (who: Player) => (ctx.winner === null && ctx.turn === who ? '● ' : '');
        this.p.you.commands.emit('setText', `${mark('player')}${t.you}${this.groupText(ctx.groups.player, ctx)}`);
        this.p.bot.commands.emit('setText', `${mark('bot')}${this.config.botName}${this.groupText(ctx.groups.bot, ctx)}`);
        this.p.shoot.commands.emit('setEnabled', { id: 'SHOOT', enabled: phase === 'player' });
        this.p.field.commands.emit('setInteractive', phase === 'player');
    }

    private flash(title: string): void {
        this.showBanner({ title, tone: 'warning' });
        this.later(FLASH_MS, () => {
            if (this.logic.snapshot?.context.winner === null) this.hideBanner();
        });
    }

    private later(ms: number, run: () => void): void {
        const timer = setTimeout(() => {
            this.timers.delete(timer);
            if (!this.destroyed) run();
        }, ms);
        this.timers.add(timer);
    }
}
