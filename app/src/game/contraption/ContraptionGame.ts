import type { FieldBody, FieldGuide, FieldPoint, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { reach } from '../build-kit/dressing';
import type { StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { Vec } from '../physics/vec';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ContraptionFactory, type ContraptionComponents } from './ContraptionFactory';
import type { ContraptionLogic } from './ContraptionLogic';
import { DEFAULT_CONTRAPTION_CONFIG, type ContraptionConfig } from './config';
import { LEVELS, SHOP, type MachineLevel, type PartKind } from './levels';
import { BALL, BASKET, PART, Run, STREAM, dropBall, fits, newShop, placePart, removePart, settle, type Placed, type Shop } from './machine';
import type { MachineEmitted, MachinePhase } from './moves';

export interface ContraptionCommands {
    restart: void;
}

export interface ContraptionOutput {
    phase: MachinePhase;
    placed: void;
    turned: void;
    started: void;
    won: void;
    failed: void;
}

type Emitted<T extends MachineEmitted['type']> = Extract<MachineEmitted, { type: T }>;

const STORE = 'contraption';
/** Field ids of the views that are not bodies. */
const PIPE_VIEW = 700000;
const BASKET_VIEW = 700001;
const BASKET_FRONT = 700004;
const WAITING_BALL = 700002;
const GHOST_VIEW = 700003;
const SLOT_VIEW = 700010;
const COUNT_VIEW = 700020;
const PART_VIEW = 710000;
const KINDS: PartKind[] = ['plank', 'spring', 'fan'];
const COLORS: Record<PartKind, number> = { plank: 0xa8743a, spring: 0xd84a2a, fan: 0x4a7aa8 };
/** A press this close to a part's middle takes it, px. */
const GRAB = 30;
/**
 * A placed part follows the finger only once the press has moved this far, px; released before that, the
 * press is a tap and turns the part. A finger's tap moves a little, so this is more than `SNAP`: the part
 * stays put until then, so what is shown is what a release does.
 */
const TAP = 14;
/** The gold outline round the chosen part (the one „Завърти“ turns): this far out, px. */
const CHOSEN_PAD = 5;
/** Parts are placed on this grid, px. */
const SNAP = 10;
/** How long a refusal („Няма място…“) stays over the field, ms. */
const REFUSE_MS = 1500;

interface Drag {
    kind: PartKind;
    /** The part it was (moved), or null (new from the box). */
    from: Placed | null;
    at: Vec;
    start: Vec;
    angle: number;
    /** A placed part: it has moved past `TAP` and follows the finger (until then a release turns it). */
    moving: boolean;
}

/**
 * „Верижна машина“: the ball drops from a pipe; place planks, springs and fans from the box so that it
 * rolls, bounces and is blown into the basket (`machine.ts`, real physics). Drag a part out of the box,
 * tap it to turn it, drag it back to take it away; „Старт“ runs the machine, „Отново“ resets the ball.
 * Six puzzles (`levels.ts`); stars for using few parts (`ContraptionLogic`).
 */
export class ContraptionGame extends PhysicsGame<ContraptionConfig, ContraptionCommands, ContraptionOutput> {
    private readonly factory: ContraptionFactory;
    private logic!: ContraptionLogic;
    private shop: Shop | null = null;
    private placed: Placed[] = [];
    private views = new Map<Placed, number>();
    private nextView = PART_VIEW;
    /** The part „Завърти“ turns: the last one placed, moved or touched. */
    private chosen: Placed | null = null;
    private drag: Drag | null = null;
    private watch: Run | null = null;
    /** Hides the refusal banner. */
    private refusal: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<ContraptionConfig> | undefined, host: GameHost) {
        super('Contraption', DEFAULT_CONTRAPTION_CONFIG, settings, host);
        this.factory = new ContraptionFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ContraptionComponents {
        return this.parts as ContraptionComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): ContraptionComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    private get puzzle(): MachineLevel {
        return LEVELS[this.logic.snapshot?.context.level ?? 0];
    }

    private get phase(): MachinePhase {
        const s = this.logic.snapshot;
        return s?.hasTag('building') ? 'building' : s?.hasTag('running') ? 'running' : s?.hasTag('won') ? 'won' : 'failed';
    }

    protected startLogic(level: string): void {
        this.logic.start({ pars: LEVELS.map((l) => l.par), level: Number(level) || 0, opened: this.load<number>('opened') ?? 1, stars: this.load<number[]>('stars') ?? [] });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', level: Number(level) || 0 });
    }

    protected stopLogic(): void {
        this.clearRefusal();
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), (pt) => this.press(pt));
        this.listen(p.field.output.on('drag'), (pt) => this.move(pt));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt));
        this.listen(p.field.output.on('cancel'), () => this.cancel());
        this.listen(p.tools.output.on('action'), (id) => this.act(id));
        const on = <T extends MachineEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('level', (e) => this.openShop(e.level));
        on('started', () => this.runMachine());
        on('reset', () => this.reset());
        on('won', (e) => {
            const t = this.config.texts;
            const ctx = this.logic.snapshot?.context;
            if (ctx) {
                this.save('stars', ctx.stars);
                this.save('opened', ctx.opened);
            }
            const stars = '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars);
            this.showBanner({ title: e.last ? t.allDone : t.won, subtitle: t.wonDetails.replace('{stars}', stars).replace('{used}', String(e.used)), tone: 'success' });
            this.notify('won');
        });
        on('failed', (e) => {
            this.showBanner({ title: this.config.texts.failed, subtitle: e.reason, tone: 'warning' });
            this.notify('failed');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- the workshop

    private openShop(index: number): void {
        this.clearRefusal();
        this.hideBanner();
        this.clearWorld();
        // the views that are not bodies go too: the parts placed in the last puzzle, the box's slots, the basket
        this.field.commands.emit('setBodies', []);
        this.field.commands.emit('setView', { x: 0, y: 0, scale: 1 });
        this.chosen = null;
        const level = LEVELS[index];
        const shop = newShop(level);
        this.shop = shop;
        this.world = shop.world;
        this.placed = [];
        this.views.clear();
        this.drag = null;
        this.watch = null;
        const f = this.field.commands;
        // the box of parts reaches on past the field's edges, under the buttons (the field's bleed)
        const tray = reach([{ x: -10, y: SHOP.tray }, { x: SHOP.width + 10, y: SHOP.tray }, { x: SHOP.width + 10, y: SHOP.height + 10 }, { x: -10, y: SHOP.height + 10 }], { left: 0, right: SHOP.width, bottom: SHOP.height });
        f.emit('setAreas', [{ points: tray, picture: this.factory.art('tray'), color: 0x5a3a20, tile: 120, edge: 0x2a1a0c, trims: [{ picture: this.factory.art('trayTop'), faces: 'up', height: 14, sink: 5 }] }]);
        for (const wall of shop.walls) this.show(wall, { picture: this.factory.art('wall'), color: 0x7a6a58, edge: 0x3a3028, layer: 1 });
        const basket = this.factory.art('basket');
        if (basket) {
            // the whole basket behind the ball, its front wall again in front: the ball falls in, not past it
            const look = { shape: { type: 'box' as const, width: BASKET.width + BASKET.wall * 2 + 10, height: BASKET.height + 10 }, x: level.basket.x, y: level.basket.y - BASKET.height / 2 + 2 };
            f.emit('addBody', { id: BASKET_VIEW, ...look, picture: basket, layer: 1 });
            const front = this.factory.art('basketFront');
            if (front) f.emit('addBody', { id: BASKET_FRONT, ...look, picture: front, layer: 3 });
        } else for (const part of shop.basket) this.show(part, { color: 0xc9a24b, edge: 0x6a4a10, layer: 1 });
        f.emit('addBody', { id: PIPE_VIEW, shape: { type: 'box', width: 32, height: 46 }, x: level.pipe.x, y: level.pipe.y - 14, picture: this.factory.art('pipe'), color: 0x6a6a72, edge: 0x2a2a30, layer: 3 });
        this.showWaitingBall();
        this.showTray();
        this.showStreams();
    }

    private showWaitingBall(): void {
        const level = this.puzzle;
        this.field.commands.emit('addBody', { id: WAITING_BALL, shape: { type: 'circle', radius: BALL }, x: level.pipe.x, y: level.pipe.y + 14, ...this.ballLook() });
    }

    private ballLook(): Omit<FieldBody, 'id' | 'shape' | 'x' | 'y' | 'angle'> {
        return { picture: this.factory.art('ball'), pictureScale: 1.08, color: 0xd8b040, edge: 0x6a4a10, layer: 2 };
    }

    private partLook(kind: PartKind): Omit<FieldBody, 'id' | 'shape' | 'x' | 'y' | 'angle'> {
        return { picture: this.factory.art(kind), color: COLORS[kind], edge: 0x2a1a0c, layer: 2 };
    }

    private kinds(): PartKind[] {
        return KINDS.filter((k) => (this.puzzle.parts[k] ?? 0) > 0);
    }

    private left(kind: PartKind): number {
        return (this.puzzle.parts[kind] ?? 0) - this.placed.filter((p) => p.kind === kind).length - (this.drag && !this.drag.from && this.drag.kind === kind ? 1 : 0);
    }

    private slotX(i: number, n: number): number {
        return (SHOP.width / (n + 1)) * (i + 1);
    }

    /** The box: each kind of part with how many are left. */
    private showTray(): void {
        const f = this.field.commands;
        const kinds = this.kinds();
        kinds.forEach((kind, i) => {
            const size = PART[kind];
            const k = Math.min(1, 64 / size.w);
            const left = this.left(kind);
            const x = this.slotX(i, kinds.length);
            const y = (SHOP.tray + SHOP.height) / 2;
            f.emit('addBody', { id: SLOT_VIEW + i, shape: { type: 'box', width: size.w * k, height: size.h * k }, x, y, ...this.partLook(kind), alpha: left > 0 ? 1 : 0.35, layer: 3 });
            f.emit('addBody', { id: COUNT_VIEW + i, shape: { type: 'circle', radius: 11 }, x: x + 38, y: y - 14, color: 0x1a1208, edge: 0xc9a24b, label: `${left}`, labelColor: 0x1a1208, layer: 3 });
        });
    }

    /** The fans' streams as dashed outlines. */
    private showStreams(extra: Placed | null = null): void {
        const guides: FieldGuide[] = [];
        for (const part of [...this.placed, ...(extra ? [extra] : [])]) {
            if (part.kind !== 'fan') continue;
            const ax = Math.cos(part.angle);
            const ay = Math.sin(part.angle);
            const w = STREAM.width / 2;
            const corner = (along: number, across: number) => ({ x: part.x + ax * along - ay * across, y: part.y + ay * along + ax * across });
            guides.push({ points: [corner(16, -w), corner(STREAM.length, -w), corner(STREAM.length, w), corner(16, w)], color: 0xe8f4ff, width: 1.5, alpha: 0.7, dashed: true });
        }
        const chosen = this.chosen;
        if (chosen && !this.drag && this.phase === 'building' && this.placed.includes(chosen)) guides.push(this.outline(chosen));
        this.field.commands.emit('setGuides', guides);
    }

    /** A gold line round a part (the chosen one). */
    private outline(part: Placed): FieldGuide {
        const { w, h } = PART[part.kind];
        const c = Math.cos(part.angle);
        const s = Math.sin(part.angle);
        const corner = (x: number, y: number) => ({ x: part.x + x * c - y * s, y: part.y + x * s + y * c });
        const a = w / 2 + CHOSEN_PAD;
        const b = h / 2 + CHOSEN_PAD;
        return { points: [corner(-a, -b), corner(a, -b), corner(a, b), corner(-a, b), corner(-a, -b)], color: 0xffd860, width: 2, alpha: 0.95 };
    }

    // ---------------------------------------------------------------- moving parts

    private press(pt: FieldPoint): void {
        if (this.phase !== 'building' || !this.shop) return;
        this.hideBanner();
        if (pt.y > SHOP.tray) {
            const kinds = this.kinds();
            const i = kinds.findIndex((_, j) => Math.abs(pt.x - this.slotX(j, kinds.length)) < 50);
            if (i < 0 || this.left(kinds[i]) <= 0) return;
            this.drag = { kind: kinds[i], from: null, at: pt, start: pt, angle: 0, moving: true };
            this.showTray();
            this.showGhost();
            return;
        }
        const hit = [...this.placed].reverse().find((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < Math.max(GRAB, PART[p.kind].w / 2 * 0.8));
        if (!hit) return;
        removePart(this.shop, hit);
        this.drag = { kind: hit.kind, from: hit, at: { x: hit.x, y: hit.y }, start: pt, angle: hit.angle, moving: false };
    }

    private snapped(pt: Vec): Vec {
        return { x: Math.round(pt.x / SNAP) * SNAP, y: Math.round(pt.y / SNAP) * SNAP };
    }

    /** Where the part being moved would go (snapped). `release` passes its drag: by then `this.drag` is already cleared. */
    private candidate(d: Drag): Placed {
        return { kind: d.kind, ...this.snapped(d.at), angle: d.angle };
    }

    private showGhost(): void {
        const d = this.drag;
        if (!d || !this.shop) return;
        const c = this.candidate(d);
        const ok = c.y < SHOP.tray && fits(this.shop, this.puzzle, c, d.from);
        const id = d.from ? this.views.get(d.from)! : GHOST_VIEW;
        const size = PART[d.kind];
        this.field.commands.emit('addBody', { id, shape: { type: 'box', width: size.w, height: size.h }, x: c.x, y: c.y, angle: c.angle, ...this.partLook(d.kind), alpha: 0.85, layer: 3 });
        this.field.commands.emit('tintBodies', [{ id, tint: ok ? 0xffffff : 0xff6a5a }]);
        this.showStreams(c.kind === 'fan' ? c : null);
    }

    private move(pt: FieldPoint): void {
        const d = this.drag;
        if (!d || this.phase !== 'building') return;
        if (d.from && !d.moving) {
            // still a tap: the part stays put
            if (Math.hypot(pt.x - d.start.x, pt.y - d.start.y) < TAP) return;
            d.moving = true;
        }
        d.at = d.from ? { x: d.from.x + pt.x - d.start.x, y: d.from.y + pt.y - d.start.y } : pt;
        this.showGhost();
    }

    private release(pt: FieldPoint): void {
        const d = this.drag;
        const shop = this.shop;
        if (!d || !shop) {
            this.drag = null;
            return;
        }
        // the machine started (or the puzzle changed) under the finger: the part goes back where it was
        if (this.phase !== 'building') return this.cancel();
        this.drag = null;
        const f = this.field.commands;
        if (d.from && !d.moving) {
            // a tap turns it (when it fits turned)
            this.chosen = this.turn(d.from);
        } else {
            const c = this.candidate(d);
            const view = d.from ? this.views.get(d.from)! : GHOST_VIEW;
            if (pt.y > SHOP.tray) {
                // back in the box
                f.emit('removeBody', view);
                if (d.from) this.drop(d.from);
            } else if (fits(shop, this.puzzle, c, d.from)) {
                if (d.from) this.replace(d.from, c);
                else {
                    f.emit('removeBody', GHOST_VIEW);
                    this.add(c);
                }
                this.chosen = c;
                this.notify('placed');
            } else if (d.from) {
                this.replace(d.from, d.from);
                this.chosen = d.from;
            } else f.emit('removeBody', GHOST_VIEW);
        }
        this.showTray();
        this.showStreams();
        this.logic.send({ type: 'PARTS', used: this.placed.length });
        this.showState();
    }

    /** A new part in the workshop. */
    private add(part: Placed): void {
        placePart(this.shop!, part);
        this.placed.push(part);
        const id = this.nextView++;
        this.views.set(part, id);
        const size = PART[part.kind];
        this.field.commands.emit('addBody', { id, shape: { type: 'box', width: size.w, height: size.h }, x: part.x, y: part.y, angle: part.angle, ...this.partLook(part.kind) });
    }

    /** A part (already out of the world) put back as `next`. */
    private replace(old: Placed, next: Placed): void {
        const id = this.views.get(old)!;
        this.views.delete(old);
        this.placed = this.placed.filter((p) => p !== old);
        this.field.commands.emit('removeBody', id);
        this.add(next);
    }

    /**
     * The part being moved goes back where it was (a new one back into the box): a second finger came down
     * (a pinch to zoom, a button), or the machine started under the finger.
     */
    private cancel(): void {
        const d = this.drag;
        this.drag = null;
        if (!d || !this.shop) return;
        if (d.from) this.replace(d.from, d.from);
        else this.field.commands.emit('removeBody', GHOST_VIEW);
        this.showTray();
        this.showStreams();
    }

    /** A part taken back into the box. */
    private drop(part: Placed): void {
        this.views.delete(part);
        this.placed = this.placed.filter((p) => p !== part);
        if (this.chosen === part) this.chosen = null;
    }

    /**
     * Turns a placed part (already out of the world) by its step – or by more steps when the next turn has no
     * room – and puts it back; with no room at all it stays as it was and the player is told. Only turns that
     * change the part count: a plank or a spring half a turn on is the same part (`PART.period`).
     * Returns the part as it is now.
     */
    private turn(part: Placed): Placed {
        const { turn: step, period } = PART[part.kind];
        const steps = Math.round(period / step);
        for (let k = 1; k < steps; k++) {
            const turned = { ...part, angle: settle(part.kind, part.angle + k * step) };
            if (!fits(this.shop!, this.puzzle, turned, part)) continue;
            this.replace(part, turned);
            this.notify('turned');
            return turned;
        }
        this.replace(part, part);
        this.refuse(this.config.texts.noRoom);
        return part;
    }

    /**
     * A button of the bar. A part still held by another finger goes back where it was first: turning or
     * starting under a drag would leave the part half-moved (doubled, or without a body).
     */
    private act(id: string): void {
        if (this.drag) this.cancel();
        if (id === 'TURN') this.turnChosen();
        else this.logic.send({ type: id as 'START' | 'RESET' | 'NEXT' });
    }

    /** „Завърти“: the chosen part one step on. */
    private turnChosen(): void {
        const part = this.chosen;
        if (!part || !this.shop || this.drag || this.phase !== 'building' || !this.placed.includes(part)) return;
        removePart(this.shop, part);
        this.chosen = this.turn(part);
        this.showStreams();
        this.showState();
    }

    /** A short warning over the field (a newer one gets its whole time). */
    private refuse(text: string): void {
        this.clearRefusal();
        this.showBanner({ title: text, tone: 'warning' });
        this.refusal = setTimeout(() => {
            this.refusal = null;
            if (this.phase === 'building') this.hideBanner();
        }, REFUSE_MS);
    }

    private clearRefusal(): void {
        if (this.refusal) clearTimeout(this.refusal);
        this.refusal = null;
    }

    // ---------------------------------------------------------------- running

    private runMachine(): void {
        const shop = this.shop;
        if (!shop) return;
        this.hideBanner();
        this.field.commands.emit('removeBody', WAITING_BALL);
        if (shop.ball) this.forget(shop.ball);
        this.show(dropBall(shop, this.puzzle), this.ballLook());
        this.watch = new Run(shop);
        this.notify('started');
    }

    private reset(): void {
        const shop = this.shop;
        this.watch = null;
        this.hideBanner();
        if (shop?.ball) {
            this.forget(shop.ball);
            shop.ball = null;
        }
        this.showWaitingBall();
    }

    protected afterStep(events: StepEvents, dt: number): void {
        if (!this.watch || this.phase !== 'running') return;
        const result = this.watch.update(dt, events.sensors);
        if (!result) return;
        this.watch = null;
        if (result === 'basket') {
            this.field.commands.emit('burst', { x: this.puzzle.basket.x, y: this.puzzle.basket.y - BASKET.height, color: 0xffd860, count: 16, size: 3 });
            this.logic.send({ type: 'BASKET' });
        } else this.logic.send({ type: 'MISSED', reason: result === 'fell' ? this.config.texts.fell : this.config.texts.stopped });
    }

    // ---------------------------------------------------------------- state on screen

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        const ctx = s.context;
        const stars = ctx.stars[ctx.level] ? ' ' + '★'.repeat(ctx.stars[ctx.level]) : '';
        this.p.level.commands.emit('setText', `${t.level} ${ctx.level + 1} · ${LEVELS[ctx.level].name}${stars}`);
        this.p.parts.commands.emit('setText', t.parts.replace('{used}', String(this.placed.length)));
        const last = ctx.level + 1 >= LEVELS.length;
        const turnable = !!this.chosen && this.placed.includes(this.chosen);
        this.p.tools.commands.emit('showOnly', phase === 'building' ? (turnable ? ['TURN', 'START'] : ['START']) : phase === 'won' && !last ? ['RESET', 'NEXT'] : ['RESET']);
        this.showStreams();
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
