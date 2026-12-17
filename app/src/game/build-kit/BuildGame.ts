import { animationFrames, type Subscription } from 'rxjs';
import type { FieldArea, FieldBody, FieldDecor, FieldGuide, FieldPoint, FieldTrim, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import type { Vec } from '../physics/vec';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { Truss, type TrussLink, type TrussOptions } from '../truss';
import { GRID, addBeam, beamAt, beamEnd, costOf, emptyBlueprint, jointAt, jointById, removeBeam, restoreBlueprint, type Beam, type BeamEnd, type Blueprint, type Joint } from './blueprint';
import { BUILD_FIELD, type BuildComponents, type BuildConfig, type BuildFactory } from './BuildFactory';
import type { BuildLogic } from './BuildLogic';
import { BUILD_BLEED, brinks, reach, scatter, topEdges, type FloorBounds } from './dressing';
import { MATERIALS, type MaterialId } from './materials';
import type { BuildEmitted, BuildPhase } from './moves';
import { addStructure, breakOverloaded, type Structure, type StructureOptions } from './structure';

/** What every building level has. */
export interface BuildLevel {
    name: string;
    budget: number;
    /** Joints fixed in the rock, on the grid. */
    anchors: Vec[];
    /** Rock: polygons nothing may be built in; their edges are the ground. */
    rock: Vec[][];
    /** The water's surface (below it things are lost), or null. */
    water: number | null;
}

/** How a test ends: passed, failed with a reason (shown to the player), or still running (null). */
export type Outcome = { passed: true } | { passed: false; reason: string } | null;

export interface BuildCommands {
    restart: void;
}

export interface BuildOutput {
    phase: BuildPhase;
    placed: void;
    removed: void;
    test: void;
    crack: void;
    won: void;
    failed: void;
}

type Emitted<T extends BuildEmitted['type']> = Extract<BuildEmitted, { type: T }>;

/** Field ids of the design's views. */
const BEAM_VIEW = 10000;
const JOINT_VIEW = 20000;
/** A frame longer than this counts as this long, s. */
const MAX_FRAME = 0.05;
/** A press that moves less than this is a tap (it removes the beam under it), px. */
const TAP = 8;
/** The rock's trims: a grassy lip on top, a ragged face on the cliffs, px. */
const LIP = { height: 22, sink: 8 };
const FACE = { height: 20, sink: 8 };
/** Nothing of the dressing stands this close (x) to an anchor: its bolt stays clear to see and tap, px. */
const ANCHOR_CLEAR = 14;
const STRESS_LOW = 0x9adf6a;
const STRESS_MID = 0xffd040;
const STRESS_HIGH = 0xff3020;

/** Colour between `a` and `b` (0…1). */
function mix(a: number, b: number, t: number): number {
    const ch = (c: number, s: number) => (c >> s) & 0xff;
    const one = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
    return one(16) | one(8) | one(0);
}

/** The tint of a beam carrying `stress` of what it can (white when calm). */
export function stressTint(stress: number): number {
    if (stress < 0.3) return 0xffffff;
    if (stress < 0.6) return mix(0xffffff, STRESS_LOW, (stress - 0.3) / 0.3);
    if (stress < 0.85) return mix(STRESS_LOW, STRESS_MID, (stress - 0.6) / 0.25);
    return mix(STRESS_MID, STRESS_HIGH, Math.min(1, (stress - 0.85) / 0.15));
}

/** Whether `p` lies inside the polygon (even–odd). */
export function inside(poly: readonly Vec[], p: Vec): boolean {
    let yes = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) yes = !yes;
    }
    return yes;
}

/** Distance from `p` to the segment a–b. */
function toSegment(p: Vec, a: Vec, b: Vec): number {
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey || 1)));
    return Math.hypot(a.x + ex * t - p.x, a.y + ey * t - p.y);
}

