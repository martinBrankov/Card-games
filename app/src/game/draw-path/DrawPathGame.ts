import type { FieldBody, FieldPoint, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import type { BuildLogic } from '../build-kit/BuildLogic';
import type { BuildEmitted, BuildPhase } from '../build-kit/moves';
import type { Body, StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { Vec } from '../physics/vec';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_DRAW_PATH_CONFIG, type DrawPathConfig } from './config';
import { BALL, CUP, PIECE, Roll, addPiece, newPage, release, type Page } from './course';
import { DrawPathFactory, type DrawPathComponents } from './DrawPathFactory';
import { LEVELS, type DrawLevel } from './levels';

export interface DrawPathCommands {
    restart: void;
}

export interface DrawPathOutput {
    phase: BuildPhase;
    drawn: void;
    erased: void;
    go: void;
    won: void;
    failed: void;
}

type Emitted<T extends BuildEmitted['type']> = Extract<BuildEmitted, { type: T }>;

interface Stroke {
    pieces: Body[];
    points: Vec[];
    length: number;
}

const STORE = 'draw-path';
const CUP_VIEW = 800000;
const INK = 0x1c2a48;
/** A tap this close to a line erases it, px. */
const ERASE = 12;

/** Distance from `p` to the segment a–b. */
function toSegment(p: Vec, a: Vec, b: Vec): number {
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey || 1)));
    return Math.hypot(a.x + ex * t - p.x, a.y + ey * t - p.y);
}

/**
 * „Начертай пътя“: draw lines with a finger (the ink is limited), then let the ball go – it rolls, bounces
 * and falls with real physics (`course.ts`) and must reach the cup, past spikes and walls. Lines stay
 * between tries; a tap erases one. The logic is the building games' (`BuildLogic`: the ink is the budget,
 * the ball is the test, stars for the ink left). Eight pages (`levels.ts`).
 */
export class DrawPathGame extends PhysicsGame<DrawPathConfig, DrawPathCommands, DrawPathOutput> {
    private readonly factory: DrawPathFactory;
    private logic!: BuildLogic;
    private page: Page | null = null;
    private strokes: Stroke[] = [];
    private drawing: Stroke | null = null;
    private roll: Roll | null = null;
    private pressAt: Vec | null = null;

    constructor(settings: Settings<DrawPathConfig> | undefined, host: GameHost) {
        super('DrawPath', DEFAULT_DRAW_PATH_CONFIG, settings, host);
        this.factory = new DrawPathFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): DrawPathComponents {
        return this.parts as DrawPathComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): DrawPathComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    private get sheet(): DrawLevel {
        return LEVELS[this.logic.snapshot?.context.level ?? 0];
    }

