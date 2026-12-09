import type { FieldBody, FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { World, type Body } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { JAR, addTreasure, buildJar, dropX, findMerges, levelOf, merge } from './jar';
import { MergeFactory, type MergeComponents } from './MergeFactory';
import type { MergeLogic } from './MergeLogic';
import { DEFAULT_MERGE_CONFIG, type MergeConfig } from './config';
import { COLORS, radiusOf } from './rules';
import type { MergeEmitted, MergePhase } from './types';

export interface MergeCommands {
    restart: void;
}

export interface MergeOutput {
    phase: MergePhase;
    dropped: { level: number };
    merged: { level: number; points: number };
    over: { score: number; record: boolean };
}

type Emitted<T extends MergeEmitted['type']> = Extract<MergeEmitted, { type: T }>;

const BEST_KEY = 'merge.best';
/** Views on the field that are not bodies of the world: the claw, the treasure in it, the next one. */
const CLAW_VIEW = 200000;
const HELD_VIEW = 200001;
const NEXT_VIEW = 200002;
const WALL_VIEW = 200010;
/** A treasure just dropped does not count for the overflow this long, s. */
const GRACE_S = 1.4;
/** Above the line this long ends the game, s. */
const OVERFLOW_S = 2;
/** Between two drops, s. */
const COOLDOWN_S = 0.45;
/** The claw's band at the top of the chest (down to the red line): a finger there moves the claw. */
const BAND_BOTTOM = JAR.dangerY;
/** A press below the band is a tap (drops) if the finger moved less than this, field px. */
const TAP_SLOP = 28;
/** The band's tint: idle and while the claw is held. */
const BAND_COLOR = 0xc9a24b;
const BAND_ALPHA = { idle: 0.12, held: 0.24 } as const;
/** The „‹ ›“ in the band: half-height and distance from the walls, px. */
const ARROW = { size: 7, inset: 10 } as const;

/** What the finger that is down does: moves the claw (band) or taps to drop (chest). */
type Grip = { kind: 'claw' } | { kind: 'tap'; x: number; y: number; moved: boolean } | null;

function loadBest(): number {
    try {
        return Number(globalThis.localStorage?.getItem(BEST_KEY)) || 0;
    } catch {
        return 0;
    }
}

function saveBest(best: number): void {
    try {
        globalThis.localStorage?.setItem(BEST_KEY, String(best));
    } catch {
        // no storage: the record lasts this visit
    }
}

/**
 * „Сливане“: drop treasures into a chest; two equal ones that touch merge into the next, larger one. The
 * falling, rolling and stacking is physics (`jar.ts` in a `World`); `MergeLogic` deals the treasures, counts
 * the points and ends the game when the chest overflows (a treasure resting above the red line for 2 s).
 */
export class MergeGame extends PhysicsGame<MergeConfig, MergeCommands, MergeOutput> {
    private readonly factory: MergeFactory;
    private logic!: MergeLogic;
    private aimX: number = JAR.width / 2;
    /** Seconds since each treasure was dropped (for the grace time). */
    private readonly age = new Map<Body, number>();
    private cooldown = 0;
    private above = 0;
    private grip: Grip = null;

    constructor(settings: Settings<MergeConfig> | undefined, host: GameHost) {
        super('Merge', DEFAULT_MERGE_CONFIG, settings, host);
        this.factory = new MergeFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): MergeComponents {
        return this.parts as MergeComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): MergeComponents {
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

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private get playing(): boolean {
        return this.logic.snapshot?.hasTag('playing') ?? false;
    }

    /** How a treasure of `level` looks. */
    private look(level: number): Omit<FieldBody, 'id' | 'shape' | 'x' | 'y'> {
        return { picture: this.factory.item(level), color: COLORS[level - 1], edge: 0x2a1a0c, layer: 2 };
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: 120, iterations: 10 });
        buildJar(this.world);
        // the walls reach far above the field in the world; on the field only their visible part
        const wood = { color: 0x6a4524, edge: 0xc9a24b, layer: 1 };
        const side = { type: 'box' as const, width: JAR.wall, height: JAR.floor };
        p.field.commands.emit('addBody', { id: WALL_VIEW, shape: side, x: JAR.wall / 2, y: JAR.floor / 2, ...wood });
        p.field.commands.emit('addBody', { id: WALL_VIEW + 1, shape: side, x: JAR.width - JAR.wall / 2, y: JAR.floor / 2, ...wood });
        p.field.commands.emit('addBody', { id: WALL_VIEW + 2, shape: { type: 'box', width: JAR.width, height: JAR.height - JAR.floor }, x: JAR.width / 2, y: (JAR.floor + JAR.height) / 2, ...wood });
        p.field.commands.emit('addBody', { id: CLAW_VIEW, shape: { type: 'box', width: 44, height: 16 }, x: this.aimX, y: 14, picture: this.factory.art('dropper'), pictureScale: 1.4, color: 0xc9a24b, edge: 0x6a4a18, layer: 3 });
        this.showBand(false);
        this.listen(p.field.output.on('press'), (pt) => this.press(pt.x, pt.y));
        this.listen(p.field.output.on('drag'), (pt) => this.drag(pt.x, pt.y));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt.x, pt.y));
        this.listen(p.field.output.on('cancel'), () => this.letGo());
        this.listen(p.tools.output.on('action'), () => this.newGame());

        const on = <T extends MergeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            this.letGo();
            for (const body of [...this.age.keys()]) this.forget(body);
            this.age.clear();
            this.above = 0;
            this.showHeld(e.current, e.next);
        });
        on('dropped', (e) => {
            const x = dropX(this.aimX, e.level);
            const body = addTreasure(this.world, e.level, x, JAR.dropY);
            this.show(body, this.look(e.level));
            this.age.set(body, 0);
            this.cooldown = COOLDOWN_S;
            this.showHeld(e.current, e.next);
            this.notify('dropped', { level: e.level });
        });
        on('merged', (e) => {
            if (e.record) p.best.commands.emit('setText', `${this.config.texts.best} ${e.score}`);
            this.notify('merged', { level: e.level, points: e.points });
        });
        on('over', (e) => {
            const t = this.config.texts;
            saveBest(e.best);
            this.showBanner({ title: e.record ? t.record.replace('{score}', String(e.score)) : t.over, subtitle: t.overDetails.replace('{score}', String(e.score)), tone: e.record ? 'success' : 'warning' });
            this.notify('over', { score: e.score, record: e.record });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** A finger in the band grabs the claw; below it, in the chest, it may become a tap. */
    private press(x: number, y: number): void {
        if (y < BAND_BOTTOM) {
            this.grip = { kind: 'claw' };
            this.showBand(true);
            this.aim(x);
        } else {
            this.grip = { kind: 'tap', x, y, moved: false };
        }
    }

    private drag(x: number, y: number): void {
        const grip = this.grip;
        if (grip?.kind === 'claw') this.aim(x);
        else if (grip?.kind === 'tap' && Math.hypot(x - grip.x, y - grip.y) > TAP_SLOP) grip.moved = true;
    }

    /** Letting the claw go only leaves it there; a tap in the chest drops the treasure under the claw. */
    private release(x: number, y: number): void {
        const grip = this.grip;
        this.letGo();
        if (grip?.kind === 'claw') this.aim(x);
        else if (grip?.kind === 'tap' && !grip.moved && Math.hypot(x - grip.x, y - grip.y) <= TAP_SLOP && this.playing && this.cooldown <= 0) this.logic.send({ type: 'DROP' });
    }

    private letGo(): void {
        if (this.grip?.kind === 'claw') this.showBand(false);
        this.grip = null;
    }

    /** The claw's band at the top of the chest, brighter while the claw is held. */
    private showBand(held: boolean): void {
        const right = JAR.width - JAR.wall;
        this.field.commands.emit('setAreas', [{
            points: [{ x: JAR.wall, y: 0 }, { x: right, y: 0 }, { x: right, y: BAND_BOTTOM }, { x: JAR.wall, y: BAND_BOTTOM }],
            color: BAND_COLOR,
            alpha: held ? BAND_ALPHA.held : BAND_ALPHA.idle,
        }]);
    }

    private aim(x: number): void {
        this.aimX = x;
        const level = this.logic.snapshot?.context.current ?? 1;
        const at = dropX(x, level);
        this.field.commands.emit('moveBodies', [
            { id: CLAW_VIEW, x: at, y: 14 },
            { id: HELD_VIEW, x: at, y: JAR.dropY },
        ]);
        this.showGuides();
    }

    /** The treasure in the claw and the next one (top right). */
    private showHeld(current: number, next: number): void {
        const at = dropX(this.aimX, current);
        this.field.commands.emit('addBody', { id: HELD_VIEW, shape: { type: 'circle', radius: radiusOf(current) }, x: at, y: JAR.dropY, ...this.look(current), layer: 3 });
        this.field.commands.emit('moveBodies', [{ id: CLAW_VIEW, x: at, y: 14 }]);
        const r = Math.min(16, radiusOf(next));
        this.field.commands.emit('addBody', { id: NEXT_VIEW, shape: { type: 'circle', radius: r }, x: JAR.width - JAR.wall - r - 6, y: 22, ...this.look(next), layer: 3, alpha: 0.9 });
        this.showGuides();
    }

    /** The red line (brighter while something is above it) and the drop line under the claw. */
    private showGuides(): void {
        const level = this.logic.snapshot?.context.current ?? 1;
        const x = dropX(this.aimX, level);
        const danger = this.above > 0.2;
        this.field.commands.emit('setGuides', [
            ...this.bandArrows(),
            { points: [{ x: JAR.wall, y: JAR.dangerY }, { x: JAR.width - JAR.wall, y: JAR.dangerY }], color: 0xd2453a, width: danger ? 3 : 2, alpha: danger ? 0.95 : 0.45, dashed: true },
            { points: [{ x, y: JAR.dropY + radiusOf(level) + 4 }, { x, y: JAR.floor }], color: 0xfff4d6, width: 1.5, alpha: this.playing ? 0.22 : 0, dashed: true },
        ]);
    }

    /** „‹ ›“ at both ends of the claw's band: it is dragged sideways. */
    private bandArrows(): FieldGuide[] {
        const y = BAND_BOTTOM - ARROW.size - 6;
        const left = JAR.wall + ARROW.inset;
        const right = JAR.width - JAR.wall - ARROW.inset;
        const s = ARROW.size;
        const look = { color: BAND_COLOR, width: 2.5, alpha: this.playing ? 0.75 : 0 };
        return [
            { points: [{ x: left + s, y: y - s }, { x: left, y }, { x: left + s, y: y + s }], ...look },
            { points: [{ x: right - s, y: y - s }, { x: right, y }, { x: right - s, y: y + s }], ...look },
        ];
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: MergePhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        this.p.score.commands.emit('setText', `${t.score} ${s.context.score}`);
        this.p.best.commands.emit('setText', `${t.best} ${s.context.best}`);
        this.p.field.commands.emit('setInteractive', phase === 'playing');
        this.showGuides();
    }

    protected afterStep(_events: unknown, dt: number): void {
        this.cooldown -= dt;
        for (const [body, age] of this.age) this.age.set(body, age + dt);
        for (const pair of findMerges(this.world)) {
            const made = merge(this.world, pair);
            this.forget(pair.a);
            this.forget(pair.b);
            this.age.delete(pair.a);
            this.age.delete(pair.b);
            const x = (pair.a.x + pair.b.x) / 2;
            const y = (pair.a.y + pair.b.y) / 2;
            if (made) {
                this.show(made, this.look(levelOf(made)));
                this.age.set(made, GRACE_S);
                this.field.commands.emit('pulse', made.id);
            }
            this.field.commands.emit('burst', { x, y, color: COLORS[Math.min(COLORS.length - 1, pair.level)], count: 8 + pair.level * 2, size: 2.5 + pair.level * 0.3 });
            if (this.playing) this.logic.send({ type: 'MERGED', level: pair.level });
        }
        if (!this.playing) return;
        // the overflow: a settled treasure with its top above the red line
        const over = [...this.age].some(([body, age]) => age > GRACE_S && body.y - radiusOf(levelOf(body)) < JAR.dangerY && body.speed < 60);
        const was = this.above > 0.2;
        this.above = over ? this.above + dt : 0;
        if (was !== this.above > 0.2) this.showGuides();
        if (this.above > OVERFLOW_S) this.logic.send({ type: 'OVERFLOW' });
    }
}
