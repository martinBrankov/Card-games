import { readNumber } from '../base/GameStorage';
import { animationFrames, type Subscription } from 'rxjs';
import type { FieldArea, FieldGuide, FieldPoint, FieldPose, Modal, PhysicsField, Settings, TextPlate } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_PEARL_SNAKE_CONFIG, type PearlSnakeConfig } from './config';
import { PEARL_COLOURS, PearlSnakeFactory, type PearlSnakeComponents } from './PearlSnakeFactory';
import type { PearlSnakeLogic } from './PearlSnakeLogic';
import { MUZZLE, SLOW, aimHit, headProgress, type PoppedPearl, type Run, type SnakeMode } from './snake';
import { BALL_R, FIELD, GROOVE, TRACKS, pointAt, type Pt, type Track } from './track';
import type { PearlSnakeContext, PearlSnakeEmitted, PearlSnakePhase } from './types';

export interface PearlSnakeCommands {
    restart: void;
}

export interface PearlSnakeOutput {
    phase: PearlSnakePhase;
    shot: void;
    pop: void;
    /** A chain of pops (2, 3 …). */
    chain: number;
    won: void;
    lost: void;
}

type Emitted<T extends PearlSnakeEmitted['type']> = Extract<PearlSnakeEmitted, { type: T }>;

/** A frame longer than this counts as this long (a hidden tab, a slow phone), s. */
const MAX_FRAME = 0.05;
/** Field ids: the fixed things, and the pearls / shots (this + their id). */
const VIEW = { treasure: 1, burrow: 2, tail: 3, head: 4, shooter: 5, load: 6, next: 7, pearl: 1000 };
/**
 * The shooter (a circle this big; its picture bigger: the disc is 75 % of it, the spout above), its pearl this far out
 * along the aim (in the disc's hole), the next pearl behind, px.
 */
const SHOOTER = { radius: 23, picture: 1.4, load: 2, next: { back: 15, radius: 6 } };
/** A press this close to the shooter's middle is a tap on it (swap), px. */
const SHOOTER_TAP = 30;
/** Sample the ends in the same direction as the scales. Their broad bases overlap
 * the first and last scales, hiding the square ends even on tight bends. */
function endStrip(width: number, height: number, start: number) {
    const spine = Array.from({ length: 13 }, (_, i) => ({ x: start + width * i / 12, y: 0 }));
    return { width, height, spine };
}
const HEAD = endStrip(42, 28, BALL_R - 8);
const TAIL = endStrip(48, 25, -BALL_R + 7 - 48);
/** The burrow and the treasure, px. */
const BURROW = 46;
const TREASURE = 48;
/** The groove's polygon: a point every this many px along the track; shared by all the relief layers. */
const GROOVE_STEP = 4;
/** The stretch before the treasure (where the snake slows down) is tinted. */
const DANGER = { color: 0xb02a20, alpha: 0.14 };
/** The aiming line: dots this far apart, this far at most, px. */
const AIM = { color: 0xfff4d6, reach: 560 };
/** Sample slightly beyond each seam so adjacent strips meet around tight bends. */
const OFFSETS = [-1, -0.5, 0, 0.5, 1].map(k => k * (BALL_R + 0.85));

/** The best score of a level on this device. */
const bestKey = (mode: string) => `pearl-snake.best.${mode}`;

/**
 * „Бисерна змия“: a snake of coloured pearls crawls along a groove towards the treasure; the shooter in the
 * middle fires pearls into it. Three or more of a colour that touch pop and the snake gets shorter; the front slides back
 * on every pop, potentially triggering a chain. Four tracks, then again faster; the head at the
 * treasure loses the track. Aim by dragging, shoot by letting go; a tap on the shooter swaps its two pearls.
 * The game sends TICK every frame; the snake is `snake.ts`, the tracks `track.ts`, the machine `PearlSnakeLogic`.
 */
