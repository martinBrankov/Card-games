import type { FieldArea, FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
import { World, type Body, type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { NO_SPIN, SpinTracker, cast, cueAfterContact, pocketAt, type Spin } from '../cue-kit/spin';
import { chooseShot } from './bot';
import { SNOOKER_BALL_COLORS, STEPS, SnookerFactory, kindOf, type ShotStep, type SnookerComponents } from './SnookerFactory';
import type { SnookerLogic } from './SnookerLogic';
import { DEFAULT_SNOOKER_CONFIG, type SnookerConfig } from './config';
import { COLOUR_ID, colourOf, levelOf, remaining, type On, type Player } from './rules';
import { BAULK_Y, CLOTH, D_RADIUS, POCKETS, SPEC, SPOTS, ShotTracker, TABLE, addBall, aimLine, buildTable, colourSpot, cueSpot, numberOf, rack } from './table';
import type { BallPlace } from '../cue-kit/online';
import type { SnookerEmitted, SnookerPhase } from './types';

export interface SnookerCommands {
    restart: void;
}

export interface SnookerOutput {
    phase: SnookerPhase;
    clack: void;
    potted: { ball: number };
    foul: void;
    over: { win: boolean };
}

type Emitted<T extends SnookerEmitted['type']> = Extract<SnookerEmitted, { type: T }>;

/** Views that are not bodies of the world. */
const CUE_STICK = 310100;
const POCKET_VIEW = 310200;
/** The markings on the cloth, chalk-pale: the baulk line, the D and the six spots, px. */
const MARKS = { line: 1, spot: 1.6, color: 0xf4efe0, alpha: 0.5 };
/** The drawn table: the cloth, the cushions, the pockets. */
const CLOTH_COLOR = 0x1d6b36;
const CUSHION = { color: 0x16552b, edge: 0x0c3a1c };
const STICK_LENGTH = 230;
/** The stick's gap behind the cue ball at no / full power, px: it draws back as the finger pulls. */
const STICK_GAP = { min: 5, max: 60 };
/** A pull this long is full power, px of the table. */
export const PULL_FULL = 140;
/** A finger that moved less than this on the table was a tap (aim straight at that point), px. */
const TAP = 6;
/** Released under this power the shot is called off (the finger went back to where it pressed). */
const MIN_POWER = 0.05;
/** Power → speed: power^SPEED_CURVE of the strongest shot, so short pulls give the fine soft shots. */
const SPEED_CURVE = 1.3;
const FLASH_MS = 1700;
/** Two clacks closer than this make one sound, ms. */
const CLACK_MS = 70;
/** The guides: the cue ball's way (dashed), the struck ball's whole way to a cushion, a ball or a pocket (solid; green into a pocket). */
const GUIDE = { cue: 0xfff4d6, ball: 0xf6dc95, pot: 0x8ee08e };
/** How far the cue ball's way after the hit is drawn at most, px. */
const AFTER_MAX = 120;
/** How far out the tip may go on the ball (the picker's reach), a part of the radius – the stick shows it from above. */
const TIP_REACH = 0.72;

/**
 * „Снукър“ against Георги on a table seen from above. A shot has three steps (Martin: „first where I hit, then the
 * spin, then the power“): 1 · Посока – drag on the table to turn the cue round the cue ball, or tap where it should
 * point; 2 · Фалц – move the point on the cue ball (`SpinPicker`); 3 · Сила – press anywhere, pull back and
 * release, as hard as the pull is long. The guides show the cue ball's way (dashed, bent by the spin after the
 * hit) and the struck ball's whole way to a cushion, a ball or a pocket (solid; green when it drops). A red (1), then a colour (2–7, it comes
 * back on its spot while reds are left), … then the colours in order; a foul gives the other player at least 4.
 * The balls roll by the shared cue-sports physics (`cue-kit/table.ts`), `ShotTracker` notes what fell and what
 * was hit first, and `SnookerLogic` applies the rules. Георги tries his shots on a copy of the table (`bot.ts`).
 */
export class SnookerGame extends PhysicsGame<SnookerConfig, SnookerCommands, SnookerOutput> {
    private readonly factory: SnookerFactory;
    private logic!: SnookerLogic;
    private tracker: ShotTracker | null = null;
    private angle = -Math.PI / 2;
    /** How strong the shot being pulled (or Георги's) is, 0…1; 0 = no one pulls. */
    private power = 0;
    /** Where the finger pressed (the pull is measured from there); null = no pull. */
    private pullStart: { x: number; y: number } | null = null;
    /** The finger turning the cue in the aim step: where it pressed, where it was, whether it moved (else a tap). */
    private turning: { start: { x: number; y: number }; last: { x: number; y: number }; moved: boolean } | null = null;
    private step: ShotStep = 'aim';
    /** Where the tip meets the cue ball in the player's shot. */
    private spin: Spin = NO_SPIN;
    /** The spin of the shot that rolls now. */
    private spinning: SpinTracker | null = null;
    private lastClack = 0;
    /** The balls of the server that are on the table now (at a table of the server). */
    private lying: BallPlace[] | undefined;

    constructor(settings: Settings<SnookerConfig> | undefined, host: GameHost) {
        super('Snooker', DEFAULT_SNOOKER_CONFIG, settings, host);
        this.factory = new SnookerFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SnookerComponents {
        return this.parts as SnookerComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): SnookerComponents {
        return this.factory.createComponents();
    }

    /** Keep the scores above the rails; below the table the steps, then the spin ball beside the power gauge (after the frame: the replay). */
    protected override layout(size: SceneSize): void {
        super.layout(size);
        const { width, height } = size;
        const { field, you, bot, power, steps, spin, banner } = this.p;
        if (!size.topInset || width >= height) return;

        const ui = Math.min(width / 396, height / 620, 1.25);
        const gap = 5 * ui;
        const scoreScale = 0.84 * ui;
        const top = you.layoutHeight * scoreScale + 2 * gap;
        const replay = this.p.replayButton?.visible ? this.p.replayButton : null;
        const row = Math.max(spin.layoutHeight, power.layoutHeight);
        const footer = replay ? replay.layoutHeight : (steps.visible ? steps.layoutHeight + 5 : 0) + (spin.visible || power.visible ? row : 0);
        const bottom = footer ? footer * ui + 3 * gap : gap;
        const scale = Math.min((width - 4) / TABLE.width, (height - top - bottom) / TABLE.height);
        const center = (height + top - bottom) / 2;
        const half = TABLE.height * scale / 2;
        field.scale.set(scale);
        field.position.set((width - TABLE.width * scale) / 2, center - half);
        banner.scale.set(ui);
        banner.position.set(width / 2, center);

        const scoreY = center - half - gap - you.layoutHeight * scoreScale;
        this.stretchPlayers(width / scoreScale);
        you.scale.set(scoreScale);
        bot.scale.set(scoreScale);
        you.position.set((width - gap) / 2 - you.layoutWidth * scoreScale, scoreY);
        bot.position.set((width + gap) / 2, scoreY);
        let y = center + half + gap;
        const put = (part: typeof power | typeof steps | typeof spin, x: number, at: number) => {
            part.scale.set(ui);
            part.position.set(x, at);
        };
        if (replay) return put(replay, (width - replay.layoutWidth * ui) / 2, y);
        if (steps.visible) {
            put(steps, (width - steps.layoutWidth * ui) / 2, y);
            y += (steps.layoutHeight + 5) * ui;
        }
        const rowWidth = (spin.layoutWidth + 10 + power.layoutWidth) * ui;
        const x = (width - rowWidth) / 2;
        put(spin, x, y);
        put(power, x + (spin.layoutWidth + 10) * ui, y + ((row - power.layoutHeight) / 2) * ui);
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

    private get phase(): SnookerPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('player') ? 'player' : s?.hasTag('bot') ? 'bot' : s?.hasTag('over') ? 'over' : 'rolling';
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: TABLE.hz, iterations: 8 });
        const { cushions } = buildTable(this.world);
        const drawn = !this.factory.art('table');
        const cloth: FieldArea[] = drawn ? [{ points: [{ x: CLOTH.left, y: CLOTH.top }, { x: CLOTH.right, y: CLOTH.top }, { x: CLOTH.right, y: CLOTH.bottom }, { x: CLOTH.left, y: CLOTH.bottom }], color: CLOTH_COLOR }] : [];
        p.field.commands.emit('setAreas', [...cloth, ...marks()]);
        if (drawn) {
            // drawn table: dark cushions and black pockets
            for (const c of cushions) this.show(c, CUSHION);
            POCKETS.forEach((pk, i) => p.field.commands.emit('addBody', { id: POCKET_VIEW + i, shape: { type: 'circle', radius: pk.r + 2 }, x: pk.x, y: pk.y, color: 0x080808, edge: 0x3a2a14, layer: 0 }));
        }
        this.listen(p.field.output.on('press'), (pt) => this.press(pt));
        this.listen(p.field.output.on('drag'), (pt) => (this.step === 'aim' ? this.turn(pt) : this.pull(pt)));
        this.listen(p.field.output.on('release'), (pt) => (this.step === 'aim' ? this.aimed(pt) : this.release(pt)));
        this.listen(p.field.output.on('cancel'), () => {
            this.turning = null;
            this.endPull();
        });
        this.listen(p.steps.output.on('action'), (id) => {
            if (this.phase === 'player' && (STEPS as readonly string[]).includes(id)) this.goTo(id as ShotStep);
        });
        this.listen(p.spin.output.on('spin'), (spin) => {
            this.spin = spin;
            this.showAim();
        });

        const on = <T extends SnookerEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.cancelDelays();
            this.hideBanner();
            this.rackBalls(e.reds);
            this.angle = -Math.PI / 2;
            this.pullStart = null;
            this.power = 0;
            this.showPower();
        });
        on('turn', (e) => this.onTurn(e.turn, e.on));
        on('shot', (e) => this.onlineTable && this.showShot(e));
        on('settled', (e) => this.onSettled(e));
        on('over', (e) => {
            const t = this.config.texts;
            const win = e.winner === 'player';
            const subtitle = t.result.replace('{you}', String(e.scores.player)).replace('{bot}', String(e.scores.bot)).replace('{best}', String(e.best.player));
            this.showBanner({ title: win ? t.won : t.lost, subtitle, tone: win ? 'success' : 'danger' });
            this.notify('over', { win });
        });
        this.listen(this.logic.state$, () => this.showState());
        this.showPower();
    }

    // ---------------------------------------------------------------- balls

    private rackBalls(reds: number): void {
        for (const b of this.world.bodies.filter((body) => body.tag === 'ball')) this.forget(b);
        this.tracker = null;
        if (this.onlineTable) return this.syncBalls();
        for (const ball of rack(this.world, reds)) this.showBall(ball);
    }

    /** At a table of the server: the balls as they lie there. */
    private syncBalls(): void {
        const balls = this.logic.snapshot?.context.balls;
        if (!this.onlineTable || !balls || balls === this.lying) return;
        this.lying = balls;
        this.tracker = null;
        this.spinning = null;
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
        const { angle, speed, spin } = e.shot;
        this.angle = angle;
        this.power = this.powerOf(speed);
        this.showPower();
        this.showAim(true);
        this.afterDelay(this.config.botAimMs * 0.6, () => {
            this.power = 0;
            this.showPower();
            this.roll(angle, speed, spin);
        });
    }

    private placeBall(n: number, at: { x: number; y: number }): void {
        this.showBall(addBall(this.world, n, at.x, at.y));
    }

    private showBall(body: Body): void {
        const n = numberOf(body);
        this.show(body, { picture: this.factory.ball(n), pictureScale: 1, color: SNOOKER_BALL_COLORS[kindOf(n)], edge: 0x1a1a1a, layer: 2 });
    }

    /** After a shot: the colours back on their spots, the cue ball in the D after an in-off, a foul called. */
    private onSettled(e: Emitted<'settled'>): void {
        const t = this.config.texts;
        this.syncBalls();
        if (e.respottedBlack && this.onlineTable) return this.flash(t.respotted);
        if (e.respottedBlack) {
            // a tie after the black: the black back on its spot, the cue ball in hand
            for (const b of this.world.bodies.filter((body) => numberOf(body) === 0 || numberOf(body) === COLOUR_ID.black)) this.forget(b);
            this.placeBall(COLOUR_ID.black, SPOTS.black);
            this.placeBall(0, cueSpot(this.world));
            this.flash(t.respotted);
            return;
        }
        for (const ball of this.onlineTable ? [] : e.respot) {
            const colour = colourOf(ball);
            if (colour) this.placeBall(ball, colourSpot(this.world, colour));
        }
        if (!this.cue) this.placeBall(0, cueSpot(this.world));
        if (e.foul) {
            const name = e.by === 'player' ? this.config.botName : t.you;
            this.flash(t.fouls[e.foul], t.penalty.replace('{n}', String(e.penalty)).replace('{name}', name));
            this.notify('foul');
        }
    }

    // ---------------------------------------------------------------- aiming and shooting

    private speedOf(power: number): number {
        return TABLE.maxSpeed * Math.pow(power, SPEED_CURVE);
    }

    private powerOf(speed: number): number {
        return Math.max(MIN_POWER, Math.min(1, Math.pow(speed / TABLE.maxSpeed, 1 / SPEED_CURVE)));
    }

    /** A finger on the table: in the aim step it starts turning the cue, in the power step it starts the pull. */
    private press(pt: { x: number; y: number }): void {
        if (this.phase !== 'player' || !this.cue || this.tracker) return;
        if (this.step === 'aim') this.turning = { start: pt, last: pt, moved: false };
        else if (this.step === 'power') this.pullStart = pt;
    }

    /** The aim step: the cue turns round the cue ball as far as the finger turns round it (far from the ball = finer). */
    private turn(pt: { x: number; y: number }): void {
        const turning = this.turning;
        const cue = this.cue;
        if (!turning || !cue || this.phase !== 'player') return;
        if (Math.hypot(pt.x - turning.start.x, pt.y - turning.start.y) >= TAP) turning.moved = true;
        if (!turning.moved) return;
        const before = Math.atan2(turning.last.y - cue.y, turning.last.x - cue.x);
        const now = Math.atan2(pt.y - cue.y, pt.x - cue.x);
        let delta = now - before;
        if (delta > Math.PI) delta -= 2 * Math.PI;
        if (delta < -Math.PI) delta += 2 * Math.PI;
        this.angle += delta;
        turning.last = pt;
        this.showAim();
    }

    /** The finger left the table in the aim step: a tap points the cue at that point. */
    private aimed(pt: { x: number; y: number }): void {
        const turning = this.turning;
        const cue = this.cue;
        this.turning = null;
        if (!turning || !cue || this.phase !== 'player') return;
        if (!turning.moved && Math.hypot(pt.x - cue.x, pt.y - cue.y) > TABLE.ball) this.angle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
        this.showAim();
    }

    /** The power step: the pull's length is the power (the aim stays). */
    private pull(pt: { x: number; y: number }): void {
        const start = this.pullStart;
        if (!start || this.phase !== 'player') return;
        this.power = Math.min(1, Math.hypot(pt.x - start.x, pt.y - start.y) / PULL_FULL);
        this.showPower();
        this.showAim();
    }

    /** Goes to a step of the player's shot: the gold button, the picker live only in the spin step, the hint. */
    private goTo(step: ShotStep): void {
        this.step = step;
        this.turning = null;
        this.pullStart = null;
        this.power = 0;
        for (const id of STEPS) this.p.steps.commands.emit('setActive', { id, active: id === step });
        this.p.spin.commands.emit('setInteractive', step === 'spin' && this.phase === 'player');
        this.showPower();
        this.showHint();
        this.showAim();
    }

    private release(pt: { x: number; y: number }): void {
        if (!this.pullStart) return;
        this.pull(pt);
        const power = this.power;
        this.endPull();
        if (this.phase === 'player' && power >= MIN_POWER) this.shoot(this.angle, this.speedOf(power), this.spin);
    }

    /** No pull any more: the stick rests behind the ball, the meter shows the ball on. */
    private endPull(): void {
        this.pullStart = null;
        this.power = 0;
        this.showPower();
        if (this.phase === 'player') this.showAim();
    }

    /** The stick behind the cue ball (off its middle by the side spin), and the trajectory guides; hidden when no one aims. */
    private showAim(visible = this.phase === 'player'): void {
        const cue = this.cue;
        const line = visible ? aimLine(this.world, this.angle) : null;
        if (!cue || !line) {
            this.field.commands.emit('setGuides', []);
            this.field.commands.emit('addBody', { id: CUE_STICK, shape: { type: 'capsule', length: STICK_LENGTH, radius: 2.8 }, x: -500, y: -500, alpha: 0 });
            return;
        }
        const spin = this.phase === 'player' ? this.spin : NO_SPIN;
        const guides: FieldGuide[] = [
            { points: [line.from, line.to], color: GUIDE.cue, width: 1.3, alpha: 0.8, dashed: true },
            { circle: { x: line.to.x, y: line.to.y, radius: TABLE.ball }, color: GUIDE.cue, width: 1.1, alpha: 0.75 },
            ...this.ways(line, spin),
        ];
        this.field.commands.emit('setGuides', guides);
        const dir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
        const side = spin.x * TABLE.ball * TIP_REACH;
        const gap = STICK_GAP.min + (STICK_GAP.max - STICK_GAP.min) * this.power;
        const back = TABLE.ball + gap + STICK_LENGTH / 2;
        this.field.commands.emit('addBody', {
            id: CUE_STICK,
            shape: { type: 'capsule', length: STICK_LENGTH, radius: 2.8 },
            x: cue.x - dir.x * back - dir.y * side,
            y: cue.y - dir.y * back + dir.x * side,
            angle: this.angle,
            picture: this.factory.art('cue'),
            pictureScale: 1,
            color: 0xd9b27a,
            edge: 0x5a3a18,
            layer: 3,
        });
    }

    /**
     * The ways after the hit: the struck ball's whole way along the line of centres to a cushion, another ball or a
     * pocket (no bounces), and the cue ball's way off it (bent by follow / draw), both as far as the first thing in the way.
     */
    private ways(line: NonNullable<ReturnType<typeof aimLine>>, spin: Spin): FieldGuide[] {
        const target = line.target;
        const n = line.targetDir;
        const cue = this.cue;
        if (!target || !n || !cue) return [];
        const guides: FieldGuide[] = [];
        const ahead = cast(this.world, SPEC, target, n, [target, cue]);
        const end = { x: target.x + n.x * ahead.distance, y: target.y + n.y * ahead.distance };
        const pocket = ahead.ball ? null : pocketAt(SPEC, end, n);
        guides.push({ points: [{ x: target.x, y: target.y }, end], color: pocket ? GUIDE.pot : GUIDE.ball, width: 1.8, alpha: 0.9 });
        if (pocket) guides.push({ circle: { x: pocket.x, y: pocket.y, radius: pocket.r + 2 }, color: GUIDE.pot, width: 1.6, alpha: 0.9 });
        else guides.push({ circle: { x: end.x, y: end.y, radius: TABLE.ball }, color: GUIDE.ball, width: 1, alpha: 0.6 });
        const dir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
        const after = cueAfterContact(dir, n, spin, Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y));
        if (after) {
            const off = cast(this.world, SPEC, line.to, after, [cue, target]);
            const length = Math.min(AFTER_MAX, off.distance);
            guides.push({ points: [line.to, { x: line.to.x + after.x * length, y: line.to.y + after.y * length }], color: GUIDE.cue, width: 1.2, alpha: 0.6, dashed: true });
        }
        return guides;
    }

    private shoot(angle: number, speed: number, spin: Spin = NO_SPIN): void {
        if (!this.roll(angle, speed, spin)) return;
        for (const id of STEPS) this.p.steps.commands.emit('setEnabled', { id, enabled: false });
        this.p.spin.commands.emit('setInteractive', false);
        this.logic.send(this.onlineTable ? { type: 'SHOOT', shot: { angle, speed, spin } } : { type: 'SHOOT' });
        this.showAim(false);
    }

    private roll(angle: number, speed: number, spin: Spin = NO_SPIN): boolean {
        const cue = this.cue;
        if (!cue) return false;
        cue.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        this.tracker = new ShotTracker();
        this.spinning = new SpinTracker(spin);
        this.showAim(false);
        return true;
    }

    private onTurn(turn: Player, on: On): void {
        this.syncBalls();
        if (turn === 'player') {
            this.spin = NO_SPIN;
            this.p.spin.commands.emit('setSpin', NO_SPIN);
            for (const id of STEPS) this.p.steps.commands.emit('setEnabled', { id, enabled: true });
            this.goTo('aim');
            return;
        }
        for (const id of STEPS) this.p.steps.commands.emit('setEnabled', { id, enabled: false });
        this.p.spin.commands.emit('setInteractive', false);
        this.p.spin.commands.emit('setSpin', NO_SPIN);
        this.showAim(false);
        if (this.onlineTable) return;
        this.afterDelay(this.config.botAimMs * 0.5, () => {
            const ctx = this.logic.snapshot?.context;
            if (!ctx || this.phase !== 'bot') return;
            const shot = chooseShot(this.world, on, levelOf(ctx.level).bot, Math.random);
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

    /** The spin needs the cue ball's speed before each step. */
    protected override advance(dt: number): void {
        this.spinning?.before(this.world);
        super.advance(dt);
    }

    protected afterStep(events: StepEvents, dt: number): void {
        const tracker = this.tracker;
        if (!tracker) return;
        this.spinning?.after(this.world, events);
        const now = performance.now();
        if (now - this.lastClack > CLACK_MS && events.began.some((c) => c.a.tag === 'ball' && c.b.tag === 'ball' && c.speed > 120)) {
            this.lastClack = now;
            this.notify('clack');
        }
        for (const body of tracker.read(this.world, events, dt)) {
            const n = numberOf(body);
            const pocket = POCKETS.reduce((a, b) => (Math.hypot(b.x - body.x, b.y - body.y) < Math.hypot(a.x - body.x, a.y - body.y) ? b : a));
            this.field.commands.emit('burst', { x: pocket.x, y: pocket.y, color: SNOOKER_BALL_COLORS[kindOf(n)], count: 10 });
            this.forget(body);
            if (n > 0) this.notify('potted', { ball: n });
        }
        if (tracker.done) {
            this.tracker = null;
            this.spinning = null;
            this.logic.send({ type: 'SETTLED', result: tracker.result });
        }
    }

    // ---------------------------------------------------------------- state

    private showPower(): void {
        this.p.power.commands.emit('setValue', this.power);
    }

    /** The name of the ball on („червена“, „цветна“, „синя“). */
    private onName(on: On): string {
        const t = this.config.texts;
        return on === 'red' ? t.red : on === 'colour' ? t.anyColour : t.colours[on];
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
        this.showTurn(ctx.winner === null ? ctx.turn : 'over');
        const points = (who: Player) => {
            const playing = ctx.winner === null && ctx.turn === who;
            const run = playing && ctx.breakPoints > 0 ? ` · ${t.breakText.replace('{n}', String(ctx.breakPoints))}` : '';
            return `${ctx.scores[who]}${run}`;
        };
        this.p.you.commands.emit('setScore', points('player'));
        this.p.bot.commands.emit('setScore', points('bot'));
        this.setShown(this.p.steps, phase !== 'over');
        this.setShown(this.p.spin, phase !== 'over');
        this.showHint();
        this.p.field.commands.emit('setInteractive', phase === 'player');
    }

    /** Under the table while no one pulls: what the step asks – in the aim step the ball on and the points left. */
    private showHint(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const t = this.config.texts;
        const status = t.status.replace('{on}', this.onName(ctx.on)).replace('{n}', String(remaining(ctx.onTable, ctx.on)));
        const idle = this.phase !== 'player' || this.step === 'aim' ? (ctx.shots === 0 && this.phase === 'player' ? t.aimHint : status) : this.step === 'spin' ? t.spinHint : t.hint;
        this.p.power.commands.emit('setIdle', idle);
    }

    private flash(title: string, subtitle?: string): void {
        this.showBanner({ title, subtitle, tone: 'warning' });
        this.afterDelay(FLASH_MS, () => {
            if (this.logic.snapshot?.context.winner === null) this.hideBanner();
        });
    }

}

/** The chalk marks on the cloth: the baulk line, the D and the six colour spots. */
function marks(): FieldArea[] {
    const look = { color: MARKS.color, alpha: MARKS.alpha };
    const y = BAULK_Y;
    const half = MARKS.line / 2;
    const line = [
        { x: CLOTH.left, y: y - half },
        { x: CLOTH.right, y: y - half },
        { x: CLOTH.right, y: y + half },
        { x: CLOTH.left, y: y + half },
    ];
    // the D: a half ring below the baulk line, as short pieces (one thin ring polygon is not filled reliably)
    const cx = TABLE.width / 2;
    const steps = 32;
    const at = (r: number, i: number) => ({ x: cx + r * Math.cos((i / steps) * Math.PI), y: y + r * Math.sin((i / steps) * Math.PI) });
    const d = Array.from({ length: steps }, (_, i) => ({ points: [at(D_RADIUS + half, i), at(D_RADIUS + half, i + 1), at(D_RADIUS - half, i + 1), at(D_RADIUS - half, i)], ...look }));
    const spot = (c: { x: number; y: number }) => Array.from({ length: 12 }, (_, i) => ({ x: c.x + MARKS.spot * Math.cos((i * Math.PI) / 6), y: c.y + MARKS.spot * Math.sin((i * Math.PI) / 6) }));
    return [{ points: line, ...look }, ...d, ...Object.values(SPOTS).map((c) => ({ points: spot(c), ...look }))];
}