    private get phase(): BuildPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('building') ? 'building' : s?.hasTag('testing') ? 'testing' : s?.hasTag('won') ? 'won' : 'failed';
    }

    private get used(): number {
        return this.strokes.reduce((sum, s) => sum + s.length, 0) + (this.drawing?.length ?? 0);
    }

    protected startLogic(level: string): void {
        this.logic.start({ budgets: LEVELS.map((l) => l.ink), level: Number(level) || 0, opened: this.load<number>('opened') ?? 1, stars: this.load<number[]>('stars') ?? [] });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', level: Number(level) || 0 });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), (pt) => this.press(pt));
        this.listen(p.field.output.on('drag'), (pt) => this.drag(pt));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt));
        this.listen(p.field.output.on('cancel'), () => this.cancel());
        this.listen(p.tools.output.on('action'), (id) => this.tool(id));
        const on = <T extends BuildEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('level', (e) => this.openPage(e.level));
        on('refused', () => {
            this.showBanner({ title: this.config.texts.empty, tone: 'warning' });
            setTimeout(() => this.phase === 'building' && this.hideBanner(), 1500);
        });
        on('testing', () => this.letGo());
        on('won', (e) => {
            const t = this.config.texts;
            const ctx = this.logic.snapshot?.context;
            if (ctx) {
                this.save('stars', ctx.stars);
                this.save('opened', ctx.opened);
            }
            const stars = '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars);
            this.showBanner({ title: e.last ? t.allDone : t.won, subtitle: t.wonDetails.replace('{stars}', stars).replace('{used}', String(Math.round((e.cost / e.budget) * 100))), tone: 'success' });
            this.notify('won');
        });
        on('failed', (e) => {
            this.showBanner({ title: this.config.texts.failed, subtitle: e.reason, tone: 'warning' });
            this.notify('failed');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private tool(id: string): void {
        if (id === 'GO') return this.logic.send({ type: 'TEST' });
        if (id === 'RETRY') return this.logic.send({ type: 'EDIT' });
        if (id === 'NEXT') return this.logic.send({ type: 'NEXT' });
        if (this.phase !== 'building') return;
        if (id === 'UNDO' && this.strokes.length) this.erase(this.strokes[this.strokes.length - 1]);
        if (id === 'CLEAR') for (const stroke of [...this.strokes]) this.erase(stroke);
    }

    // ---------------------------------------------------------------- the page

    private openPage(index: number): void {
        this.hideBanner();
        this.clearWorld();
        this.field.commands.emit('setView', { x: 0, y: 0, scale: 1 });
        this.strokes = [];
        this.drawing = null;
        this.roll = null;
        const level = LEVELS[index];
        const page = newPage(level);
        this.page = page;
        this.world = page.world;
        for (const wall of page.walls) this.show(wall, { picture: this.factory.art('wall'), color: 0x8a6a48, edge: 0x4a3420, layer: 1 });
        for (const spike of page.spikes) this.show(spike, { picture: this.factory.art('spikes'), color: 0x9a9aa8, edge: 0x3a3a48, layer: 1 });
        const cup = this.factory.art('cup');
        if (cup) this.field.commands.emit('addBody', { id: CUP_VIEW, shape: { type: 'box', width: CUP.width + CUP.wall * 2 + 8, height: CUP.height + 8 }, x: level.cup.x, y: level.cup.y - CUP.height / 2 + 2, picture: cup, layer: 1 });
        else for (const part of page.cup) this.show(part, { color: 0xc9a24b, edge: 0x6a4a10, layer: 1 });
        this.showBall();
        this.sendInk();
    }

    private ballLook(): Omit<FieldBody, 'id' | 'shape' | 'x' | 'y' | 'angle'> {
        return { picture: this.factory.art('ball'), pictureScale: 1.08, color: 0xd83a2a, edge: 0x6a1a10, layer: 3 };
    }

    private showBall(): void {
        if (this.page) this.show(this.page.ball, this.ballLook());
    }

    private letGo(): void {
        const page = this.page;
        if (!page) return;
        this.hideBanner();
        this.forget(page.ball);
        release(page, this.sheet);
        this.showBall();
        this.roll = new Roll(page);
        this.notify('go');
    }

    /** The ball back where it starts (the lines stay). */
    private resetBall(): void {
        const page = this.page;
        if (!page || page.ball.kind === 'static') return;
        this.forget(page.ball);
        page.ball = page.world.add({ kind: 'static', shape: { type: 'circle', radius: BALL }, x: this.sheet.ball.x, y: this.sheet.ball.y, tag: 'ball' });
        this.showBall();
        this.roll = null;
    }

    protected afterStep(events: StepEvents, dt: number): void {
        if (!this.roll || this.phase !== 'testing') return;
        const result = this.roll.update(dt, events.sensors);
        if (!result) return;
        this.roll = null;
        const t = this.config.texts;
        if (result === 'cup') {
            this.field.commands.emit('burst', { x: this.sheet.cup.x, y: this.sheet.cup.y - CUP.height, color: 0xffd860, count: 16, size: 3 });
            this.logic.send({ type: 'PASSED' });
        } else this.logic.send({ type: 'FAILED', reason: result === 'spikes' ? t.spikes : result === 'fell' ? t.fell : t.stopped });
    }

    // ---------------------------------------------------------------- drawing

    private press(pt: FieldPoint): void {
        if (this.phase !== 'building' || !this.page) return;
        this.hideBanner();
        this.pressAt = pt;
        this.drawing = { pieces: [], points: [pt], length: 0 };
    }

    private drag(pt: FieldPoint): void {
        const stroke = this.drawing;
        const page = this.page;
        if (!stroke || !page || this.phase !== 'building') return;
        const last = stroke.points[stroke.points.length - 1];
        const d = Math.hypot(pt.x - last.x, pt.y - last.y);
        if (d < PIECE) return;
        const left = this.sheet.ink - this.used;
        if (left < 2) return;
        // the last piece is cut to the ink that is left
        const k = Math.min(1, left / d);
        const end = { x: last.x + (pt.x - last.x) * k, y: last.y + (pt.y - last.y) * k };
        const piece = addPiece(page.world, last, end);
        this.show(piece, { color: INK, edge: INK, layer: 2 });
        stroke.pieces.push(piece);
        stroke.points.push(end);
        stroke.length += d * k;
        this.sendInk();
    }

    private release(pt: FieldPoint): void {
        const stroke = this.drawing;
        const at = this.pressAt;
        this.drawing = null;
        this.pressAt = null;
        if (!stroke || this.phase !== 'building') return;
        if (stroke.pieces.length) {
            this.strokes.push(stroke);
            this.notify('drawn');
            this.sendInk();
            return;
        }
        // a tap: erase the line under it
        if (at && Math.hypot(pt.x - at.x, pt.y - at.y) < 6) {
            const hit = this.strokes.find((s) => s.points.some((q, i) => i > 0 && toSegment(pt, s.points[i - 1], q) < ERASE));
            if (hit) this.erase(hit);
        }
    }

    /** A second finger came down (a pinch to zoom): the line being drawn is taken back. */
    private cancel(): void {
        const stroke = this.drawing;
        this.drawing = null;
        this.pressAt = null;
        if (!stroke) return;
        for (const piece of stroke.pieces) this.forget(piece);
        this.sendInk();
    }

    private erase(stroke: Stroke): void {
        for (const piece of stroke.pieces) this.forget(piece);
        this.strokes = this.strokes.filter((s) => s !== stroke);
        this.notify('erased');
        this.sendInk();
    }

    private sendInk(): void {
        this.logic.send({ type: 'COST', cost: this.used });
        this.showInk();
    }

    // ---------------------------------------------------------------- state on screen

    private showInk(): void {
        const left = Math.max(0, Math.round(100 * (1 - this.used / this.sheet.ink)));
        this.p.ink.commands.emit('setText', this.config.texts.ink.replace('{left}', String(left)));
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        const ctx = s.context;
        const stars = ctx.stars[ctx.level] ? ' ' + '★'.repeat(ctx.stars[ctx.level]) : '';
        this.p.level.commands.emit('setText', `${t.level} ${ctx.level + 1} · ${LEVELS[ctx.level].name}${stars}`);
        this.showInk();
        const last = ctx.level + 1 >= LEVELS.length;
        this.p.tools.commands.emit('showOnly', phase === 'building' ? ['UNDO', 'CLEAR', 'GO'] : phase === 'won' && !last ? ['RETRY', 'NEXT'] : ['RETRY']);
        if (phase === 'building') {
            this.resetBall();
            if (!this.roll) this.hideBanner();
        }
    }

    private save(key: string, value: unknown): void {
        try {
            globalThis.localStorage?.setItem(`${STORE}.${key}`, JSON.stringify(value));
        } catch {
            // no storage: kept for this visit only
        }
    }

    private load<T>(key: string): T | null {
        try {
            const raw = globalThis.localStorage?.getItem(`${STORE}.${key}`);
            return raw ? (JSON.parse(raw) as T) : null;
        } catch {
            return null;
        }
    }
}