export class PearlSnakeGame extends PuzzleGame<PearlSnakeConfig, PearlSnakeCommands, PearlSnakeOutput> {
    private readonly factory: PearlSnakeFactory;
    private logic!: PearlSnakeLogic;
    private loop: Subscription | null = null;
    /** The track drawn now (its groove, burrow and treasure). */
    private drawnTrack = -1;
    /** Body id → texture index, offset by the palette size for flying shots. */
    private readonly shown = new Map<number, number>();
    /** Where the shooter points (radians, screen: 0 = right, π/2 = down). */
    private aim = -Math.PI / 2;
    private aiming = false;
    /** The press began on the shooter: a tap there swaps. */
    private onShooter = false;
    /** The load shown (its colours), to redraw only on a change. */
    private shownLoad = '';
    /** The texts on the plates and the hint, to set them only on a change; the phase and the aiming line likewise. */
    private readonly texts = new Map<string, string>();
    private shownPhase: PearlSnakePhase | null = null;
    private guidesShown = false;
    /** A chain's text stays until then (ms of the game's clock). */
    private chainUntil = 0;
    private chainText = '';
    private clock = 0;

    constructor(settings: Settings<PearlSnakeConfig> | undefined, host: GameHost) {
        super('PearlSnake', DEFAULT_PEARL_SNAKE_CONFIG, settings, host);
        this.factory = new PearlSnakeFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): PearlSnakeComponents {
        return this.parts as PearlSnakeComponents;
    }

    private get field(): PhysicsField {
        return this.p.field;
    }

    private get ctx(): PearlSnakeContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    private get phase(): PearlSnakePhase {
        const s = this.logic.snapshot;
        return s?.hasTag('playing') ? 'playing' : s?.hasTag('losing') ? 'losing' : s?.hasTag('won') ? 'won' : 'lost';
    }

