import { readJson, writeJson } from '../base/GameStorage';
import { animationFrames, type Subscription } from 'rxjs';
import type { FieldGuide, FieldPose, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import type { Vec } from '../physics/vec';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_RAILS_CONFIG, type RailsConfig } from './config';
import type { RailsEmitted, RailsPhase } from './moves';
import { RAILS_FIELD, RailsFactory, type RailsComponents } from './RailsFactory';
import type { RailsLogic } from './RailsLogic';
import { MODES, links, type Board, type Leg } from './rules';
import { across, alongTrack } from './trackPath';

export interface RailsCommands {
    restart: void;
}

export interface RailsOutput {
    phase: RailsPhase;
    turned: void;
    joined: void;
    won: void;
}

type Emitted<T extends RailsEmitted['type']> = Extract<RailsEmitted, { type: T }>;

const STORE = 'rails.solved';
const PLATE_VIEW = 6000;
const TURF_VIEW = 4000;
const WAGON_VIEW = 5000;
const WAGON_LENGTH = 0.66;
const CAR_OFFSETS = [0.74, 1.38];
const TILE_VIEW = 1000;
const BOLT_VIEW = 2000;
const TRAIN_VIEW = 3000;
const STATION_VIEW = 3001;
const MAX_FRAME = 0.05;
/** A turn takes this long, s; the train goes this many cells a second. */
const TURN_S = 0.14;
const TRAIN_SPEED = 3;
const STATION_SPACE = 51;
const RAIL = 0x5a4632;
const GOLD_SECONDS = 1.15;
const DEPARTURE_PAUSE = 0.22;

/**
 * „Релси“: a board of track tiles – tap one to turn it a quarter; when the track from the upper
 * station joins the lower one, the train rides it. Puzzles are made from a seed (`rules.ts`): endless
 * in each of three modes (menu levels); stars for few taps (`RailsLogic`).
 */
export class RailsGame extends PuzzleGame<RailsConfig, RailsCommands, RailsOutput> {
    private readonly factory: RailsFactory;
    private logic!: RailsLogic;
    private loop: Subscription | null = null;
    private cell = 50;
    private origin: Vec = { x: 0, y: 0 };
    /** Shown turn of each tile (animated towards the board's). */
    private shown: number[] = [];
    private path: Vec[] = [];
    private ride = 0;
    private routeLength = 0;
    private goldTime = 0;
    private baseTracks: FieldGuide[] = [];

    constructor(settings: Settings<RailsConfig> | undefined, host: GameHost) {
        super('Rails', DEFAULT_RAILS_CONFIG, settings, host);
        this.factory = new RailsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): RailsComponents {
        return this.parts as RailsComponents;
    }

