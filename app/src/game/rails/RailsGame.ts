import { animationFrames, type Subscription } from 'rxjs';
import type { FieldArea, FieldDecor, FieldGuide, FieldPose, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import type { Vec } from '../physics/vec';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_RAILS_CONFIG, type RailsConfig } from './config';
import type { RailsEmitted, RailsPhase } from './moves';
import { RAILS_FIELD, RailsFactory, type RailsComponents } from './RailsFactory';
import type { RailsLogic } from './RailsLogic';
import { MODES, links, type Board, type Leg, type Side } from './rules';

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
const TILE_VIEW = 1000;
const BOLT_VIEW = 2000;
const TRAIN_VIEW = 3000;
const STATION_VIEW = 3001;
const MAX_FRAME = 0.05;
/** A turn takes this long, s; the train goes this many cells a second. */
const TURN_S = 0.14;
const TRAIN_SPEED = 3;
/** Room for the stations at the sides, px. */
const SIDE = 28;
const RAIL = 0x5a4632;
/**
 * The square round each tile with track (Martin: the tiles must show as squares on the meadow, „styled“): a faint
 * shade under it and its frame picture (`railsFrame`) round it – without the picture a pale gold line.
 */
const SQUARE = { fill: 0x2a2010, alpha: 0.16, line: 0xf2dc9a, inset: 1 };

/** The middle of a side of a cell (unit square, 0–1). */
const SIDE_AT: Record<Side, Vec> = { 0: { x: 0.5, y: 0 }, 1: { x: 1, y: 0.5 }, 2: { x: 0.5, y: 1 }, 3: { x: 0, y: 0.5 } };

/** Points of a track across a unit cell from side a to side b (a quarter circle for a curve). */
function across(a: Side, b: Side): Vec[] {
    const p = SIDE_AT[a];
    const q = SIDE_AT[b];
    if ((a + 2) % 4 === b) return [p, q];
    // the curve turns round the corner the two sides share
    const corner = { x: p.x === 0.5 ? q.x : p.x, y: p.y === 0.5 ? q.y : p.y };
    const from = Math.atan2(p.y - corner.y, p.x - corner.x);
    let to = Math.atan2(q.y - corner.y, q.x - corner.x);
    if (to - from > Math.PI) to -= 2 * Math.PI;
    if (from - to > Math.PI) to += 2 * Math.PI;
    return Array.from({ length: 7 }, (_, i) => {
        const t = from + ((to - from) * i) / 6;
        return { x: corner.x + Math.cos(t) * 0.5, y: corner.y + Math.sin(t) * 0.5 };
    });
}