    protected screen(): PearlSnakeComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ mode: modeOf(level), seed: newSeed() });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', mode: modeOf(level), seed: newSeed() });
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), (pt) => this.press(pt));
        this.listen(p.field.output.on('drag'), (pt) => this.drag(pt));
        this.listen(p.field.output.on('release'), (pt) => this.release(pt));
        this.listen(p.field.output.on('cancel'), () => (this.aiming = this.onShooter = false));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'SWAP') this.logic.send({ type: 'SWAP' });
            if (id === 'NEXT') this.logic.send({ type: 'NEXT' });
            if (id === 'RETRY') this.logic.send({ type: 'RETRY' });
        });

        const on = <T extends PearlSnakeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('stage', () => this.newStage());
        on('shot', () => this.notify('shot'));
        on('impact', ({ x, y }) => this.field.commands.emit('burst', { x, y, color: 0xffdb82, count: 6, size: 2 }));
        on('popped', (e) => this.popped(e.pearls, e.chain));
        on('cleared', (e) => this.cleared(e.score));
        on('lost', (e) => this.lost(e.score));
        this.listen(this.logic.state$, () => this.showPhase());
    }

    // ---------------------------------------------------------------- the loop

    private startLoop(): void {
        this.loop?.unsubscribe();
        let last: number | null = null;
        this.loop = animationFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    /** One frame: the snake moves on (not while the menu is open), then everything is drawn where it is. */
    private frame(dt: number): void {
        if (!this.ctx) return;
        const phase = this.phase;
        if ((phase === 'playing' || phase === 'losing') && !this.dialogOpen && dt > 0) {
            this.clock += dt * 1000;
            this.logic.send({ type: 'TICK', dt });
        }
        this.draw();
    }

    // ---------------------------------------------------------------- the player

    private press(pt: FieldPoint): void {
        if (this.phase !== 'playing') return;
        const o = this.shooter();
        this.onShooter = Math.hypot(pt.x - o.x, pt.y - o.y) < SHOOTER_TAP;
        this.aiming = !this.onShooter;
        if (this.aiming) this.aimAt(pt);
    }

    private drag(pt: FieldPoint): void {
        if (this.phase !== 'playing') return;
        const o = this.shooter();
        if (this.onShooter && Math.hypot(pt.x - o.x, pt.y - o.y) > SHOOTER_TAP) {
            // dragged off the shooter: it was aiming after all
            this.onShooter = false;
            this.aiming = true;
        }
        if (this.aiming) this.aimAt(pt);
    }

    private release(pt: FieldPoint): void {
        const [aiming, swap] = [this.aiming, this.onShooter];
        this.aiming = this.onShooter = false;
        if (this.phase !== 'playing') return;
        if (swap) this.logic.send({ type: 'SWAP' });
        if (!aiming) return;
        this.aimAt(pt);
        this.logic.send({ type: 'SHOOT', angle: this.aim });
    }

    private aimAt(pt: FieldPoint): void {
        const o = this.shooter();
        if (Math.hypot(pt.x - o.x, pt.y - o.y) > 4) this.aim = Math.atan2(pt.y - o.y, pt.x - o.x);
    }

    private shooter(): Pt {
        return this.track().shooter;
    }

    private track(): Track {
        return TRACKS[this.ctx?.run.track ?? 0];
    }

    // ---------------------------------------------------------------- events

    /** A new track: the field cleared, its groove, burrow and treasure drawn, the banner away. */
    private newStage(): void {
        this.hideBanner();
        this.shown.clear();
        this.shownLoad = '';
        this.drawnTrack = -1;
        this.chainUntil = 0;
        this.aiming = this.onShooter = false;
        this.aim = -Math.PI / 2;
        this.field.commands.emit('setBodies', []);
        this.field.commands.emit('setGuides', []);
    }

    private popped(pearls: PoppedPearl[], chain: number): void {
        for (const p of pearls) {
            this.field.commands.emit('burst', { x: p.x, y: p.y, color: PEARL_COLOURS[p.colour], count: 9, size: 3 });
            this.removePearl(p.id);
        }
        this.notify('pop');
        if (chain < 2) return;
        this.chainText = this.config.texts.chain.replace('{n}', String(chain));
        this.chainUntil = this.clock + this.config.chainMs;
        this.notify('chain', chain);
    }

    private cleared(score: number): void {
        const ctx = this.ctx!;
        const t = this.config.texts;
        this.saveBest(ctx.mode, score);
        this.showBanner({ title: t.cleared, subtitle: t.clearedDetails.replace('{name}', TRACKS[ctx.run.track].name).replace('{points}', String(score)), tone: 'success' });
        this.notify('won');
    }

    private lost(score: number): void {
        const ctx = this.ctx!;
        const t = this.config.texts;
        const best = this.saveBest(ctx.mode, score);
        this.showBanner({ title: t.lost, subtitle: t.lostDetails.replace('{points}', String(score)).replace('{best}', String(best)), tone: 'warning' });
        this.notify('lost');
    }

    /** Keeps the level's best score; the best now. */
    private saveBest(mode: SnakeMode, score: number): number {
        const best = Math.max(readNumber(this.host.storage, bestKey(mode)), score);
        this.host.storage.set(bestKey(mode), String(best));
        return best;
    }

    /** The buttons of the phase. */
    private showPhase(): void {
        const phase = this.phase;
        if (phase === this.shownPhase) return;
        this.shownPhase = phase;
        this.notify('phase', phase);
        this.p.tools.commands.emit('showOnly', phase === 'playing' ? ['SWAP'] : phase === 'won' ? ['NEXT'] : phase === 'lost' ? ['RETRY'] : []);
    }

    // ---------------------------------------------------------------- drawing

    private draw(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const run = ctx.run;
        const t = TRACKS[run.track];
        if (this.drawnTrack !== run.track) this.drawTrack(t, run.track);
        const poses: FieldPose[] = [];
        const alive = new Set<number>();
        for (const p of run.pearls) {
            if (p.s < -BALL_R) continue;
            const q = pointAt(t, p.s);
            const at = p.from && p.size < 1 ? lerp(p.from, q, ease(p.size)) : q;
            const spine = OFFSETS.map(offset => {
                const sample = pointAt(t, p.s + offset);
                return { x: sample.x - q.x, y: sample.y - q.y };
            });
            this.showPearl(p.id, p.colour, at, poses, alive, spine);
        }
        for (const shot of run.shots) this.showPearl(shot.id, shot.colour, shot, poses, alive);
        for (const id of [...this.shown.keys()]) if (!alive.has(id)) this.removePearl(id - VIEW.pearl);
        poses.push(...this.snakeEnds(run, t));
        this.field.commands.emit('moveBodies', poses);
        this.showShooter(run, t);
        this.showGuides(run);
        this.showTexts(ctx);
    }

    /** The groove (with the stretch before the treasure tinted), the burrow, the treasure, the snake's ends, the shooter. */
    private drawTrack(t: Track, index: number): void {
        this.drawnTrack = index;
        const f = this.field.commands;
        const art = (key: Parameters<PearlSnakeFactory['art']>[0]) => this.factory.art(key);
        // A lit lower lip, shadowed upper wall and translucent bed retain the slab's grain.
        const strip = (inset: number) => band(t, -BURROW / 2, t.length + TREASURE / 3, GROOVE / 2 - inset);
        const rim = strip(0);
        const shift = (dx: number, dy: number) => rim.map(p => ({ x: p.x + dx, y: p.y + dy }));
        f.emit('setAreas', [
            { points: shift(1, 2), color: 0xffe6a3, alpha: 0.32 },
            { points: shift(-0.7, -1), color: 0x221b0b, alpha: 0.27 },
            { points: rim, color: 0x100f09, alpha: 0.56 },
            { points: strip(2).map(p => ({ x: p.x + 0.8, y: p.y + 1.6 })), color: 0xa39b6c, alpha: 0.12 },
            { points: strip(4), color: 0xd4c793, alpha: 0.08 },
            { points: band(t, SLOW.from * t.length, t.length, GROOVE / 2 - 2), color: DANGER.color, alpha: DANGER.alpha },
        ] satisfies FieldArea[]);
        const end = pointAt(t, t.length);
        const start = pointAt(t, 0);
        f.emit('addBody', { id: VIEW.treasure, shape: { type: 'circle', radius: TREASURE / 2 }, x: end.x, y: end.y, picture: art('treasure'), color: 0xd8b040, edge: 0x6a4a10, layer: 1 });
        f.emit('addBody', { id: VIEW.tail, shape: { type: 'box', width: TAIL.width, height: TAIL.height }, x: -100, y: -100, picture: art('tail'), spine: TAIL.spine, color: 0x3a8a4a, edge: 0x1a3a20, layer: 3 });
        f.emit('addBody', { id: VIEW.head, shape: { type: 'box', width: HEAD.width, height: HEAD.height }, x: -100, y: -100, picture: art('head'), spine: HEAD.spine, color: 0x3a8a4a, edge: 0x1a3a20, layer: 3 });
        f.emit('addBody', { id: VIEW.burrow, shape: { type: 'circle', radius: BURROW / 2 }, x: start.x, y: start.y, angle: start.angle, picture: art('burrow'), color: 0x2a2418, edge: 0x6a5a40, layer: 3 });
        f.emit('addBody', { id: VIEW.shooter, shape: { type: 'circle', radius: SHOOTER.radius }, x: t.shooter.x, y: t.shooter.y, angle: this.aim + Math.PI / 2, picture: art('shooter'), pictureScale: SHOOTER.picture, color: 0xc9a24b, edge: 0x6a4a10, layer: 3 });
        this.shownLoad = '';
    }

    private showPearl(id: number, colour: number, at: Pt, poses: FieldPose[], alive: Set<number>, spine?: Pt[]): void {
        const body = VIEW.pearl + id;
        alive.add(body);
        // A shot keeps its id when it becomes a flexible section of the snake.
        const appearance = spine ? colour : colour + PEARL_COLOURS.length;
        if (this.shown.get(body) === appearance) {
            poses.push({ id: body, x: at.x, y: at.y, spine });
            return;
        }
        this.shown.set(body, appearance);
        this.field.commands.emit('addBody', { id: body, shape: { type: 'circle', radius: BALL_R }, x: at.x, y: at.y, picture: this.factory.pearl(colour), spine, roundPicture: !spine, color: PEARL_COLOURS[colour], edge: darker(PEARL_COLOURS[colour]), layer: 2 });
    }

    private removePearl(id: number): void {
        const body = VIEW.pearl + id;
        if (!this.shown.delete(body)) return;
        this.field.commands.emit('removeBody', body);
    }

    /** The head ahead of the front pearl and the tail behind the last one (each only when that pearl is out of the burrow). */
    private snakeEnds(run: Run, t: Track): FieldPose[] {
        const pearls = run.pearls;
        const front = pearls[pearls.length - 1];
        const back = pearls[0];
        const pose = (id: number, s: number, colour: number, offsets: Pt[]): FieldPose => {
            const at = pointAt(t, s);
            const spine = offsets.map(offset => {
                // Keep the emerging tail inside the burrow until its tip clears the entrance.
                const d = id === VIEW.tail ? offset.x * Math.min(1, s / -offsets[0].x) : offset.x;
                const sample = pointAt(t, s + d);
                return { x: sample.x - at.x, y: sample.y - at.y };
            });
            return { id, x: at.x, y: at.y, spine, greenTint: PEARL_COLOURS[colour] };
        };
        return [
            front && front.s > -BALL_R ? pose(VIEW.head, front.s, front.colour, HEAD.spine) : { id: VIEW.head, x: -200, y: -200 },
            back && back.s > BALL_R ? pose(VIEW.tail, back.s, back.colour, TAIL.spine) : { id: VIEW.tail, x: -200, y: -200 },
        ];
    }

    /** The shooter turned to the aim, its pearl in its mouth and the next one behind it. */
    private showShooter(run: Run, t: Track): void {
        const f = this.field.commands;
        const o = t.shooter;
        const dx = Math.cos(this.aim);
        const dy = Math.sin(this.aim);
        const load = `${run.load[0]}:${run.load[1]}:${run.over ?? ''}`;
        if (load !== this.shownLoad) {
            this.shownLoad = load;
            const [now, next] = run.load;
            const hidden = run.over !== null;
            f.emit('addBody', { id: VIEW.load, shape: { type: 'circle', radius: BALL_R }, x: o.x, y: o.y, picture: this.factory.pearl(now), roundPicture: true, ballRim: 0x452908, color: PEARL_COLOURS[now], edge: darker(PEARL_COLOURS[now]), alpha: hidden ? 0 : 1, layer: 3 });
            f.emit('addBody', { id: VIEW.next, shape: { type: 'circle', radius: SHOOTER.next.radius }, x: o.x, y: o.y, picture: this.factory.pearl(next), roundPicture: true, ballRim: 0x452908, color: PEARL_COLOURS[next], edge: darker(PEARL_COLOURS[next]), alpha: hidden ? 0 : 1, layer: 3 });
        }
        // the pearl comes back into the mouth as the shooter reloads
        const ready = run.reload > 0 ? 0.35 : 1;
        f.emit('moveBodies', [
            { id: VIEW.shooter, x: o.x, y: o.y, angle: this.aim + Math.PI / 2 },
            { id: VIEW.load, x: o.x + dx * SHOOTER.load * ready, y: o.y + dy * SHOOTER.load * ready },
            { id: VIEW.next, x: o.x - dx * SHOOTER.next.back, y: o.y - dy * SHOOTER.next.back },
        ]);
    }

    /** While aiming: dots from the shooter's mouth to where the shot would meet the snake (or the field's edge). */
    private showGuides(run: Run): void {
        if (!this.aiming || run.over) {
            if (this.guidesShown) this.field.commands.emit('setGuides', []);
            this.guidesShown = false;
            return;
        }
        this.guidesShown = true;
        const o = TRACKS[run.track].shooter;
        const dx = Math.cos(this.aim);
        const dy = Math.sin(this.aim);
        const hit = aimHit(run, this.aim);
        const reach = hit ? Math.hypot(hit.at.x - o.x, hit.at.y - o.y) : Math.min(AIM.reach, toEdge(o, dx, dy));
        const guides: FieldGuide[] = [{ points: [{ x: o.x + dx * MUZZLE, y: o.y + dy * MUZZLE }, { x: o.x + dx * reach, y: o.y + dy * reach }], color: AIM.color, width: 2, alpha: 0.75, dashed: true }];
        if (hit) guides.push({ circle: { x: hit.at.x, y: hit.at.y, radius: BALL_R }, color: PEARL_COLOURS[run.load[0]], width: 2.5, alpha: 0.9 });
        this.field.commands.emit('setGuides', guides);
    }

    private showTexts(ctx: PearlSnakeContext): void {
        const t = this.config.texts;
        const run = ctx.run;
        this.setText('stage', this.p.stage, t.stage.replace('{n}', String(ctx.stage + 1)));
        this.setText('score', this.p.score, t.score.replace('{n}', String(ctx.total + run.points)));
        this.setText('left', this.p.left, t.left.replace('{n}', String(run.pearls.length)));
        const phase = this.phase;
        const next = TRACKS[(ctx.stage + 1) % TRACKS.length].name;
        const hint =
            phase === 'won' ? t.upNext.replace('{name}', next)
            : phase === 'lost' ? t.again
            : phase === 'losing' ? ''
            : this.clock < this.chainUntil ? this.chainText
            : headProgress(run) > SLOW.from ? t.danger
            : t.hint;
        this.setText('hint', this.p.hint, hint);
    }

    private setText(key: string, plate: TextPlate, text: string): void {
        if (this.texts.get(key) === text) return;
        this.texts.set(key, text);
        plate.commands.emit('setText', text);
    }
}