/**
 * What the building games share (Мостостроител, Земетресение, Рампа): the puzzle screen with a field where
 * the player draws beams between joints on a grid (drag from a joint; tap a beam to take it away; undo,
 * clear), the cost against the level's budget, and the test – the design becomes a structure (`truss`),
 * the game adds what loads it (a truck, a quake, a car), and every frame the structure is solved, beams
 * redden with their load and break when overloaded, until the game says passed or failed.
 *
 * A game gives its levels, what its test adds (`setupTest`), how it ends (`testFrame`) and how its
 * actors are shown (`showActors`, `moveActors`). `BuildLogic` holds the budget, stars and phases.
 */
export abstract class BuildGame<C extends BuildConfig, L extends BuildLevel> extends PuzzleGame<C, BuildCommands, BuildOutput> {
    protected abstract readonly levels: readonly L[];
    /** localStorage prefix (the game's id). */
    protected abstract readonly storeKey: string;
    protected abstract readonly factory: BuildFactory<C>;
    /** Mist over the bottom of the field (a chasm's depth); false on flat ground. */
    protected readonly misty: boolean = true;
    /**
     * The rock's edges as far as they reach (out of the field: on under the bleed). A game whose rock goes down
     * past the field with broken walls (`cliffs.ts`) puts `bottom` at its rock's bottom: only that is pushed on.
     */
    protected readonly rockBounds: FloorBounds = { left: 0, right: BUILD_FIELD.width, bottom: BUILD_FIELD.height };
    protected logic!: BuildLogic;
    protected truss: Truss | null = null;
    protected structure: Structure | null = null;
    protected design: Blueprint = emptyBlueprint([]);
    /** Seconds since the test began. */
    protected time = 0;
    private history: Blueprint[] = [];
    private material: MaterialId = 'road';
    private from: Joint | null = null;
    private end: BeamEnd | null = null;
    private pressAt: Vec | null = null;
    private loop: Subscription | null = null;
    private shownBeams = new Set<number>();
    private shownJoints = new Set<number>();
    private actorIds = new Set<number>();
    private gridGuides: FieldGuide[] = [];
    private refusalTimer: ReturnType<typeof setTimeout> | null = null;
    private outcome: Outcome = null;

    protected constructor(kind: string, defaults: C, settings: Settings<C> | undefined, host: GameHost) {
        super(kind, defaults, settings, host);
    }

    /** Adds what loads the structure (a truck, the quake) to the truss built from the design. */
    protected abstract setupTest(truss: Truss, level: L): void;
    /** After every frame of a test: passed, failed or running. */
    protected abstract testFrame(dt: number, level: L): Outcome;
    /** Shows the test's actors on the field (use `showActor`). */
    protected abstract showActors(level: L): void;
    /** Moves them every frame. */
    protected abstract moveActors(): void;
    /** The level's own things on the field (a flag, a line), shown while building and testing. */
    protected drawExtras(level: L): void {
        void level;
    }
    /** Lines of the level over the field (a height mark), shown while building and testing. */
    protected levelGuides(level: L): FieldGuide[] {
        void level;
        return [];
    }
    /** Why this design may not be tested (null = it may): a tower too low. */
    protected notReady(level: L): string | null {
        void level;
        return null;
    }
    protected structureOptions(level: L): StructureOptions {
        void level;
        return {};
    }
    protected trussOptions(level: L): TrussOptions {
        void level;
        return {};
    }

