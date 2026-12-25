import type { FieldArea, FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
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
import type { BallPlace } from '../cue-kit/online';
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
/**
 * The marks on the cloth (Martin: „put the markings on the table“), chalk-pale: the head string across the table
 * through the head spot (the cue ball is placed behind it), and the head, centre and foot spots, px.
 */
const MARKS = { line: 1.2, spot: 2.4, color: 0xf4efe0, alpha: 0.42 };
const DIAMOND_VIEW = 300300;
const STICK_LENGTH = 230;
/** The stick's gap behind the cue ball at no / full power, px: it draws back as the finger pulls. */
const STICK_GAP = { min: 6, max: 64 };
/** A pull this long is full power, px of the table. */
export const PULL_FULL = 140;
/** A pull shorter than this keeps the old aim (the finger has not moved yet), px. */
const PULL_AIM = 6;
/** Released under this power the shot is called off (the finger went back to where it pressed). */
const MIN_POWER = 0.05;
/** Power → speed: power^SPEED_CURVE of the strongest shot, so short pulls give the fine soft shots. */
const SPEED_CURVE = 1.3;
const FLASH_MS = 1600;
/** Two clacks closer than this make one sound, ms. */
const CLACK_MS = 70;

/**
 * „Билярд“ (eight-ball) against Георги on a table seen from above. You shoot like in mini golf: press
 * anywhere, pull back and release – the cue ball goes the other way, as hard as the pull is long (the stick
 * draws back, the power meter fills; the dashed line, the ghost ball and the object ball's way show the
 * aim). The balls roll and
 * bounce by physics (`table.ts`), `ShotTracker` notes what fell and what was hit first, and
 * `BilliardsLogic` applies the rules. Георги tries his candidate shots on a copy of the table (`bot.ts`).
 */
export class BilliardsGame extends PhysicsGame<BilliardsConfig, BilliardsCommands, BilliardsOutput> {
    private readonly factory: BilliardsFactory;
    private logic!: BilliardsLogic;
    private tracker: ShotTracker | null = null;
    private angle = -Math.PI / 2;
    /** How strong the shot being pulled (or Георги's) is, 0…1; 0 = no one pulls. */
    private power = 0;
    /** Where the finger pressed (the pull is measured from there); null = no pull. */
    private pullStart: { x: number; y: number } | null = null;
    private lastClack = 0;
    /** The balls of the server that are on the table now (at a table of the server). */
    private lying: BallPlace[] | undefined;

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

    /** Keep the score above the rails and centre the power gauge (or replay) below the table. */
    protected override layout(size: SceneSize): void {
        super.layout(size);
        const { width, height } = size;
        const { field, you, bot, power, banner } = this.p;
        if (!size.topInset || width >= height) return;

        const ui = Math.min(width / 396, height / 620, 1.25);
        const gap = 5 * ui;
        const scoreScale = 0.84 * ui;
        const top = you.layoutHeight * scoreScale + 2 * gap;
        // the power gauge while playing, the replay row after the game: one row, the table takes the rest
        const replay = this.p.replayButton;
        const footer = replay?.visible ? replay : power.visible ? power : null;
        const bottom = footer ? footer.layoutHeight * ui + 2 * gap : gap;
        const scale = Math.min((width - 4) / TABLE.width, (height - top - bottom) / TABLE.height);
        const center = (height + top - bottom) / 2;
        const half = TABLE.height * scale / 2;
        field.scale.set(scale);
        field.position.set((width - TABLE.width * scale) / 2, center - half);
        banner.scale.set(ui);
        banner.position.set(width / 2, center);

        const scoreY = center - half - gap - you.layoutHeight * scoreScale;
        you.scale.set(scoreScale);
        bot.scale.set(scoreScale);
        you.position.set((width - gap) / 2 - you.layoutWidth * scoreScale, scoreY);
        bot.position.set((width + gap) / 2, scoreY);
        if (!footer) return;
        footer.scale.set(ui);
        footer.position.set((width - footer.layoutWidth * ui) / 2, center + half + gap);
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
        this.cancelDelays();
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
        const cloth: FieldArea[] = this.factory.art('table') ? [] : [{ points: [{ x: CLOTH.left, y: CLOTH.top }, { x: CLOTH.right, y: CLOTH.top }, { x: CLOTH.right, y: CLOTH.bottom }, { x: CLOTH.left, y: CLOTH.bottom }], color: 0x1f6b3c }];
        p.field.commands.emit('setAreas', [...cloth, ...marks()]);
        if (!this.factory.art('table')) {
            // drawn table: dark cushions, black pockets and pearl diamonds on the rails
            for (const c of cushions) this.show(c, { color: 0x145230, edge: 0x0c3a20 });
            POCKETS.forEach((pk, i) => p.field.commands.emit('addBody', { id: POCKET_VIEW + i, shape: { type: 'circle', radius: 12.5 }, x: pk.x, y: pk.y, color: 0x080808, edge: 0x3a2a14, layer: 0 }));
            const diamonds = [
                ...[0.25, 0.5, 0.75].flatMap((k) => [{ x: CLOTH.left + (CLOTH.right - CLOTH.left) * k, y: CLOTH.top / 2 }, { x: CLOTH.left + (CLOTH.right - CLOTH.left) * k, y: TABLE.height - CLOTH.top / 2 }]),
                ...[0.125, 0.25, 0.375, 0.625, 0.75, 0.875].flatMap((k) => [{ x: CLOTH.left / 2, y: CLOTH.top + (CLOTH.bottom - CLOTH.top) * k }, { x: TABLE.width - CLOTH.left / 2, y: CLOTH.top + (CLOTH.bottom - CLOTH.top) * k }]),
            ];
            diamonds.forEach((d, i) => p.field.commands.emit('addBody', { id: DIAMOND_VIEW + i, shape: { type: 'circle', radius: 2.2 }, x: d.x, y: d.y, color: 0xf2ece0, edge: 0xb9aa86, layer: 0 }));
        }
        this.listen(p.field.output.on('press'), (pt) => {
            if (this.phase === 'player' && this.cue && !this.tracker) this.pullStart = pt;
        });
        this.listen(p.field.output.on('drag'), (pt) => this.pull(pt));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt));
        this.listen(p.field.output.on('cancel'), () => this.endPull());

        const on = <T extends BilliardsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.cancelDelays();
            this.hideBanner();
            this.rackBalls();
            this.angle = -Math.PI / 2;
            this.pullStart = null;
            this.power = 0;
            this.showPower();
        });
        on('turn', (e) => this.onTurn(e.turn));
        on('shot', (e) => this.onlineTable && this.showShot(e));
        on('settled', (e) => {
            const t = this.config.texts;
            this.syncBalls();
            if (!this.cue) this.placeBall(0, freeSpot(this.world, HEAD_SPOT));
            if (e.respot8 && !this.onlineTable) this.placeBall(8, freeSpot(this.world, FOOT_SPOT));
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
        if (this.onlineTable) return this.syncBalls();
        for (const ball of rack(this.world, Math.random)) this.showBall(ball);
        this.placeBall(0, HEAD_SPOT);
    }

    /** At a table of the server: the balls as they lie there. */
    private syncBalls(): void {
        const balls = this.logic.snapshot?.context.balls;
        if (!this.onlineTable || !balls || balls === this.lying) return;
        this.lying = balls;
        this.tracker = null;
        const places = new Map(balls.map((b) => [b.n, b]));
        for (const body of this.world.bodies.filter((b) => b.tag === 'ball')) {
            const place = places.get(numberOf(body));
            if (!place) {
                this.forget(body);
                continue;
            }
            body.x = place.x;
            body.y = place.y;
            body.setVelocity(0, 0, 0);
            places.delete(place.n);
        }
        for (const { n, x, y } of places.values()) this.placeBall(n, { x, y });
    }

    /** The other player's shot, or a bot's: the stick turns to it, then the same balls roll here. */
    private showShot(e: Emitted<'shot'>): void {
        // the data of this change has the same balls again: they are already here
        this.lying = this.logic.snapshot?.context.balls;
        if (!e.shot || this.tracker || e.by === 'player') return;
        const { angle, speed } = e.shot;
        this.angle = angle;
        this.power = this.powerOf(speed);
        this.showPower();
        this.showAim(true);
        this.afterDelay(this.config.botAimMs * 0.6, () => {
            this.power = 0;
            this.showPower();
            this.roll(angle, speed);
        });
    }

    private placeBall(n: number, at: { x: number; y: number }): void {
        this.showBall(addBall(this.world, n, at.x, at.y));
    }

    private showBall(body: Body): void {
        const n = numberOf(body);
        // a numbered ball rolls (its skin carries its number); without skins its picture and a written number
        const roll = this.factory.roll(n);
        this.show(body, {
            picture: this.factory.ball(n),
            roll: roll ?? undefined,
            pictureScale: 1.06,
            color: n === 0 ? 0xf6f1e4 : colorOf(n),
            edge: 0x1a1a1a,
            striped: n > 8,
            label: n > 0 && !roll ? String(n) : undefined,
            labelColor: 0x141414,
            layer: 2,
        });
    }

    // ---------------------------------------------------------------- aiming and shooting

    private speedOf(power: number): number {
        return TABLE.maxSpeed * Math.pow(power, SPEED_CURVE);
    }

    private powerOf(speed: number): number {
        return Math.max(MIN_POWER, Math.min(1, Math.pow(speed / TABLE.maxSpeed, 1 / SPEED_CURVE)));
    }

    /** The finger pulls back from where it pressed: the aim is the other way, the power its length. */
    private pull(pt: { x: number; y: number }): void {
        const start = this.pullStart;
        if (!start || this.phase !== 'player') return;
        const dx = pt.x - start.x;
        const dy = pt.y - start.y;
        const length = Math.hypot(dx, dy);
        if (length >= PULL_AIM) this.angle = Math.atan2(-dy, -dx);
        this.power = Math.min(1, length / PULL_FULL);
        this.showPower();
        this.showAim();
    }

    private release(pt: { x: number; y: number }): void {
        if (!this.pullStart) return;
        this.pull(pt);
        const power = this.power;
        this.endPull();
        if (this.phase === 'player' && power >= MIN_POWER) this.shoot(this.angle, this.speedOf(power));
    }

    /** No pull any more: the stick rests behind the ball, the meter shows the hint. */
    private endPull(): void {
        this.pullStart = null;
        this.power = 0;
        this.showPower();
        if (this.phase === 'player') this.showAim();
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
        if (!this.roll(angle, speed)) return;
        this.logic.send(this.onlineTable ? { type: 'SHOOT', shot: { angle, speed } } : { type: 'SHOOT' });
        this.showAim(false);
    }

    private roll(angle: number, speed: number): boolean {
        const cue = this.cue;
        if (!cue) return false;
        cue.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        this.tracker = new ShotTracker();
        this.showAim(false);
        return true;
    }

    private onTurn(turn: Player): void {
        this.syncBalls();
        if (turn === 'player') {
            this.pullStart = null;
            this.power = 0;
            this.showPower();
            this.showAim(true);
            return;
        }
        this.showAim(false);
        if (this.onlineTable) return;
        this.afterDelay(this.config.botAimMs * 0.5, () => {
            const ctx = this.logic.snapshot?.context;
            if (!ctx || this.phase !== 'bot') return;
            const group = ctx.groups.bot;
            const shot = chooseShot(this.world, group, left(ctx, group), ctx.level, Math.random);
            // Георги takes aim (the stick turns to his shot), then shoots
            this.angle = shot.angle;
            this.power = this.powerOf(shot.speed);
            this.showPower();
            this.showAim(true);
            this.afterDelay(this.config.botAimMs, () => {
                if (this.phase === 'bot') this.shoot(shot.angle, shot.speed);
                this.power = 0;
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
        this.p.power.commands.emit('setValue', this.power);
    }

    private groupText(group: BallGroup | null, ctx: { onTable: number[] }): string {
        if (!group) return '';
        const t = this.config.texts;
        return ` · ${group === 'solids' ? t.solids : t.stripes} ${ctx.onTable.filter((n) => groupOf(n) === group).length}`;
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        if (this.phase !== 'rolling') this.syncBalls();
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        this.setShown(this.p.power, phase !== 'over');
        this.showReplay(phase === 'over');
        const ctx = s.context;
        const mark = (who: Player) => (ctx.winner === null && ctx.turn === who ? '● ' : '');
        this.p.you.commands.emit('setText', `${mark('player')}${t.you}${this.groupText(ctx.groups.player, ctx)}`);
        this.p.bot.commands.emit('setText', `${mark('bot')}${this.config.botName}${this.groupText(ctx.groups.bot, ctx)}`);
        this.p.field.commands.emit('setInteractive', phase === 'player');
    }

    private flash(title: string): void {
        this.showBanner({ title, tone: 'warning' });
        this.afterDelay(FLASH_MS, () => {
            if (this.logic.snapshot?.context.winner === null) this.hideBanner();
        });
    }

}

/** The chalk marks on the cloth: the head string, the head, centre and foot spots. */
function marks(): FieldArea[] {
    const look = { color: MARKS.color, alpha: MARKS.alpha };
    const y = HEAD_SPOT.y;
    const line = [
        { x: CLOTH.left, y: y - MARKS.line / 2 },
        { x: CLOTH.right, y: y - MARKS.line / 2 },
        { x: CLOTH.right, y: y + MARKS.line / 2 },
        { x: CLOTH.left, y: y + MARKS.line / 2 },
    ];
    const spot = (c: { x: number; y: number }) => Array.from({ length: 16 }, (_, i) => ({ x: c.x + MARKS.spot * Math.cos((i * Math.PI) / 8), y: c.y + MARKS.spot * Math.sin((i * Math.PI) / 8) }));
    const middle = { x: TABLE.width / 2, y: TABLE.height / 2 };
    return [{ points: line, ...look }, ...[HEAD_SPOT, middle, FOOT_SPOT].map((c) => ({ points: spot(c), ...look }))];
}
