import { animationFrames, type Subscription } from 'rxjs';
import type { FieldArea, FieldDecor, FieldPoint, FieldPose, Modal, Settings } from '../../components';
import { BUILD_BLEED, reach, scatter, standing, topEdges } from '../build-kit/dressing';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { Truss } from '../truss';
import { CARGO_FIELD, CargoTruckFactory, type CargoTruckComponents } from './CargoTruckFactory';
import type { CargoTruckLogic } from './CargoTruckLogic';
import { DEFAULT_CARGO_TRUCK_CONFIG, type CargoTruckConfig } from './config';
import { CRATE, newRoad, type CargoRun } from './drive';
import type { CargoEmitted, CargoPhase } from './moves';
import { TRACKS, type Track } from './tracks';

export interface CargoTruckCommands {
    restart: void;
}

export interface CargoTruckOutput {
    phase: CargoPhase;
    lost: void;
    won: void;
    failed: void;
}

type Emitted<T extends CargoEmitted['type']> = Extract<CargoEmitted, { type: T }>;

const STORE = 'cargo-truck';
const MAX_FRAME = 0.05;
/** Field ids. */
const TRUCK_VIEW = 1;
const WHEEL_VIEW = 2;
const FLAG_VIEW = 5;
const CRATE_VIEW = 10;
const PLANK_VIEW = 100;
/** The truck's picture: its box over the frame (its middle from the rear-bottom), px – GPT's truck (2.55 : 1) with its wheel arches over the wheels (measured: 20 % and 83 % of its width, the wheels' centres on its bottom edge). */
const TRUCK_BOX = { x: 35.4, y: -13.3, w: 77.5, h: 30.4 };
/** The ground and the water reach this deep (under the buttons, into the field's bleed), px. */
const DEPTH = 1100;
/** The road's grassy verge: tall, of it into the ground, px. */
const VERGE = { height: 16, sink: 6 };
/** The camera keeps the truck this far from the left edge, px. */
const LEAD = 120;

/**
 * „Камион с товар“: drive a flatbed truck with crates over hills, rocks and plank bridges to the flag –
 * hold the right half of the road to drive, the left to back up, let go to brake. The crates slide and
 * bounce on the bed (`drive.ts`, the building games' structure simulation); every crate that falls off is
 * lost. Six roads (`tracks.ts`); stars for the crates delivered (`CargoTruckLogic`).
 */
export class CargoTruckGame extends PuzzleGame<CargoTruckConfig, CargoTruckCommands, CargoTruckOutput> {
    private readonly factory: CargoTruckFactory;
    private logic!: CargoTruckLogic;
    private truss: Truss | null = null;
    private drive: CargoRun | null = null;
    private loop: Subscription | null = null;
    private throttle = 0;
    private view = 0;