/** The level from the menu's id. */
function modeOf(level: string): SnakeMode {
    return level === 'easy' || level === 'hard' ? level : 'medium';
}

function newSeed(): number {
    return Math.floor(Math.random() * 2 ** 31);
}

/** The groove between `from` and `to` along the track, `half` px to each side: one polygon. */
function band(t: Track, from: number, to: number, half: number): Pt[] {
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (let s = from; ; s = Math.min(to, s + GROOVE_STEP)) {
        const q = pointAt(t, s);
        const nx = -Math.sin(q.angle);
        const ny = Math.cos(q.angle);
        left.push({ x: q.x + nx * half, y: q.y + ny * half });
        right.push({ x: q.x - nx * half, y: q.y - ny * half });
        if (s >= to) break;
    }
    return [...left, ...right.reverse()];
}

/** How far from `o` along (dx, dy) the field ends, px. */
function toEdge(o: Pt, dx: number, dy: number): number {
    const tx = dx > 0 ? (FIELD.width - o.x) / dx : dx < 0 ? -o.x / dx : Infinity;
    const ty = dy > 0 ? (FIELD.height - o.y) / dy : dy < 0 ? -o.y / dy : Infinity;
    return Math.min(tx, ty);
}

function lerp(a: Pt, b: Pt, k: number): Pt {
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

function ease(k: number): number {
    return 1 - (1 - k) * (1 - k);
}

/** The colour at 45 % (a drawn pearl's rim). */
function darker(colour: number): number {
    const r = ((colour >> 16) & 0xff) * 0.45;
    const g = ((colour >> 8) & 0xff) * 0.45;
    const b = (colour & 0xff) * 0.45;
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
