import type { FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { World, type Body } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BallWatch, COURSE, PULL_FULL, buildHole, placeBall, shotFromPull } from './course';
import { HOLES, TOTAL_PAR, resultName, type Hole, type Point } from './holes';
import { MiniGolfFactory, type MiniGolfComponents } from './MiniGolfFactory';
import type { MiniGolfLogic } from './MiniGolfLogic';
import { DEFAULT_MINI_GOLF_CONFIG, type MiniGolfConfig } from './config';
import type { MiniGolfEmitted, MiniGolfPhase } from './types';

export interface MiniGolfCommands {
    restart: void;
}

export interface MiniGolfOutput {
    phase: MiniGolfPhase;
    shot: { power: number };
    bounce: void;
    sunk: { strokes: number; par: number };
    water: void;
    over: { record: boolean };
}

type Emitted<T extends MiniGolfEmitted['type']> = Extract<MiniGolfEmitted, { type: T }>;

const BEST_KEY = 'mini-golf.best';
/** Views that are not bodies of the world. */
const CUP_VIEW = 400000;
const FLAG_VIEW = 400001;
const POLE_VIEW = 400002;
const TEE_VIEW = 400003;
/** The slope arrows (pictures) take ids from here. */
const ARROW_VIEWS = 400100;
const SPLASH_MS = 700;
/** The flag picture (GPT's, cut): its size on the course and where the pole's foot is (share of the width). */
const FLAG = { width: 16, height: 35, foot: 0.11 };
/** The tee mat picture (≈ 3 : 1). */
const TEE = { width: 34, height: 11 };
/** A slope arrow picture (a chevron pointing right, ≈ 3 : 5). */
const ARROW = { width: 10, height: 17, alpha: 0.6 };

function loadBest(): number | null {
    try {
        const v = Number(globalThis.localStorage?.getItem(BEST_KEY));
        return v > 0 ? v : null;
    } catch {
        return null;
    }
}

function saveBest(best: number): void {
    try {
        globalThis.localStorage?.setItem(BEST_KEY, String(best));
    } catch {
        // no storage: the record lasts this visit
    }
}

/** Where the marks of a slope go (six, across its middle) and which way it pushes (a unit vector). */
function slopeMarks(hole: Hole): { at: Point; d: Point }[] {
    return (hole.slopes ?? []).flatMap((s) => {
        const xs = s.area.map((p) => p.x);
        const ys = s.area.map((p) => p.y);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const f = Math.hypot(s.force.x, s.force.y) || 1;
        const d = { x: s.force.x / f, y: s.force.y / f };
        const n = { x: -d.y, y: d.x };
        return [-40, 0, 40].flatMap((k) => [-1, 1].map((side) => ({ at: { x: cx + n.x * k * side * 0.9 + d.x * k * 0.3, y: cy + n.y * k * side * 0.9 + d.y * k * 0.3 }, d })));
    });
}

/** Chevrons drawn along a slope's push (when there is no arrow picture). */
function slopeChevrons(hole: Hole): FieldGuide[] {
    return slopeMarks(hole).map(({ at, d }) => {
        const n = { x: -d.y, y: d.x };
        return { points: [{ x: at.x - d.x * 8 + n.x * 9, y: at.y - d.y * 8 + n.y * 9 }, at, { x: at.x - d.x * 8 - n.x * 9, y: at.y - d.y * 8 - n.y * 9 }], color: 0xffffff, width: 2.5, alpha: 0.45 };
    });
}

/**
 * „Мини голф“: nine holes; pull back and release to putt. The ball rolls by physics over the green
 * (`course.ts`: borders, bumpers, blocks, a windmill, sand and slopes as forces); `BallWatch` tells when
 * it is in the cup, in the water or stopped, and `MiniGolfLogic` counts the strokes against par.
 */