/**
 * „Релси“: a board of track tiles – tap one to turn it a quarter; when the track from the station on the
 * left joins the one on the right, the train rides it. Puzzles are made from a seed (`rules.ts`): endless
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
        on('joined', (e) => this.depart(e.legs));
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
        this.cell = Math.floor(Math.min((RAILS_FIELD.width - 2 * SIDE) / board.width, (RAILS_FIELD.height - 30) / board.height));
        this.origin = { x: (RAILS_FIELD.width - this.cell * board.width) / 2, y: (RAILS_FIELD.height - this.cell * board.height) / 2 };
        this.shown = board.tiles.map((t) => t.turn);
        this.path = [];
        this.ride = 0;
        const f = this.p.field.commands;
        f.emit('setBodies', []);
        const c = this.cell;
        f.emit('setAreas', this.squares());
        f.emit('setDecor', this.frames());
        board.tiles.forEach((tile, i) => {
            const { x, y } = this.centre(i);
            f.emit('addBody', { id: TILE_VIEW + i, shape: { type: 'box', width: c - 2, height: c - 2 }, x, y, angle: (tile.turn * Math.PI) / 2, picture: this.factory.art(tile.kind), color: tile.kind === 'rock' ? 0x7a7268 : 0x8aa85a, edge: 0x4a5a2a, layer: 0 });
            if (tile.locked) f.emit('addBody', { id: BOLT_VIEW + i, shape: { type: 'circle', radius: c * 0.09 }, x: x - c * 0.32, y: y - c * 0.32, picture: this.factory.art('bolt'), color: 0xc9a24b, edge: 0x5a4010, layer: 2 });
        });
        const station = (id: number, row: number, right: boolean) => ({ id, shape: { type: 'box' as const, width: SIDE - 4, height: c * 0.9 }, x: right ? this.origin.x + c * board.width + SIDE / 2 - 2 : this.origin.x - SIDE / 2 + 2, y: this.origin.y + c * (row + 0.5), picture: this.factory.art('station'), mirror: right, color: 0xb05a3a, edge: 0x4a2010, layer: 1 });
        f.emit('addBody', station(STATION_VIEW, board.start, false));
        f.emit('addBody', station(STATION_VIEW + 1, board.end, true));
        f.emit('addBody', { id: TRAIN_VIEW, shape: { type: 'box', width: c * 0.78, height: c * 0.42 }, x: this.origin.x - c * 0.3, y: this.origin.y + c * (board.start + 0.5), picture: this.factory.art('train'), color: 0x2a4a6a, edge: 0x101820, layer: 3 });
        this.drawTracks();
    }

    /** A square round every tile with track on it (grass and rock stay part of the meadow). */
    private squares(): FieldArea[] {
        const half = this.cell / 2 - SQUARE.inset;
        return this.board.tiles.flatMap((tile, i) => {
            if (tile.kind === 'grass' || tile.kind === 'rock') return [];
            const { x, y } = this.centre(i);
            const points = [{ x: x - half, y: y - half }, { x: x + half, y: y - half }, { x: x + half, y: y + half }, { x: x - half, y: y + half }];
            return [{ points, color: SQUARE.fill, alpha: SQUARE.alpha, edge: this.factory.art('frame') ? undefined : SQUARE.line }];
        });
    }

    /** The frame picture round every tile with track, under the tiles (none without the picture). */
    private frames(): FieldDecor[] {
        const frame = this.factory.art('frame');
        if (!frame) return [];
        return this.board.tiles.flatMap((tile, i) => {
            if (tile.kind === 'grass' || tile.kind === 'rock') return [];
            const { x, y } = this.centre(i);
            return [{ picture: frame, x, y: y + this.cell / 2, width: this.cell }];
        });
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
        this.p.field.commands.emit('setGuides', guides);
    }

    // ---------------------------------------------------------------- the train

    /** The train's way: from the left station through every cell of the track to the right one. */
    private depart(legs: Leg[]): void {
        const c = this.cell;
        const pts: Vec[] = [{ x: this.origin.x - c * 0.3, y: this.origin.y + c * (this.board.start + 0.5) }];
        for (const leg of legs) for (const p of across(leg.from, leg.to)) pts.push({ x: this.origin.x + c * (leg.x + p.x), y: this.origin.y + c * (leg.y + p.y) });
        pts.push({ x: this.origin.x + c * (this.board.width + 0.4), y: this.origin.y + c * (this.board.end + 0.5) });
        this.path = pts;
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
        if (this.phase === 'riding' && this.path.length > 1) this.rideOn(dt);
    }

    private rideOn(dt: number): void {
        this.ride += dt * TRAIN_SPEED * this.cell;
        let left = this.ride;
        for (let i = 1; i < this.path.length; i++) {
            const a = this.path[i - 1];
            const b = this.path[i];
            const d = Math.hypot(b.x - a.x, b.y - a.y);
            if (left <= d) {
                const t = d ? left / d : 0;
                this.p.field.commands.emit('moveBodies', [{ id: TRAIN_VIEW, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) }]);
                return;
            }
            left -= d;
        }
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
        try {
            globalThis.localStorage?.setItem(STORE, JSON.stringify(solved));
        } catch {
            // no storage: kept for this visit only
        }
    }

    private load(): number[] {
        try {
            const raw = globalThis.localStorage?.getItem(STORE);
            return raw ? (JSON.parse(raw) as number[]) : [];
        } catch {
            return [];
        }
    }

    protected override teardown(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        super.teardown();
    }
}