    constructor(settings: Settings<CargoTruckConfig> | undefined, host: GameHost) {
        super('CargoTruck', DEFAULT_CARGO_TRUCK_CONFIG, settings, host);
        this.factory = new CargoTruckFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CargoTruckComponents {
        return this.parts as CargoTruckComponents;
    }

    protected screen(): CargoTruckComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ crates: TRACKS.map((t) => t.crates), level: Number(level) || 0, opened: this.load<number>('opened') ?? 1, stars: this.load<number[]>('stars') ?? [] });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', level: Number(level) || 0 });
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        this.logic?.destroy();
    }

    private get phase(): CargoPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('driving') ? 'driving' : s?.hasTag('won') ? 'won' : 'failed';
    }

    private get track(): Track {
        return TRACKS[this.logic.snapshot?.context.level ?? 0];
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), (pt) => this.steer(pt));
        this.listen(p.field.output.on('drag'), (pt) => this.steer(pt));
        this.listen(p.field.output.on('release'), () => (this.throttle = 0));
        this.listen(p.tools.output.on('action'), (id) => this.logic.send({ type: id === 'NEXT' ? 'NEXT' : 'RETRY' }));
        const on = <T extends CargoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('level', (e) => this.openRoad(e.level));
        on('lost', () => this.notify('lost'));
        on('won', (e) => {
            const t = this.config.texts;
            const ctx = this.logic.snapshot?.context;
            if (ctx) {
                this.save('stars', ctx.stars);
                this.save('opened', ctx.opened);
            }
            const stars = '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars);
            this.showBanner({ title: e.last ? t.allDone : t.won, subtitle: t.wonDetails.replace('{stars}', stars).replace('{left}', String(e.left)).replace('{total}', String(e.total)), tone: 'success' });
            this.notify('won');
        });
        on('failed', (e) => {
            this.showBanner({ title: this.config.texts.failed, subtitle: e.reason, tone: 'warning' });
            this.notify('failed');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** A finger on the right half of the road drives forward, on the left half backs up. */
    private steer(pt: FieldPoint): void {
        if (this.phase !== 'driving') return;
        this.throttle = pt.x > this.view + CARGO_FIELD.width / 2 ? 1 : -1;
    }

    // ---------------------------------------------------------------- the road

    private openRoad(index: number): void {
        this.hideBanner();
        this.throttle = 0;
        const track = TRACKS[index];
        const { truss, run } = newRoad(track);
        this.truss = truss;
        this.drive = run;
        const f = this.p.field.commands;
        f.emit('setBodies', []);
        f.emit('setAreas', this.areas(track));
        f.emit('setDecor', this.dressing(track));
        f.emit('addBody', { id: FLAG_VIEW, shape: { type: 'box', width: 18, height: 34 }, x: track.finish + 24, y: this.groundY(track, track.finish + 24) - 17, picture: this.factory.shared('flag'), color: 0xd83a2a, edge: 0x6a1a10, layer: 1 });
        run.cargo.planks.forEach((plank, i) => f.emit('addBody', { id: PLANK_VIEW + i, shape: { type: 'box', width: plank.length + 2, height: 7 }, ...plank.pose, picture: this.factory.shared('wood'), color: 0xa8743a, edge: 0x5a3818, layer: 1 }));
        run.cargo.crates.forEach((_, i) => f.emit('addBody', { id: CRATE_VIEW + i, shape: { type: 'box', width: CRATE + 2, height: CRATE + 2 }, ...run.crateAt(i), picture: this.factory.art('crate'), color: 0xc08a48, edge: 0x5a3a18, layer: 3 }));
        const box = this.truckBox();
        f.emit('addBody', { id: TRUCK_VIEW, shape: { type: 'box', width: TRUCK_BOX.w, height: TRUCK_BOX.h }, x: box.x, y: box.y, angle: box.angle, picture: this.factory.shared('truck'), color: 0xc8962a, edge: 0x5a3a10, layer: 2 });
        run.cargo.truck.wheels.forEach((w, i) => f.emit('addBody', { id: WHEEL_VIEW + i, shape: { type: 'circle', radius: w.radius }, x: w.x, y: w.y, picture: this.factory.shared('wheel'), pictureScale: 1.05, color: 0x2a2a2a, edge: 0x8a8a8a, layer: 3 }));
        this.follow(true);
    }

    private groundY(track: Track, x: number): number {
        const g = track.ground;
        for (let i = 1; i < g.length; i++) if (x <= g[i].x) return g[i - 1].y + ((g[i].y - g[i - 1].y) * (x - g[i - 1].x)) / Math.max(1e-6, g[i].x - g[i - 1].x);
        return g[g.length - 1].y;
    }

    /** The water (behind), then the ground over it – on past both ends of the road and down under the buttons, with its grassy verge. */
    private areas(track: Track): FieldArea[] {
        const water = track.water.map((w) => ({ points: [{ x: w.x0, y: w.y }, { x: w.x1, y: w.y }, { x: w.x1, y: w.y + DEPTH }, { x: w.x0, y: w.y + DEPTH }], picture: this.factory.shared('water'), color: 0x2a6a9a, tile: 120, alpha: 0.92 }));
        const ground = { points: this.groundPolygon(track), picture: this.factory.art('ground'), color: 0x6a8a3a, tile: 120, edge: this.factory.art('ground') ? undefined : 0x3a5a1a, trims: [{ picture: this.factory.art('groundTop'), faces: 'up' as const, ...VERGE }] };
        return [...water, ground];
    }

    /** The ground under the road, reaching on past its ends (seen in the field's bleed). */
    private groundPolygon(track: Track): FieldPoint[] {
        const g = track.ground;
        const first = g[0].x;
        const last = g[g.length - 1].x;
        return reach([...g, { x: last, y: DEPTH }, { x: first, y: DEPTH }], { left: first, right: last, bottom: DEPTH });
    }

    /** Trees and a fence behind the road, bushes and flowers on it, reeds at the water (the same every time for a road). */
    private dressing(track: Track): FieldDecor[] {
        const a = (key: Parameters<CargoTruckFactory['art']>[0]) => this.factory.art(key);
        const edges = topEdges(this.groundPolygon(track));
        const keepOut: [number, number][] = [...track.water.map((w): [number, number] => [w.x0 - 14, w.x1 + 14]), ...track.bridges.map((b): [number, number] => [b.from.x - 14, b.to.x + 14])];
        const span = { from: -BUILD_BLEED.x - 40, to: track.length + 240, keepOut };
        const seed = 1 + this.track.name.length * 131 + Math.round(track.length);
        return [
            ...scatter(edges, { pictures: [a('tree1'), a('tree2')], width: [58, 76], every: 280, sink: 12, depth: 'under' }, seed, span),
            ...scatter(edges, { pictures: [a('fence')], width: [56, 64], every: 360, sink: 6, depth: 'under' }, seed + 1, span),
            ...scatter(edges, { pictures: [a('bush')], width: [26, 36], every: 150, sink: 4 }, seed + 2, span),
            ...scatter(edges, { pictures: [a('flowers')], width: [14, 20], every: 80, sink: 3 }, seed + 3, span),
            ...standing(edges, { pictures: [a('reeds')], width: [24, 30], sink: 4 }, track.water.flatMap((w) => [w.x0 - 8, w.x1 + 8]), seed + 4),
        ];
    }

    /** Where the truck's picture goes (over its frame). */
    private truckBox(): FieldPose & { angle: number } {
        const [rear, front] = this.drive!.cargo.frame;
        const angle = Math.atan2(front.y - rear.y, front.x - rear.x);
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return { id: TRUCK_VIEW, x: rear.x + TRUCK_BOX.x * c - TRUCK_BOX.y * s, y: rear.y + TRUCK_BOX.x * s + TRUCK_BOX.y * c, angle };
    }

    /** The camera on the truck (at once, or smoothly). */
    private follow(now = false): void {
        const run = this.drive;
        if (!run) return;
        const want = Math.max(-10, Math.min(this.track.length + 200 - CARGO_FIELD.width, run.truckPose().x - LEAD));
        this.view = now ? want : this.view + (want - this.view) * 0.15;
        this.p.field.commands.emit('setView', { x: this.view, y: 0 });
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

    private frame(dt: number): void {
        const run = this.drive;
        const truss = this.truss;
        if (!run || !truss || dt <= 0) return;
        const driving = this.phase === 'driving';
        run.throttle(driving ? this.throttle : 0);
        truss.step(dt);
        const { lost, result } = run.update(dt);
        if (driving) {
            for (let i = 0; i < lost.length; i++) this.logic.send({ type: 'LOST' });
            const t = this.config.texts;
            if (result === 'delivered') this.logic.send({ type: 'DELIVERED' });
            else if (result) this.logic.send({ type: 'CRASHED', reason: result === 'sank' ? t.sank : result === 'empty' ? t.empty : t.crashed });
        }
        this.sync();
        this.follow();
    }

    private sync(): void {
        const run = this.drive!;
        const poses: FieldPose[] = [this.truckBox()];
        run.cargo.truck.wheels.forEach((w, i) => poses.push({ id: WHEEL_VIEW + i, x: w.x, y: w.y, angle: w.angle }));
        run.cargo.crates.forEach((_, i) => poses.push({ id: CRATE_VIEW + i, ...run.crateAt(i) }));
        run.cargo.planks.forEach((plank, i) => poses.push({ id: PLANK_VIEW + i, ...plank.pose }));
        this.p.field.commands.emit('moveBodies', poses);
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
        this.p.level.commands.emit('setText', `${t.level} ${ctx.level + 1} · ${TRACKS[ctx.level].name}${stars}`);
        this.p.crates.commands.emit('setText', t.crates.replace('{left}', String(ctx.left)).replace('{total}', String(ctx.total)));
        const last = ctx.level + 1 >= TRACKS.length;
        this.p.tools.commands.emit('showOnly', phase === 'won' && !last ? ['RETRY', 'NEXT'] : ['RETRY']);
        if (phase !== 'driving') this.throttle = 0;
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

    protected override teardown(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        super.teardown();
    }
}