export class MiniGolfGame extends PhysicsGame<MiniGolfConfig, MiniGolfCommands, MiniGolfOutput> {
    private readonly factory: MiniGolfFactory;
    private logic!: MiniGolfLogic;
    private hole: Hole = HOLES[0];
    private ball: Body | null = null;
    private readonly watch = new BallWatch();
    private shotFrom: Point = HOLES[0].tee;
    private pullStart: Point | null = null;
    private staticGuides: FieldGuide[] = [];
    /** How many slope arrow pictures are on the course (their ids from ARROW_VIEWS). */
    private arrows = 0;
    private readonly timers = new Set<ReturnType<typeof setTimeout>>();

    constructor(settings: Settings<MiniGolfConfig> | undefined, host: GameHost) {
        super('MiniGolf', DEFAULT_MINI_GOLF_CONFIG, settings, host);
        this.factory = new MiniGolfFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): MiniGolfComponents {
        return this.parts as MiniGolfComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): MiniGolfComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ best: loadBest() });
        this.startLoop();
    }

    protected newGame(): void {
        this.logic.send({ type: 'NEW_GAME' });
    }

    private clearTimers(): void {
        for (const timer of this.timers) clearTimeout(timer);
        this.timers.clear();
    }

    protected stopLogic(): void {
        this.clearTimers();
        this.logic?.destroy();
    }

    private get phase(): MiniGolfPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('aiming') ? 'aiming' : s?.hasTag('rolling') ? 'rolling' : s?.hasTag('over') ? 'over' : 'holeDone';
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: COURSE.hz, iterations: 8 });
        this.listen(p.field.output.on('press'), (pt) => {
            if (this.phase === 'aiming' && this.ball) this.pullStart = pt;
        });
        this.listen(p.field.output.on('drag'), (pt) => this.showAim(pt));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt));

        const on = <T extends MiniGolfEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.clearTimers();
            this.hideBanner();
        });
        on('hole', (e) => this.buildHole(e.hole));
        on('water', () => {
            this.flash(this.config.texts.water);
            this.notify('water');
        });
        on('holeDone', (e) => {
            const t = this.config.texts;
            this.showBanner({ title: e.sunk ? resultName(e.strokes, e.par) : t.maxed, subtitle: `${e.strokes} / ${t.par} ${e.par}`, tone: e.sunk && e.strokes <= e.par ? 'success' : 'info' });
            if (e.sunk) this.notify('sunk', { strokes: e.strokes, par: e.par });
            this.later(this.config.holeDoneMs, () => {
                this.hideBanner();
                this.logic.send({ type: 'NEXT' });
            });
        });
        on('over', (e) => {
            const t = this.config.texts;
            saveBest(e.best);
            const fill = (s: string) => s.replace('{total}', String(e.total)).replace('{par}', String(e.par)).replace('{best}', String(e.best));
            this.showBanner({ title: fill(e.record ? t.record : t.over), subtitle: fill(t.overDetails), tone: e.total <= e.par ? 'success' : 'info' });
            this.notify('over', { record: e.record });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- the hole

    private buildHole(index: number): void {
        const hole = HOLES[index];
        this.hole = hole;
        this.clearWorld();
        this.watch.reset();
        this.ball = null;
        const art = (key: Parameters<MiniGolfFactory['art']>[0]) => this.factory.art(key);
        const f = this.field.commands;
        const bodies = buildHole(this.world, hole);
        f.emit('setAreas', [
            { points: hole.green, picture: art('grass'), color: 0x3f9a4a, tile: 96 },
            ...(hole.slopes ?? []).map((s) => ({ points: s.area, color: 0x58b060, alpha: 0.55 })),
            ...(hole.sand ?? []).map((points) => ({ points, picture: art('sand'), color: 0xd9c08a, tile: 96, edge: 0xb89a5a })),
            ...(hole.water ?? []).map((points) => ({ points, picture: art('water'), color: 0x3a7fc0, tile: 96, edge: 0x2a5f90 })),
        ]);
        for (const b of bodies.borders) this.show(b, { picture: art('wall'), color: 0x8a5a2b, edge: 0x4a2a10 });
        for (const b of bodies.bumpers) this.show(b, { picture: art('bumper'), pictureScale: 1.05, color: 0x9a9a92, edge: 0x4a4a44 });
        for (const b of bodies.blocks) this.show(b, { picture: art('wall'), color: 0x7a4a24, edge: 0x3a2010 });
        // the windmill picture is the whole cross (square, as long as a sail) on the first sail; the second is hidden
        const millPicture = art('windmill');
        const reach = (hole.windmill?.length ?? 0) + 8;
        bodies.windmill.forEach((b, i) => this.show(b, millPicture ? { picture: i === 0 ? millPicture : null, pictureSize: { width: reach, height: reach }, alpha: i === 0 ? 1 : 0, layer: 3 } : { color: 0xf2ece0, edge: 0x6a5a40, layer: 3 }));
        const tee = art('tee');
        f.emit('addBody', { id: TEE_VIEW, shape: { type: 'box', width: tee ? TEE.width : 26, height: tee ? TEE.height : 16 }, x: hole.tee.x, y: hole.tee.y, picture: tee, color: 0x2f7a3a, edge: 0xf2ece0, layer: 0 });
        f.emit('addBody', { id: CUP_VIEW, shape: { type: 'circle', radius: COURSE.cup }, x: hole.cup.x, y: hole.cup.y, picture: art('hole'), pictureScale: 1.2, color: 0x101010, edge: 0xf2ece0, layer: 0 });
        this.showFlag(hole.cup, art('flag'));
        this.showSlopes(hole, art('arrow'));
        this.putBall(hole.tee);
    }

    /** The flag in the cup: GPT's picture (its pole's foot in the cup) or a drawn pole and pennant. */
    private showFlag(cup: Point, picture: string | null): void {
        const f = this.field.commands;
        if (picture) {
            f.emit('removeBody', POLE_VIEW);
            f.emit('addBody', { id: FLAG_VIEW, shape: { type: 'box', width: FLAG.width, height: FLAG.height }, x: cup.x + FLAG.width * (0.5 - FLAG.foot), y: cup.y + 1 - FLAG.height / 2, picture, layer: 3 });
            return;
        }
        f.emit('addBody', { id: POLE_VIEW, shape: { type: 'capsule', length: 22, radius: 1.2 }, x: cup.x + 1, y: cup.y - 11, angle: Math.PI / 2, color: 0xf2ece0, edge: 0x8a8a8a, layer: 3 });
        f.emit('addBody', { id: FLAG_VIEW, shape: { type: 'box', width: 14, height: 9 }, x: cup.x + 9, y: cup.y - 18, color: 0xd2453a, edge: 0x8a1a10, layer: 3 });
    }

    /** Which way the slopes push: arrow pictures on the floor, or drawn chevrons. */
    private showSlopes(hole: Hole, picture: string | null): void {
        const f = this.field.commands;
        for (let k = 0; k < this.arrows; k++) f.emit('removeBody', ARROW_VIEWS + k);
        const marks = picture ? slopeMarks(hole) : [];
        marks.forEach(({ at, d }, k) => f.emit('addBody', { id: ARROW_VIEWS + k, shape: { type: 'box', width: ARROW.width, height: ARROW.height }, x: at.x - d.x * 4, y: at.y - d.y * 4, angle: Math.atan2(d.y, d.x), picture, alpha: ARROW.alpha, layer: 0 }));
        this.arrows = marks.length;
        this.staticGuides = picture ? [] : slopeChevrons(hole);
        f.emit('setGuides', this.staticGuides);
    }

    private putBall(at: Point): void {
        this.ball = placeBall(this.world, at);
        this.show(this.ball, { picture: this.factory.art('ball'), pictureScale: 1.05, color: 0xf8f8f4, edge: 0x9a9a9a, layer: 2 });
        this.shotFrom = at;
        this.watch.reset();
    }

    // ---------------------------------------------------------------- putting

    private showAim(pt: Point): void {
        const ball = this.ball;
        if (!this.pullStart || !ball || this.phase !== 'aiming') return;
        const shot = shotFromPull({ x: pt.x - this.pullStart.x, y: pt.y - this.pullStart.y });
        this.p.power.commands.emit('setValue', shot.power);
        if (shot.power < 0.03) {
            this.field.commands.emit('setGuides', this.staticGuides);
            return;
        }
        const speed = Math.hypot(shot.vx, shot.vy);
        const reach = 20 + shot.power * PULL_FULL;
        const end = { x: ball.x + (shot.vx / speed) * reach, y: ball.y + (shot.vy / speed) * reach };
        const color = shot.power > 0.85 ? 0xd2453a : shot.power > 0.5 ? 0xf0c96e : 0xfff4d6;
        this.field.commands.emit('setGuides', [...this.staticGuides, { points: [{ x: ball.x, y: ball.y }, end], color, width: 3, alpha: 0.9, dashed: true }, { circle: { x: end.x, y: end.y, radius: 4 + shot.power * 4 }, color, width: 2 }]);
    }

    private release(pt: Point): void {
        const start = this.pullStart;
        this.pullStart = null;
        this.field.commands.emit('setGuides', this.staticGuides);
        this.p.power.commands.emit('setValue', 0);
        const ball = this.ball;
        if (!start || !ball || this.phase !== 'aiming') return;
        const shot = shotFromPull({ x: pt.x - start.x, y: pt.y - start.y });
        if (shot.power < 0.05) return;
        this.shotFrom = { x: ball.x, y: ball.y };
        ball.setVelocity(shot.vx, shot.vy);
        this.watch.reset();
        this.logic.send({ type: 'SHOT' });
        this.notify('shot', { power: shot.power });
    }

    protected afterStep(events: { began: { a: Body; b: Body; speed: number }[] }, dt: number): void {
        const ball = this.ball;
        if (!ball || this.phase !== 'rolling') return;
        if (events.began.some((c) => (c.a === ball || c.b === ball) && c.speed > 120)) this.notify('bounce');
        const state = this.watch.read(ball, this.hole, dt);
        if (state === 'cup') {
            this.field.commands.emit('burst', { x: this.hole.cup.x, y: this.hole.cup.y, color: 0xf6dc95, count: 16 });
            this.forget(ball);
            this.ball = null;
            this.logic.send({ type: 'SUNK' });
        } else if (state === 'water') {
            this.field.commands.emit('burst', { x: ball.x, y: ball.y, color: 0x9ad0ff, count: 12 });
            this.forget(ball);
            this.ball = null;
            const back = this.shotFrom;
            this.logic.send({ type: 'WATER' });
            this.later(SPLASH_MS, () => {
                if (!this.ball && this.phase === 'aiming') this.putBall(back);
            });
        } else if (state === 'stopped') {
            ball.setVelocity(0, 0, 0);
            this.logic.send({ type: 'STOPPED' });
        }
    }

    // ---------------------------------------------------------------- state

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        this.notify('phase', this.phase);
        this.showReplay(this.phase === 'over');
        const ctx = s.context;
        const index = Math.min(ctx.hole, HOLES.length - 1);
        const total = ctx.cards.reduce((a, c) => a + c, 0) + (s.hasTag('holeDone') || s.hasTag('over') ? 0 : ctx.strokes);
        this.p.hole.commands.emit('setText', `${t.hole} ${index + 1}/${HOLES.length} · ${t.par} ${HOLES[index].par}`);
        this.p.strokes.commands.emit('setText', `${t.strokes} ${ctx.strokes} · ${t.total} ${total}`);
        this.p.field.commands.emit('setInteractive', this.phase === 'aiming');
    }

    private flash(title: string): void {
        this.showBanner({ title, tone: 'warning' });
        this.later(1200, () => {
            if (this.phase === 'aiming' || this.phase === 'rolling') this.hideBanner();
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

/** For docs and tests: par of the round. */
export const MINI_GOLF_PAR = TOTAL_PAR;
