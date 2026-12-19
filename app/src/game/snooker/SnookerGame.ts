import type { FieldArea, FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
import { World, type Body, type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chooseShot } from './bot';
import { SNOOKER_BALL_COLORS, SnookerFactory, kindOf, type SnookerComponents } from './SnookerFactory';
import type { SnookerLogic } from './SnookerLogic';
import { DEFAULT_SNOOKER_CONFIG, type SnookerConfig } from './config';
import { COLOUR_ID, colourOf, isOn, levelOf, remaining, type On, type Player } from './rules';
import { BAULK_Y, CLOTH, D_RADIUS, POCKETS, SPOTS, ShotTracker, TABLE, addBall, aimLine, buildTable, colourSpot, cueSpot, numberOf, rack } from './table';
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
/** A pull shorter than this keeps the old aim (the finger has not moved yet), px. */
const PULL_AIM = 6;
/** Released under this power the shot is called off (the finger went back to where it pressed). */
const MIN_POWER = 0.05;
/** Power → speed: power^SPEED_CURVE of the strongest shot, so short pulls give the fine soft shots. */
const SPEED_CURVE = 1.3;
const FLASH_MS = 1700;
/** Two clacks closer than this make one sound, ms. */
const CLACK_MS = 70;
/** The faint rings round the balls on while the player aims. */
const ON_RING = { color: 0xfff4d6, width: 1, alpha: 0.4, gap: 2.2 };

/**
 * „Снукър“ against Георги on a table seen from above. You shoot like at billiards: press anywhere, pull back and
 * release – the cue ball goes the other way, as hard as the pull is long. A red (1), then a colour (2–7, it comes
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
    private lastClack = 0;
    private readonly timers = new Set<ReturnType<typeof setTimeout>>();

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

    /** Keep the scores above the rails and centre the power gauge (or replay) below the table. */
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

    private clearTimers(): void {
        for (const timer of this.timers) clearTimeout(timer);
        this.timers.clear();
    }

    protected stopLogic(): void {
        this.clearTimers();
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
        p.field.commands.emit('setAreas', [...cloth, ...(drawn ? marks() : [])]);
        if (drawn) {
            // drawn table: dark cushions and black pockets
            for (const c of cushions) this.show(c, CUSHION);
            POCKETS.forEach((pk, i) => p.field.commands.emit('addBody', { id: POCKET_VIEW + i, shape: { type: 'circle', radius: pk.r + 2 }, x: pk.x, y: pk.y, color: 0x080808, edge: 0x3a2a14, layer: 0 }));
        }
        this.listen(p.field.output.on('press'), (pt) => {
            if (this.phase === 'player' && this.cue) this.pullStart = pt;
        });
        this.listen(p.field.output.on('drag'), (pt) => this.pull(pt));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt));
        this.listen(p.field.output.on('cancel'), () => this.endPull());

        const on = <T extends SnookerEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.clearTimers();
            this.hideBanner();
            this.rackBalls(e.reds);
            this.angle = -Math.PI / 2;
            this.pullStart = null;
            this.power = 0;
            this.showPower();
        });
        on('turn', (e) => this.onTurn(e.turn, e.on));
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
        for (const ball of rack(this.world, reds)) this.showBall(ball);
    }

    private placeBall(n: number, at: { x: number; y: number }): void {
        this.showBall(addBall(this.world, n, at.x, at.y));
    }

    private showBall(body: Body): void {
        const n = numberOf(body);
        this.show(body, { picture: this.factory.ball(n), pictureScale: 1.06, color: SNOOKER_BALL_COLORS[kindOf(n)], edge: 0x1a1a1a, layer: 2 });
    }

    /** After a shot: the colours back on their spots, the cue ball in the D after an in-off, a foul called. */
    private onSettled(e: Emitted<'settled'>): void {
        const t = this.config.texts;
        if (e.respottedBlack) {
            // a tie after the black: the black back on its spot, the cue ball in hand
            for (const b of this.world.bodies.filter((body) => numberOf(body) === 0 || numberOf(body) === COLOUR_ID.black)) this.forget(b);
            this.placeBall(COLOUR_ID.black, SPOTS.black);
            this.placeBall(0, cueSpot(this.world));
            this.flash(t.respotted);
            return;
        }
        for (const ball of e.respot) {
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

    /** No pull any more: the stick rests behind the ball, the meter shows the ball on. */
    private endPull(): void {
        this.pullStart = null;
        this.power = 0;
        this.showPower();
        if (this.phase === 'player') this.showAim();
    }

    /** The stick behind the cue ball, the guides and the rings round the balls on; hidden when no one aims. */
    private showAim(visible = this.phase === 'player'): void {
        const cue = this.cue;
        const line = visible ? aimLine(this.world, this.angle) : null;
        if (!cue || !line) {
            this.field.commands.emit('setGuides', []);
            this.field.commands.emit('addBody', { id: CUE_STICK, shape: { type: 'capsule', length: STICK_LENGTH, radius: 2.8 }, x: -500, y: -500, alpha: 0 });
            return;
        }
        const guides: FieldGuide[] = [
            { points: [line.from, line.to], color: 0xfff4d6, width: 1.3, alpha: 0.8, dashed: true },
            { circle: { x: line.to.x, y: line.to.y, radius: TABLE.ball }, color: 0xfff4d6, width: 1.1, alpha: 0.75 },
        ];
        if (line.target && line.targetDir) guides.push({ points: [{ x: line.target.x, y: line.target.y }, { x: line.target.x + line.targetDir.x * 40, y: line.target.y + line.targetDir.y * 40 }], color: 0xf6dc95, width: 1.6, alpha: 0.85 });
        if (this.phase === 'player') guides.push(...this.onRings());
        this.field.commands.emit('setGuides', guides);
        const gap = STICK_GAP.min + (STICK_GAP.max - STICK_GAP.min) * this.power;
        const back = TABLE.ball + gap + STICK_LENGTH / 2;
        this.field.commands.emit('addBody', {
            id: CUE_STICK,
            shape: { type: 'capsule', length: STICK_LENGTH, radius: 2.8 },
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

    /** A faint ring round every ball the player may play now. */
    private onRings(): FieldGuide[] {
        const on = this.logic.snapshot?.context.on;
        if (!on) return [];
        return this.world.bodies
            .filter((b) => numberOf(b) > 0 && (on === 'colour' ? colourOf(numberOf(b)) !== null : isOn(numberOf(b), on, null)))
            .map((b) => ({ circle: { x: b.x, y: b.y, radius: TABLE.ball + ON_RING.gap }, color: ON_RING.color, width: ON_RING.width, alpha: ON_RING.alpha }));
    }

    private shoot(angle: number, speed: number): void {
        const cue = this.cue;
        if (!cue) return;
        cue.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        this.tracker = new ShotTracker();
        this.logic.send({ type: 'SHOOT' });
        this.showAim(false);
    }

    private onTurn(turn: Player, on: On): void {
        if (turn === 'player') {
            this.pullStart = null;
            this.power = 0;
            this.showPower();
            this.showAim(true);
            return;
        }
        this.showAim(false);
        this.later(this.config.botAimMs * 0.5, () => {
            const ctx = this.logic.snapshot?.context;
            if (!ctx || this.phase !== 'bot') return;
            const shot = chooseShot(this.world, on, levelOf(ctx.level).bot, Math.random);
            // Георги takes aim (the stick turns to his shot), then shoots
            this.angle = shot.angle;
            this.power = this.powerOf(shot.speed);
            this.showPower();
            this.showAim(true);
            this.later(this.config.botAimMs, () => {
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
            this.field.commands.emit('burst', { x: pocket.x, y: pocket.y, color: SNOOKER_BALL_COLORS[kindOf(n)], count: 10 });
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

    /** The name of the ball on („червена“, „цветна“, „синя“). */
    private onName(on: On): string {
        const t = this.config.texts;
        return on === 'red' ? t.red : on === 'colour' ? t.anyColour : t.colours[on];
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        this.setShown(this.p.power, phase !== 'over');
        this.showReplay(phase === 'over');
        const ctx = s.context;
        const plate = (who: Player, name: string) => {
            const playing = ctx.winner === null && ctx.turn === who;
            const run = playing && ctx.breakPoints > 0 ? ` · ${t.breakText.replace('{n}', String(ctx.breakPoints))}` : '';
            return `${playing ? '● ' : ''}${name} ${ctx.scores[who]}${run}`;
        };
        this.p.you.commands.emit('setText', plate('player', t.you));
        this.p.bot.commands.emit('setText', plate('bot', this.config.botName));
        const idle = ctx.shots === 0 ? t.hint : t.status.replace('{on}', this.onName(ctx.on)).replace('{n}', String(remaining(ctx.onTable, ctx.on)));
        this.p.power.commands.emit('setIdle', idle);
        this.p.field.commands.emit('setInteractive', phase === 'player');
    }

    private flash(title: string, subtitle?: string): void {
        this.showBanner({ title, subtitle, tone: 'warning' });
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
