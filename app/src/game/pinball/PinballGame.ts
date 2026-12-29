import { readNumber } from '../base/GameStorage';
import type { FieldBody, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { World, type Body, type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { PinballFactory, type PinballComponents } from './PinballFactory';
import type { PinballLogic } from './PinballLogic';
import { DEFAULT_PINBALL_CONFIG, type PinballConfig } from './config';
import { BALLS } from './rules';
import { PIN, buildTable, capBall, drained, driveFlipper, inLane, kick, launchBall, type FlipperSide, type PinTable } from './table';
import type { PinballEmitted, PinballPhase } from './types';

export interface PinballCommands {
    restart: void;
}

export interface PinballOutput {
    phase: PinballPhase;
    flip: void;
    bump: void;
    bonus: void;
    drained: { last: boolean };
    over: { record: boolean };
}

type Emitted<T extends PinballEmitted['type']> = Extract<PinballEmitted, { type: T }>;

const BEST_KEY = 'pinball.best';
/** Views that are not bodies of the world: the kickers' pictures (over each triangle) and the plunger. */
const KICKER_VIEW = 600000;
const PLUNGER_VIEW = 600010;
const READY_BALL = 600011;
/** A ball almost still in the lane this long is launched again, s. */
const LANE_REST_S = 1;

/**
 * „Пинбол“: launch the ball, keep it in play with the flippers (hold the left / right half), score on
 * bumpers, kickers and the three targets. The table is physics (`table.ts`): flippers are kinematic
 * capsules turned every step (their speed throws the ball), bumpers and kickers add a kick on contact.
 * `PinballLogic` counts points, lit targets and the three balls.
 */
export class PinballGame extends PhysicsGame<PinballConfig, PinballCommands, PinballOutput> {
    private readonly factory: PinballFactory;
    private logic!: PinballLogic;
    private table!: PinTable;
    private ball: Body | null = null;
    private readonly up: Record<FlipperSide, boolean> = { left: false, right: false };
    private laneRest = 0;

    constructor(settings: Settings<PinballConfig> | undefined, host: GameHost) {
        super('Pinball', DEFAULT_PINBALL_CONFIG, settings, host);
        this.factory = new PinballFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): PinballComponents {
        return this.parts as PinballComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): PinballComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ best: readNumber(this.host.storage, BEST_KEY) });
        this.startLoop();
    }

    protected newGame(): void {
        this.logic.send({ type: 'NEW_GAME' });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private get phase(): PinballPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('ready') ? 'ready' : s?.hasTag('over') ? 'over' : 'playing';
    }

    private targetLook(lit: boolean): Omit<FieldBody, 'id' | 'shape' | 'x' | 'y'> {
        // the picture lies (2 : 1), the targets stand on the left wall; lit = brighter
        return { picture: this.factory.art('target'), pictureTurn: Math.PI / 2, pictureScale: 1.05, color: lit ? 0xf6dc95 : 0xb2223a, edge: 0xc9a24b, alpha: lit ? 1 : 0.5 };
    }

    protected wire(): void {
        const p = this.p;
        const art = (key: Parameters<PinballFactory['art']>[0]) => this.factory.art(key);
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: PIN.hz, iterations: 8 });
        this.table = buildTable(this.world);
        for (const w of this.table.walls) this.show(w, { picture: art('rail'), color: 0xc9a24b, edge: 0x6a4a18 });
        for (const b of this.table.bumpers) this.show(b, { picture: art('bumper'), pictureScale: 1.08, color: 0xb2223a, edge: 0xf0c96e, layer: 2 });
        // the kicker's picture is the whole triangle: one view over it (the left one; the right is mirrored)
        const kicker = art('kicker');
        this.table.kickers.forEach((k) => this.show(k, kicker ? { alpha: 0 } : { color: 0xf2ece0, edge: 0xc9a24b }));
        if (kicker) this.table.kickers.forEach((body, i) => {
            const { width, height, radius } = PIN.kicker;
            p.field.commands.emit('addBody', {
                id: KICKER_VIEW + i, shape: { type: 'box', width: width + 2 * radius, height: height + 2 * radius },
                x: body.x, y: body.y, picture: kicker, mirror: i === 1, layer: 1,
            });
        });
        for (const t of this.table.targets) this.show(t, this.targetLook(false));
        // one flipper picture (big end = the pivot): the right one is turned half round, so flipped top ↔ bottom
        for (const side of ['left', 'right'] as const) this.show(this.table.flippers[side], { picture: art('flipper'), pictureScale: 1.06, flip: side === 'right', color: 0xf2ece0, edge: 0xc9a24b, layer: 2 });
        if (art('plunger')) p.field.commands.emit('addBody', { id: PLUNGER_VIEW, shape: { type: 'box', width: 20, height: 23 }, x: PIN.start.x, y: PIN.height - 22, picture: art('plunger'), layer: 0 });

        this.world.beforeStep = (h) => {
            for (const side of ['left', 'right'] as const) driveFlipper(this.table.flippers[side], side, this.up[side], h);
            if (this.ball) capBall(this.ball);
        };
        this.listen(p.field.output.on('press'), (pt) => {
            if (this.phase === 'ready') return this.logic.send({ type: 'LAUNCH' });
            if (this.phase !== 'playing') return;
            this.up[pt.x < PIN.width / 2 ? 'left' : 'right'] = true;
            this.notify('flip');
        });
        this.listen(p.field.output.on('release'), () => {
            this.up.left = false;
            this.up.right = false;
        });

        const on = <T extends PinballEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            if (this.ball) this.forget(this.ball);
            this.ball = null;
            for (const t of this.table.targets) this.restyle(t, this.targetLook(false));
        });
        on('ready', () => {
            p.hint.commands.emit('setText', this.config.texts.launch);
            p.field.commands.emit('removeBody', READY_BALL);
            p.field.commands.emit('addBody', {
                id: READY_BALL, shape: { type: 'circle', radius: PIN.ball }, ...PIN.start,
                picture: art('ball'), ballRim: 0xffffff, color: 0xd8dde3, layer: 3,
            });
        });
        on('launched', () => {
            p.field.commands.emit('removeBody', READY_BALL);
            this.ball = launchBall(this.world, Math.random);
            this.show(this.ball, { picture: art('ball'), pictureScale: 1.06, ballRim: 0xffffff, color: 0xd8dde3, edge: 0x5a6068, layer: 3 });
            this.laneRest = 0;
            p.hint.commands.emit('setText', this.config.texts.play);
        });
        on('scored', (e) => {
            if (this.ball) this.field.commands.emit('floatText', {
                x: this.ball.x, y: this.ball.y, text: `+${e.points}`,
                color: e.bonus ? 0xffe256 : e.hit === 'kicker' ? 0xffdca2 : e.hit === 'target' ? 0xffba70 : 0xfff4cf,
            });
            e.lit.forEach((on, i) => this.restyle(this.table.targets[i], this.targetLook(on)));
            if (e.bonus) {
                if (this.ball) this.field.commands.emit('burst', { x: this.ball.x, y: this.ball.y, color: 0xffdc48, count: 16 });
                this.notify('bonus');
            }
        });
        on('drained', (e) => {
            if (!e.last) this.showBanner({ title: this.config.texts.lost, tone: 'info' }, 1000);
            this.notify('drained', { last: e.last });
        });
        on('over', (e) => {
            const t = this.config.texts;
            this.host.storage.set(BEST_KEY, String(e.best));
            this.showBanner({ title: (e.record ? t.record : t.over).replace('{score}', String(e.score)), tone: e.record ? 'success' : 'info' });
            this.notify('over', { record: e.record });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    protected afterStep(events: StepEvents, dt: number): void {
        const ball = this.ball;
        if (!ball) return;
        for (const c of events.began) {
            const other = c.a === ball ? c.b : c.b === ball ? c.a : null;
            if (!other) continue;
            if (other.tag === 'bumper') {
                kick(ball, other, PIN.bumperKick);
                this.field.commands.emit('pulse', other.id);
                this.field.commands.emit('burst', { x: ball.x, y: ball.y, color: 0xf6dc95, count: 8, size: 2.5 });
                this.logic.send({ type: 'HIT', hit: 'bumper', index: this.table.bumpers.indexOf(other) });
                this.notify('bump');
            } else if (other.tag === 'kicker' && c.speed > 60) {
                kick(ball, other, PIN.kickerKick);
                const index = this.table.kickers.indexOf(other);
                this.field.commands.emit('pulse', this.factory.art('kicker') ? KICKER_VIEW + index : other.id);
                this.logic.send({ type: 'HIT', hit: 'kicker', index });
                this.notify('bump');
            } else if (other.tag === 'target' && c.speed > 40) {
                this.field.commands.emit('pulse', other.id);
                this.logic.send({ type: 'HIT', hit: 'target', index: this.table.targets.indexOf(other) });
            }
        }
        if (drained(ball)) {
            this.forget(ball);
            this.ball = null;
            this.logic.send({ type: 'DRAIN' });
            return;
        }
        // a ball that fell back into the lane goes up again
        this.laneRest = inLane(ball) && ball.speed < 8 ? this.laneRest + dt : 0;
        if (this.laneRest > LANE_REST_S) {
            ball.setVelocity(0, -1300);
            this.laneRest = 0;
        }
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        this.notify('phase', this.phase);
        this.showReplay(this.phase === 'over');
        this.p.score.commands.emit('setText', `${t.score} ${s.context.score}`);
        this.p.balls.commands.emit('setText', `${t.ball} ${Math.min(s.context.ball, BALLS)}/${BALLS} · ${t.best} ${s.context.best}`);
    }
}