    protected screen(): RailsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    private get phase(): RailsPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('turning') ? 'turning' : s?.hasTag('riding') ? 'riding' : 'won';
    }

    private get board(): Board {
        return this.logic.snapshot!.context.board;
    }

    protected startLogic(level: string): void {
        const mode = Math.max(0, Math.min(MODES.length - 1, Number(level) || 0));
        this.logic.start({ mode, solved: this.load() });
        this.loop?.unsubscribe();
        let last: number | null = null;
        this.loop = animationFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', mode: Math.max(0, Math.min(MODES.length - 1, Number(level) || 0)) });
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), (pt) => {
            if (this.phase !== 'turning') return;
            const x = Math.floor((pt.x - this.origin.x) / this.cell);
            const y = Math.floor((pt.y - this.origin.y) / this.cell);
            if (x >= 0 && y >= 0 && x < this.board.width && y < this.board.height) this.logic.send({ type: 'TURN', x, y });
        });
        this.listen(p.tools.output.on('action'), (id) => this.logic.send({ type: id === 'NEXT' ? 'NEXT' : 'RETRY' }));
        const on = <T extends RailsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('puzzle', () => this.openPuzzle());
        on('turned', () => this.notify('turned'));
        on('joined', (e) => this.prepareRoute(e.legs));
        on('won', (e) => {
            const t = this.config.texts;
            const ctx = this.logic.snapshot?.context;
            if (ctx) this.save(ctx.solved);
            const stars = '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars);
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{stars}', stars).replace('{moves}', String(e.moves)).replace('{par}', String(e.par)), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- the board

    private openPuzzle(): void {
        this.hideBanner();
        const board = this.board;
        this.cell = Math.floor(Math.min((RAILS_FIELD.width - 6) / board.width, (RAILS_FIELD.height - 2 * STATION_SPACE) / board.height));
        this.origin = { x: (RAILS_FIELD.width - this.cell * board.width) / 2, y: (RAILS_FIELD.height - this.cell * board.height) / 2 };
        this.shown = board.tiles.map((t) => t.turn);
        this.path = [];
        this.ride = 0;
        const f = this.p.field.commands;
        f.emit('setBodies', []);
        const c = this.cell;
        this.goldTime = 0;
        this.baseTracks = [];
        f.emit('setGuides', []);
        // Transparent tile tops show the actual meadow, including its sunlit patches.
        // The last row has a deeper bank of exposed earth below the track.
        board.tiles.forEach((_, i) => {
            const bottom = i >= board.tiles.length - board.width;
            const picture = this.factory.art(bottom ? 'base' : 'sod');
            if (!picture) return;
            const extra = bottom ? c * 0.09 : 0;
            const { x, y } = this.centre(i);
            f.emit('addBody', {
                id: TURF_VIEW + i, shape: { type: 'box', width: c, height: c + extra },
                x, y: y + extra / 2, picture, mirror: i % 2 === 1, layer: 0,
            });
        });
        board.tiles.forEach((tile, i) => {
            if (tile.kind === 'grass') return;
            const { x, y } = this.centre(i);
            if (tile.locked) f.emit('addBody', {
                id: PLATE_VIEW + i, shape: { type: 'box', width: c, height: c },
                x, y, picture: this.factory.art('steel'), color: 0x788d9c, edge: 0x253847, layer: 0,
            });
            const picture = this.factory.art(tile.kind);
            if (picture || tile.kind === 'rock') f.emit('addBody', { id: TILE_VIEW + i, shape: { type: 'box', width: c, height: c }, x, y, angle: (tile.turn * Math.PI) / 2, picture, color: 0x7a7268, edge: 0x4a5a2a, layer: 0 });
            if (tile.locked) {
                for (let corner = 0; corner < 4; corner++) {
                    const inset = c * 0.383;
                    f.emit('addBody', {
                        id: BOLT_VIEW + i * 4 + corner, shape: { type: 'circle', radius: c * 0.079 },
                        x: x + (corner % 2 ? inset : -inset), y: y + (corner < 2 ? -inset : inset),
                        picture: this.factory.art('bolt'), color: 0xc9a24b, edge: 0x5a4010, layer: 0,
                    });
                }
            }
        });
        const start = this.station(false);
        const end = this.station(true);
        // Keep both roofs inside the field, even when the platform is in an outside column.
        const houseWidth = Math.min(c * 0.4, start.x - c * 0.23, RAILS_FIELD.width - start.x - c * 0.23);
        f.emit('addBody', {
            id: STATION_VIEW, shape: { type: 'box', width: c, height: c * 0.72 },
            ...start, picture: this.factory.art('straight'), color: RAIL, layer: 0,
        });
        for (const side of [-1, 1]) {
            f.emit('addBody', {
                id: STATION_VIEW + (side < 0 ? 1 : 2), shape: { type: 'box', width: houseWidth, height: c * 0.69 },
                x: start.x + side * (c * 0.23 + houseWidth / 2), y: start.y, mirror: side > 0,
                picture: this.factory.art('station'), color: 0xb05a3a, edge: 0x4a2010, layer: 1,
            });
        }
        f.emit('addBody', {
            id: STATION_VIEW + 3, shape: { type: 'box', width: c * 0.72, height: c * 0.98 },
            ...end, angle: -Math.PI / 2, picture: this.factory.art('station'), color: 0xb05a3a, edge: 0x4a2010, layer: 3,
        });
        // Cars enter through the open platform and disappear beneath the destination roof.
        const top = start.y - c * 0.36;
        const clipRect = { x: 0, y: top, width: RAILS_FIELD.width, height: end.y - top };
        CAR_OFFSETS.forEach((offset, i) => f.emit('addBody', {
            id: WAGON_VIEW + i, shape: { type: 'box', width: c * WAGON_LENGTH, height: c * 0.39 }, clipRect,
            x: start.x, y: start.y - offset * c, angle: Math.PI / 2,
            picture: this.factory.art('wagon'), color: 0x253858, edge: 0xd4a551, layer: 1,
        }));
        f.emit('addBody', {
            id: TRAIN_VIEW, shape: { type: 'box', width: c * 0.78, height: c * 0.42 },
            ...start, angle: Math.PI / 2, picture: this.factory.art('train'), color: 0x2a4a6a, edge: 0x101820, layer: 2, clipRect,
        });
        this.drawTracks();
    }

    private station(bottom: boolean): Vec {
        const column = bottom ? this.board.end : this.board.start;
        return {
            x: this.origin.x + (column + 0.5) * this.cell,
            y: this.origin.y + (bottom ? this.board.height + 0.36 : -0.36) * this.cell,
        };
    }

    private centre(i: number): Vec {
        const w = this.board.width;
        return { x: this.origin.x + this.cell * ((i % w) + 0.5), y: this.origin.y + this.cell * (Math.floor(i / w) + 0.5) };
    }

    /** Without tile pictures the tracks are drawn as lines (turned as the tiles are shown). */
    private drawTracks(): void {
        if (this.factory.art('straight')) return;
        const guides: FieldGuide[] = [];
        const c = this.cell;
        this.board.tiles.forEach((tile, i) => {
            const shownTile = { ...tile, turn: Math.round(this.shown[i]) % 4 };
            const o = this.centre(i);
            for (const [a, b] of links(shownTile)) guides.push({ points: across(a, b).map((p) => ({ x: o.x + (p.x - 0.5) * c, y: o.y + (p.y - 0.5) * c })), color: RAIL, width: Math.max(3, c * 0.1) });
        });
        this.baseTracks = guides;
        this.p.field.commands.emit('setGuides', guides);
    }

    // ---------------------------------------------------------------- the train

    /** The train's way: from the top station through every cell of the track to the bottom one. */
    private prepareRoute(legs: Leg[]): void {
        const c = this.cell;
        const pts: Vec[] = [this.station(false)];
        for (const leg of legs) {
            // Adjacent tiles share one endpoint. Keep it only once for a continuous tangent.
            const segment = across(leg.from, leg.to);
            for (const p of segment.slice(pts.length === 1 ? 0 : 1)) {
                pts.push({ x: this.origin.x + c * (leg.x + p.x), y: this.origin.y + c * (leg.y + p.y) });
            }
        }
        // Continue straight under the roof until the rear of the last carriage clears the clip.
        const end = this.station(true);
        pts.push({ x: end.x, y: end.y + c * (Math.max(...CAR_OFFSETS) + WAGON_LENGTH / 2) });
        this.path = pts;
        this.routeLength = pts.reduce((sum, p, i) => i ? sum + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : sum, 0);
        this.ride = 0;
        this.notify('joined');
    }

    private frame(dt: number): void {
        if (!this.logic.snapshot) return;
        const board = this.board;
        // tiles turning towards where the board has them
        const poses: FieldPose[] = [];
        let moved = false;
        board.tiles.forEach((tile, i) => {
            let want = tile.turn;
            while (want < this.shown[i] - 0.001) want += 4;
            if (Math.abs(want - this.shown[i]) < 0.001) return;
            this.shown[i] = Math.min(want, this.shown[i] + dt / TURN_S);
            if (this.shown[i] >= 4) {
                this.shown[i] -= 4;
            }
            poses.push({ id: TILE_VIEW + i, ...this.centre(i), angle: (this.shown[i] * Math.PI) / 2 });
            moved = true;
        });
        if (poses.length) this.p.field.commands.emit('moveBodies', poses);
        if (moved) this.drawTracks();
        if (moved || this.phase !== 'riding' || this.path.length < 2) return;
        if (this.goldTime < GOLD_SECONDS + DEPARTURE_PAUSE) {
            const previous = this.goldTime;
            this.goldTime += dt;
            if (previous < GOLD_SECONDS) this.lightRoute(Math.min(1, this.goldTime / GOLD_SECONDS));
            return;
        }
        this.rideOn(dt);
    }

    /** Trace only the chosen branch of each crossing, leaving the sleepers visible. */
    private lightRoute(progress: number): void {
        const c = this.cell;
        const line = this.path.slice(1, -1);
        const length = line.reduce((sum, p, i) => i ? sum + Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) : sum, 0);
        let remaining = length * progress;
        const visible = [line[0]];
        for (let i = 1; i < line.length; i++) {
            const a = line[i - 1];
            const b = line[i];
            const distance = Math.hypot(b.x - a.x, b.y - a.y);
            if (remaining < distance && progress < 1) {
                const f = remaining / distance;
                visible.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
                break;
            }
            visible.push(b);
            remaining -= distance;
            if (remaining <= 0 && progress < 1) break;
        }
        const guides: FieldGuide[] = [
            ...this.baseTracks,
            { points: visible, color: 0xffb000, width: c * 0.43, alpha: 0.25 },
            { points: visible, color: 0xffc326, width: c * 0.32, alpha: 0.32 },
        ];
        for (const side of [-1, 1]) {
            const points = visible.map((p, i) => {
                const a = line[Math.max(0, i - 1)];
                const b = line[Math.min(line.length - 1, i + 1)];
                const k = side * c * 0.14 / Math.hypot(b.x - a.x, b.y - a.y);
                return { x: p.x - (b.y - a.y) * k, y: p.y + (b.x - a.x) * k };
            });
            guides.push(
                { points, color: 0x9a4600, width: c * 0.081, alpha: 1 },
                { points, color: 0xffbb00, width: c * 0.062, alpha: 1 },
                { points, color: 0xfff89b, width: c * 0.029, alpha: 1 },
            );
        }
        if (progress < 1) {
            const head = visible[visible.length - 1];
            for (const [radius, alpha] of [[0.24, 0.2], [0.15, 0.5], [0.07, 1]]) {
                guides.push({ circle: { ...head, radius: c * radius / 2 }, width: c * radius, color: 0xfff495, alpha });
            }
        }
        this.p.field.commands.emit('setGuides', guides);
    }

    private rideOn(dt: number): void {
        this.ride = Math.min(this.routeLength, this.ride + dt * TRAIN_SPEED * this.cell);
        const cars = CAR_OFFSETS.map((offset, i) => ({
            id: WAGON_VIEW + i, ...(this.ride < offset * this.cell
                ? { x: this.path[0].x, y: this.path[0].y + this.ride - offset * this.cell, angle: Math.PI / 2 }
                : alongTrack(this.path, this.ride - offset * this.cell)),
        }));
        this.p.field.commands.emit('moveBodies', [{ id: TRAIN_VIEW, ...alongTrack(this.path, this.ride) }, ...cars]);
        if (this.ride < this.routeLength) return;
        for (const { id } of cars) this.p.field.commands.emit('removeBody', id);
        this.p.field.commands.emit('removeBody', TRAIN_VIEW);
        this.path = [];
        this.logic.send({ type: 'ARRIVED' });
    }

    // ---------------------------------------------------------------- state on screen

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        this.notify('phase', this.phase);
        const ctx = s.context;
        this.p.puzzle.commands.emit('setText', t.puzzle.replace('{mode}', t.levels[String(ctx.mode)] ?? '').replace('{number}', String(ctx.number)));
        this.p.moves.commands.emit('setText', t.moves.replace('{moves}', String(ctx.moves)));
        this.p.tools.commands.emit('showOnly', this.phase === 'won' ? ['RETRY', 'NEXT'] : ['RETRY']);
    }

    private save(solved: number[]): void {
        writeJson(this.host.storage, STORE, solved);
    }

    private load(): number[] {
        const solved = readJson<unknown>(this.host.storage, STORE, []);
        return Array.isArray(solved) ? solved.filter((n): n is number => typeof n === 'number') : [];
    }

    protected override teardown(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        super.teardown();
    }
}