    protected get p(): BuildComponents {
        return this.parts as BuildComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    protected get levelSpec(): L {
        return this.levels[this.logic.snapshot?.context.level ?? 0];
    }

    protected screen(): BuildComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ budgets: this.levels.map((l) => l.budget), level: Number(level) || 0, opened: this.loadNumber('opened', 1), stars: this.loadJson<number[]>('stars') ?? [] });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', level: Number(level) || 0 });
    }

    protected stopLogic(): void {
        this.stopTest();
        if (this.refusalTimer) clearTimeout(this.refusalTimer);
        this.logic?.destroy();
    }

    protected get phase(): BuildPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('building') ? 'building' : s?.hasTag('testing') ? 'testing' : s?.hasTag('won') ? 'won' : 'failed';
    }

    // ---------------------------------------------------------------- wiring

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.material = this.factory.materialIds[0];
        this.listen(p.field.output.on('press'), (pt) => this.press(pt));
        this.listen(p.field.output.on('drag'), (pt) => this.drag(pt));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt));
        this.listen(p.field.output.on('cancel'), () => this.cancel());
        this.listen(p.materials.output.on('action'), (id) => {
            this.material = id.replace('*', '') as MaterialId;
            this.showMaterials();
        });
        this.listen(p.tools.output.on('action'), (id) => this.tool(id));
        const on = <T extends BuildEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('level', (e) => this.openLevel(e.level));
        on('testing', () => this.startTest());
        on('refused', (e) => this.refuse(e.why === 'budget' ? this.config.texts.overBudget : this.config.texts.empty));
        on('won', (e) => {
            const t = this.config.texts;
            const ctx = this.logic.snapshot?.context;
            if (ctx) {
                this.save('stars', JSON.stringify(ctx.stars));
                this.save('opened', String(ctx.opened));
            }
            const stars = '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars);
            this.showBanner({ title: e.last ? t.allDone : t.won, subtitle: t.wonDetails.replace('{stars}', stars).replace('{cost}', String(e.cost)).replace('{budget}', String(e.budget)), tone: 'success' });
            this.notify('won');
        });
        on('failed', (e) => {
            this.showBanner({ title: this.config.texts.failed, subtitle: e.reason || this.config.texts.failedDetails, tone: 'warning' });
            this.notify('failed');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private tool(id: string): void {
        if (id === 'TEST') {
            const why = this.notReady(this.levelSpec);
            if (why) return this.refuse(why);
            this.logic.send({ type: 'TEST' });
            return;
        }
        if (id === 'STOP' || id === 'EDIT') return this.logic.send({ type: 'EDIT' });
        if (id === 'NEXT') return this.logic.send({ type: 'NEXT' });
        if (this.phase !== 'building') return;
        if (id === 'UNDO') {
            const before = this.history.pop();
            if (before) this.setDesign(before, false);
        }
        if (id === 'CLEAR' && this.design.beams.length) this.setDesign(emptyBlueprint(this.levelSpec.anchors));
    }

    private refuse(text: string): void {
        this.showBanner({ title: text, tone: 'warning' });
        if (this.refusalTimer) clearTimeout(this.refusalTimer);
        this.refusalTimer = setTimeout(() => {
            this.refusalTimer = null;
            if (this.phase === 'building') this.hideBanner();
        }, 1800);
    }

    // ---------------------------------------------------------------- the level and the design

    private openLevel(index: number): void {
        this.level = String(index);
        this.stopTest();
        this.hideBanner();
        const level = this.levels[index];
        this.history = [];
        this.design = restoreBlueprint(this.loadJson(`design.${index}`), level.anchors);
        const f = this.field.commands;
        f.emit('setView', { x: 0, y: 0, scale: 1 });
        f.emit('setBodies', []);
        this.shownBeams.clear();
        this.shownJoints.clear();
        this.actorIds.clear();
        f.emit('setAreas', this.areas(level));
        f.emit('setDecor', this.dressing(level, index));
        this.drawExtras(level);
        this.gridGuides = this.grid(level);
        this.drawDesign();
        this.logic.send({ type: 'COST', cost: costOf(this.design) });
    }

    /**
     * The rock as floor areas. The water is not drawn: the field is clear over the game's landscape, whose river
     * shows in the gap (a band of water would be a patch on it); `level.water` still decides where a load is lost.
     */
    private areas(level: L): FieldArea[] {
        const rock = this.factory.dress('rock');
        const trims: FieldTrim[] = [
            { picture: this.factory.dress('rockSide'), faces: 'side', ...FACE },
            { picture: this.factory.dress('rockTop'), faces: 'up', ...LIP },
        ];
        return level.rock.map((points) => ({ points: reach(points, this.rockBounds), picture: rock, color: 0x7a6248, tile: 96, edge: rock ? undefined : 0x4a3a28, trims }));
    }

    /** Mist at the bottom, bushes on the brinks, stones and tufts along the rock's top, none at the anchors (the same every time for a level). */
    private dressing(level: L, index: number): FieldDecor[] {
        const d = (key: Parameters<BuildFactory<C>['dress']>[0]) => this.factory.dress(key);
        const edges = level.rock.flatMap((points) => topEdges(reach(points, this.rockBounds)));
        const keepOut = level.anchors.map((a): [number, number] => [a.x - ANCHOR_CLEAR, a.x + ANCHOR_CLEAR]);
        const span = { from: -BUILD_BLEED.x, to: BUILD_FIELD.width + BUILD_BLEED.x };
        // the bushes stand a little in from the brink (where an anchor often is); the scattered things keep off the anchors
        const clear = { ...span, keepOut };
        const seed = 1 + index * 7919;
        const width = BUILD_FIELD.width + 2 * BUILD_BLEED.x;
        // behind the rock: it lies in the chasm only, not across the cliffs
        const mist: FieldDecor[] = this.misty ? [{ picture: d('mist'), x: BUILD_FIELD.width / 2, y: BUILD_FIELD.height + 40, width, alpha: 0.9, depth: 'under' }] : [];
        return [
            ...mist,
            ...brinks(edges, { pictures: [d('bush1'), d('bush2')], width: [30, 40], sink: 4 }, seed, span),
            ...scatter(edges, { pictures: [d('stone1'), d('stone2')], width: [18, 26], every: 150, sink: 3 }, seed + 1, clear),
            ...scatter(edges, { pictures: [d('tuft1'), d('tuft2')], width: [14, 22], every: 46, sink: 3 }, seed + 2, clear),
        ];
    }

    /** Whether a new joint may stand at `q`: inside the field, not in the rock or right on its edge. */
    protected free(q: Vec): boolean {
        const level = this.levelSpec;
        if (q.x < 4 || q.x > BUILD_FIELD.width - 4 || q.y < 24 || q.y > BUILD_FIELD.height - 8) return false;
        for (const poly of level.rock) {
            if (inside(poly, q)) return false;
            for (let i = 0; i < poly.length; i++) if (toSegment(q, poly[i], poly[(i + 1) % poly.length]) < 4) return false;
        }
        return true;
    }

    /** Faint dots on the free grid points. */
    private grid(level: L): FieldGuide[] {
        void level;
        const dots: FieldGuide[] = [];
        for (let x = GRID; x < BUILD_FIELD.width; x += GRID)
            for (let y = GRID * 2; y < BUILD_FIELD.height; y += GRID) if (this.free({ x, y })) dots.push({ circle: { x, y, radius: 1.2 }, color: 0xffffff, width: 1.6, alpha: 0.35 });
        return dots;
    }

    private setDesign(bp: Blueprint, remember = true): void {
        if (remember) {
            this.history.push(this.design);
            if (this.history.length > 60) this.history.shift();
        }
        this.design = bp;
        this.save(`design.${this.logic.snapshot?.context.level ?? 0}`, JSON.stringify(bp));
        this.drawDesign();
        this.logic.send({ type: 'COST', cost: costOf(bp) });
    }

    private beamLook(beam: Beam, length: number): FieldBody {
        const m = MATERIALS[beam.material];
        const a = jointById(this.design, beam.a);
        const b = jointById(this.design, beam.b);
        return {
            id: BEAM_VIEW + beam.id,
            shape: { type: 'box', width: length + (m.cable ? 0 : m.thickness * 0.6), height: m.thickness },
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            angle: Math.atan2(b.y - a.y, b.x - a.x),
            picture: this.factory.art(beam.material),
            color: m.color,
            edge: m.edge,
            layer: m.solid ? 2 : 1,
        };
    }

    private jointLook(joint: Joint): FieldBody {
        const r = joint.anchor ? 7 : 4.5;
        return { id: JOINT_VIEW + joint.id, shape: { type: 'circle', radius: r }, x: joint.x, y: joint.y, picture: this.factory.art(joint.anchor ? 'anchor' : 'joint'), pictureScale: 1.15, color: joint.anchor ? 0x3a3a40 : 0xd8c8a0, edge: joint.anchor ? 0xc9a24b : 0x4a3a20, layer: 3 };
    }

    /** The design as it is drawn: every beam and joint where the blueprint has them. */
    protected drawDesign(): void {
        const f = this.field.commands;
        for (const id of this.shownBeams) f.emit('removeBody', id);
        for (const id of this.shownJoints) f.emit('removeBody', id);
        this.shownBeams.clear();
        this.shownJoints.clear();
        for (const beam of this.design.beams) {
            const a = jointById(this.design, beam.a);
            const b = jointById(this.design, beam.b);
            const look = this.beamLook(beam, Math.hypot(b.x - a.x, b.y - a.y));
            f.emit('addBody', look);
            this.shownBeams.add(look.id);
        }
        for (const joint of this.design.joints) {
            const look = this.jointLook(joint);
            f.emit('addBody', look);
            this.shownJoints.add(look.id);
        }
        this.showGuides();
    }

    private showGuides(): void {
        const guides = this.phase === 'building' ? [...this.gridGuides] : [];
        guides.push(...this.levelGuides(this.levelSpec));
        if (this.from && this.end && this.phase === 'building') {
            const m = MATERIALS[this.material];
            guides.push({ points: [this.from, this.end], color: this.end.ok ? m.color : 0xe03020, width: m.thickness, alpha: 0.75 });
            guides.push({ circle: { x: this.end.x, y: this.end.y, radius: 6 }, color: this.end.ok ? 0xfff4d6 : 0xe03020, width: 2, alpha: 0.9 });
            guides.push({ circle: { x: this.from.x, y: this.from.y, radius: m.maxLength }, color: 0xfff4d6, width: 1, alpha: 0.25, dashed: true } as FieldGuide);
        }
        this.field.commands.emit('setGuides', guides);
    }

    // ---------------------------------------------------------------- drawing beams with the finger

    private press(pt: FieldPoint): void {
        if (this.phase !== 'building') return;
        this.hideBanner();
        this.pressAt = pt;
        this.from = jointAt(this.design, pt);
        this.end = null;
    }

    private drag(pt: FieldPoint): void {
        if (!this.from || this.phase !== 'building') return;
        this.end = beamEnd(this.design, this.from, pt, this.material, (q) => this.free(q));
        this.showGuides();
    }

    private release(pt: FieldPoint): void {
        const from = this.from;
        const end = this.end;
        const at = this.pressAt;
        this.from = null;
        this.end = null;
        this.pressAt = null;
        if (this.phase !== 'building') return;
        if (from && end?.ok) {
            this.setDesign(addBeam(this.design, from, end, this.material));
            this.notify('placed');
            return;
        }
        this.showGuides();
        // a tap away from the joints takes the beam under it away
        if (!from && at && Math.hypot(pt.x - at.x, pt.y - at.y) < TAP) {
            const beam = beamAt(this.design, pt);
            if (beam) {
                this.setDesign(removeBeam(this.design, beam));
                this.notify('removed');
            }
        }
    }

    /** A second finger came down (a pinch to zoom): the beam being drawn is dropped. */
    private cancel(): void {
        this.from = null;
        this.end = null;
        this.pressAt = null;
        if (this.phase === 'building') this.showGuides();
    }

    // ---------------------------------------------------------------- the test

    private startTest(): void {
        const level = this.levelSpec;
        this.stopTest();
        this.hideBanner();
        const truss = new Truss(this.trussOptions(level));
        truss.ground = level.rock.flatMap((poly) => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] })));
        this.truss = truss;
        this.structure = addStructure(truss, this.design, this.structureOptions(level));
        this.setupTest(truss, level);
        this.time = 0;
        this.outcome = null;
        this.showActors(level);
        this.showGuides();
        this.notify('test');
        let last: number | null = null;
        this.loop = animationFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    private stopTest(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        if (!this.truss) return;
        this.truss = null;
        this.structure = null;
        const f = this.field.commands;
        for (const id of this.actorIds) f.emit('removeBody', id);
        this.actorIds.clear();
        this.drawDesign();
        // the level's things back where they start (a truck parked at the start)
        this.drawExtras(this.levelSpec);
    }

    private frame(dt: number): void {
        const truss = this.truss;
        if (!truss || !this.structure) return;
        const events = truss.step(dt);
        this.time += dt;
        const broken = breakOverloaded(truss, events.overloaded);
        const f = this.field.commands;
        for (const link of broken) {
            const at = link.pose;
            f.emit('burst', { x: at.x, y: at.y, color: MATERIALS[(link.tag as MaterialId) ?? 'wood']?.color ?? 0xffffff, count: 10, size: 2.5 });
        }
        if (broken.length) this.notify('crack');
        if (!this.outcome) {
            this.outcome = this.testFrame(dt, this.levelSpec);
            if (this.outcome) this.logic.send(this.outcome.passed ? { type: 'PASSED' } : { type: 'FAILED', reason: this.outcome.reason });
        }
        this.syncStructure();
        this.moveActors();
    }

    /** Beams and joints where the structure has them now, tinted by their load. */
    private syncStructure(): void {
        const s = this.structure;
        if (!s) return;
        const poses = [];
        const tints = [];
        for (const [id, link] of s.links) {
            poses.push({ id: BEAM_VIEW + id, ...link.pose });
            tints.push({ id: BEAM_VIEW + id, tint: link.broken ? 0x8a8a8a : stressTint(link.stress) });
        }
        for (const [id, node] of s.nodes) poses.push({ id: JOINT_VIEW + id, x: node.x, y: node.y });
        const f = this.field.commands;
        f.emit('moveBodies', poses);
        f.emit('tintBodies', tints);
    }

    /** Shows an actor of the test (removed when the test stops). */
    protected showActor(body: FieldBody): void {
        this.actorIds.add(body.id);
        this.field.commands.emit('addBody', body);
    }

    /** The link of a beam during a test. */
    protected linkOf(beamId: number): TrussLink | null {
        return this.structure?.links.get(beamId) ?? null;
    }

    // ---------------------------------------------------------------- state on screen

    /** The line under the field: the hint while building, `text` while testing (null = the hint). */
    protected setHint(text: string | null): void {
        this.p.hint.commands.emit('setText', text ?? this.config.texts.hint);
    }

    private showMaterials(): void {
        const ids = this.factory.materialIds.map((m) => (m === this.material ? `${m}*` : m));
        this.p.materials.commands.emit('showOnly', ids);
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        this.showReplay(phase === 'won' || phase === 'failed');
        const ctx = s.context;
        const level = this.levels[ctx.level];
        const stars = ctx.stars[ctx.level] ? ' ' + '★'.repeat(ctx.stars[ctx.level]) : '';
        this.p.level.commands.emit('setText', `${t.level} ${ctx.level + 1} · ${level.name}${stars}`);
        this.p.budget.commands.emit('setText', t.budget.replace('{cost}', String(ctx.cost)).replace('{budget}', String(level.budget)));
        const last = ctx.level + 1 >= this.levels.length;
        const tools = phase === 'building' ? ['UNDO', 'CLEAR', 'TEST'] : phase === 'testing' ? ['STOP'] : phase === 'won' && !last ? ['EDIT', 'NEXT'] : ['EDIT'];
        this.p.tools.commands.emit('showOnly', tools);
        this.showMaterials();
        if (phase === 'building') this.setHint(null);
        if (phase === 'building' && this.truss) this.stopTest();
        if (phase === 'building') this.hideBannerUnlessRefusal();
        this.showGuides();
    }

    private hideBannerUnlessRefusal(): void {
        if (!this.refusalTimer) this.hideBanner();
    }

    // ---------------------------------------------------------------- storage

    private save(key: string, value: string): void {
        try {
            globalThis.localStorage?.setItem(`${this.storeKey}.${key}`, value);
        } catch {
            // no storage: kept for this visit only
        }
    }

    private loadNumber(key: string, fallback: number): number {
        try {
            return Number(globalThis.localStorage?.getItem(`${this.storeKey}.${key}`)) || fallback;
        } catch {
            return fallback;
        }
    }

    private loadJson<T>(key: string): T | null {
        try {
            const raw = globalThis.localStorage?.getItem(`${this.storeKey}.${key}`);
            return raw ? (JSON.parse(raw) as T) : null;
        } catch {
            return null;
        }
    }

    protected override teardown(): void {
        this.stopTest();
        super.teardown();
    }
}
