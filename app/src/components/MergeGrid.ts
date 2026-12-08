import { Container, Graphics, Rectangle, Sprite, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, floatText, type Easing, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, aroundPlayArea, fitInside, type PictureInset } from './base/boardPicture';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

/** A piece on the grid: `id` follows it while it slides; `from` = the two pieces (ids) it was just made of. */
export interface MergeTile {
    id: number;
    level: number;
    place: number;
    from?: [number, number];
}

/** One swipe to animate: where every piece ends, pairs that vanished (slid to `place`), points to float up. */
export interface MergeMove {
    tiles: MergeTile[];
    vanished?: { place: number; ids: [number, number] }[];
    labels?: { place: number; text: string }[];
}

export interface MergeGridConfig {
    /** Places per side. */
    size: number;
    /** Size of one place, px. */
    tile: number;
    /** Space between places, px (a tenth of a place when 0). */
    gap: number;
    /** Padding inside the drawn frame, px. */
    padding: number;
    /** Ms of a slide; a made / new piece pops in after it, for `popMs`. */
    slideMs: number;
    popMs: number;
    /** How far a finger moves before it is a swipe, px. */
    swipe: number;
    /** Where the places lie in `assets.trayImage` (it replaces `padding`). */
    inset: PictureInset;
    /** Share of a place a piece fills. */
    piece: number;
    assets: {
        frame: number;
        frameEdge: number;
        floor: number;
        cell: number;
        cellEdge: number;
        text: number;
        /** Colour of each level (1…), for drawn pieces. */
        colors: number[];
        /** Pictures (asset aliases; missing ones are drawn): the tray (frame + floor), an empty place, each level's piece (index 0 = level 1). */
        trayImage: string | null;
        cellImage: string | null;
        pieces: (string | null)[];
    };
}

export interface MergeGridCommands {
    /** All pieces at once, without sliding (a new game, a saved one). */
    setTiles: MergeTile[];
    /** A swipe: pieces slide to their places, merged pairs slide into one that pops up, new ones pop in. */
    move: MergeMove;
    /** Another size (a new level); the pieces come with the next `setTiles`. */
    setSize: { size: number; tile: number };
    /** Whether swipes (finger or arrow keys) are reported. */
    setInteractive: boolean;
    /** A swipe that moved nothing: the pieces lean that way and back. */
    nudge: SwipeDirection;
    /** Every piece hops (the goal was made). */
    celebrate: void;
}

export interface MergeGridOutput {
    swipe: SwipeDirection;
}

/** Dark text on a light piece (the pearl, silver, the diamond), else `light`. */
function textOn(color: number, light: number): number {
    const luma = (0.299 * ((color >> 16) & 255) + 0.587 * ((color >> 8) & 255) + 0.114 * (color & 255)) / 255;
    return luma > 0.62 ? 0x2a1a0c : light;
}

const DEFAULTS: MergeGridConfig = {
    size: 4,
    tile: 80,
    gap: 0,
    padding: 12,
    slideMs: 110,
    popMs: 170,
    swipe: 22,
    inset: NO_INSET,
    piece: 0.86,
    assets: {
        frame: 0x3a2716,
        frameEdge: 0xc9a24b,
        floor: 0x22101a,
        cell: 0x3a1a28,
        cellEdge: 0x5a3040,
        text: 0xfff4d6,
        colors: [0xb87333, 0xc4c6ce, 0xe2b85a, 0xf2ece0, 0xe08a1e, 0x3f9a6a, 0xb2223a, 0x2a4fa8, 0x1f8a4a, 0xd9a43a, 0xdff4ff],
        trayImage: null,
        cellImage: null,
        pieces: [],
    },
};

const KEYS: Record<string, SwipeDirection> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
const STEP: Record<SwipeDirection, { x: number; y: number }> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };

interface Pose {
    x: number;
    y: number;
    scale: number;
    alpha: number;
}

/** A running change of one view from one pose to another; `remove` = destroy it at the end. */
interface Motion {
    view: Container;
    from: Pose;
    to: Pose;
    delay: number;
    ms: number;
    time: number;
    easing: Easing;
    remove: boolean;
}

/**
 * A square grid of pieces that slide and merge („Плъзни и слей“): the game says where every piece ends
 * after a swipe; pieces with a known id slide there, two that merged slide into one place and the
 * made piece pops up, new ones pop in. Swipes (a finger across the board, or the arrow keys) come out
 * as directions. Pieces are pictures per level (or drawn discs with the level). Origin = top-left of the frame.
 */
export class MergeGrid extends Component<MergeGridConfig, MergeGridCommands, MergeGridOutput> {
    private readonly tray = new Sprite();
    private readonly back = new Graphics();
    private readonly cells = new Container({ label: 'cells' });
    private readonly layer = new Container({ label: 'pieces' });
    private readonly sparks = new Container({ label: 'effects' });
    private readonly views = new Map<number, Container>();
    private motions: Motion[] = [];
    private tiles: MergeTile[] = [];
    private press: { x: number; y: number } | null = null;
    private swipesOn = true;
    private ticking = false;
    private readonly tick = () => this.animate(Ticker.shared.deltaMS);

    constructor(settings?: Settings<MergeGridConfig>, context?: ComponentContext) {
        super('MergeGrid', DEFAULTS, settings, context);
        this.addChild(this.back, this.tray, this.cells, this.layer, this.sparks);
        this.sparks.eventMode = 'none';
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => (this.press = this.toLocal(e.global)));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onDrag(e));
        this.on('pointerup', () => (this.press = null));
        this.on('pointerupoutside', () => (this.press = null));
        this.onCommand('setTiles', (tiles) => this.place(tiles));
        this.onCommand('move', (move) => this.play(move));
        this.onCommand('setSize', ({ size, tile }) => {
            this.tiles = [];
            this.configure({ size, tile });
        });
        this.onCommand('setInteractive', (on) => {
            this.swipesOn = on;
            this.press = null;
        });
        this.onCommand('nudge', (direction) => this.nudge(direction));
        this.onCommand('celebrate', () => this.celebrate());
        this.listenToKeys();
        this.addSubscription(() => this.stopTicking());
        this.render();
    }

    get layoutWidth(): number {
        return this.box.width;
    }

    get layoutHeight(): number {
        return this.box.width;
    }

    private get gap(): number {
        return this.config.gap || Math.round(this.config.tile / 10);
    }

    /** The places' square, px. */
    private get span(): number {
        const { size, tile } = this.config;
        return size * tile + (size - 1) * this.gap;
    }

    /** The board's size and where the places start: inside the tray picture's frame, or after `padding`. */
    private get box(): { width: number; x: number; y: number } {
        const { padding, inset, assets } = this.config;
        if (this.loadedTexture(assets.trayImage)) return aroundPlayArea(this.span, this.span, inset);
        return { width: this.span + padding * 2, x: padding, y: padding };
    }

    /** The middle of a place. */
    private centre(place: number): { x: number; y: number } {
        const { size, tile } = this.config;
        const { x, y } = this.box;
        const step = tile + this.gap;
        return { x: x + (place % size) * step + tile / 2, y: y + Math.floor(place / size) * step + tile / 2 };
    }

    protected render(): void {
        const { size, tile, assets } = this.config;
        const { width: w, x, y } = this.box;
        const span = this.span;
        const tray = this.loadedTexture(assets.trayImage);
        this.tray.visible = Boolean(tray);
        this.back.clear();
        if (tray) {
            this.tray.texture = tray;
            this.tray.setSize(w, w);
            this.back.roundRect(2, 7, w - 4, w - 4, 16).fill({ color: 0x000000, alpha: 0.35 });
        } else {
            this.back.roundRect(0, 0, w, w, 16).fill(assets.frame).stroke({ color: assets.frameEdge, width: 3 });
            this.back.roundRect(x - 4, y - 4, span + 8, span + 8, 10).fill(assets.floor);
        }
        this.hitArea = new Rectangle(0, 0, w, w);
        this.cells.removeChildren().forEach((c) => c.destroy());
        const cellPicture = this.loadedTexture(assets.cellImage);
        const wells = new Graphics();
        this.cells.addChild(wells);
        for (let p = 0; p < size * size; p++) {
            const c = this.centre(p);
            if (cellPicture) {
                const s = new Sprite(cellPicture);
                s.anchor.set(0.5);
                s.setSize(tile, tile);
                s.position.set(c.x, c.y);
                this.cells.addChild(s);
            } else {
                wells.roundRect(c.x - tile / 2, c.y - tile / 2, tile, tile, tile * 0.16).fill(assets.cell).stroke({ color: assets.cellEdge, width: 1.5 });
            }
        }
        this.finish();
        for (const view of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        if (this.tiles.length) this.place(this.tiles);
    }

    // ---------------------------------------------------------------- pieces

    private makeView(level: number): Container {
        const { tile, piece, assets } = this.config;
        const view = new Container({ label: `piece-${level}` });
        const d = tile * piece;
        const shadow = new Graphics().ellipse(0, d * 0.42, d * 0.4, d * 0.1).fill({ color: 0x000000, alpha: 0.35 });
        view.addChild(shadow);
        const picture = this.loadedTexture(assets.pieces[level - 1]);
        if (picture) {
            const s = new Sprite(picture);
            s.anchor.set(0.5);
            fitInside(s, d, d);
            view.addChild(s);
            return view;
        }
        const color = assets.colors[(level - 1) % assets.colors.length] ?? 0xc9a24b;
        const disc = new Graphics()
            .circle(0, 0, d / 2)
            .fill(color)
            .stroke({ color: 0x000000, alpha: 0.35, width: 2 })
            .ellipse(-d * 0.12, -d * 0.18, d * 0.24, d * 0.14)
            .fill({ color: 0xffffff, alpha: 0.35 });
        const label = this.make(Label, { texts: { text: String(level) }, size: Math.round(d * 0.4), weight: '800', color: textOn(color, assets.text), font: 'serif', anchorX: 0.5, anchorY: 0.5 });
        view.addChild(disc, label);
        return view;
    }

    private viewFor(tile: MergeTile): Container {
        const view = this.makeView(tile.level);
        this.layer.addChild(view);
        this.views.set(tile.id, view);
        return view;
    }

    /** All pieces at once (no motion). */
    private place(tiles: MergeTile[]): void {
        this.finish();
        this.tiles = tiles.map(({ id, level, place }) => ({ id, level, place }));
        for (const view of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        for (const tile of this.tiles) {
            const view = this.viewFor(tile);
            const c = this.centre(tile.place);
            view.position.set(c.x, c.y);
        }
    }

    /** One swipe: slides, merges (the two slide in, the new one pops), vanished pairs, new pieces, points. */
    private play(move: MergeMove): void {
        this.finish();
        const { slideMs, popMs } = this.config;
        const kept = new Set<number>();
        const slideTo = (id: number, place: number, remove: boolean) => {
            const view = this.views.get(id);
            if (!view) return;
            const c = this.centre(place);
            this.motion(view, { x: c.x, y: c.y, scale: 1, alpha: 1 }, 0, slideMs, ease.outQuad, remove);
            if (remove) this.views.delete(id);
        };
        for (const tile of move.tiles) {
            if (tile.from) for (const id of tile.from) slideTo(id, tile.place, true);
            else if (this.views.has(tile.id)) {
                slideTo(tile.id, tile.place, false);
                kept.add(tile.id);
                continue;
            }
            const view = this.viewFor(tile);
            const c = this.centre(tile.place);
            view.position.set(c.x, c.y);
            view.scale.set(0);
            this.motion(view, { x: c.x, y: c.y, scale: 1, alpha: 1 }, slideMs, popMs, tile.from ? ease.outBack : ease.outQuad, false);
            kept.add(tile.id);
        }
        for (const gone of move.vanished ?? []) {
            for (const id of gone.ids) {
                const view = this.views.get(id);
                if (!view) continue;
                const c = this.centre(gone.place);
                this.motion(view, { x: c.x, y: c.y, scale: 1, alpha: 1 }, 0, slideMs, ease.outQuad, false);
                this.motion(view, { x: c.x, y: c.y, scale: 1.6, alpha: 0 }, slideMs, popMs * 1.6, ease.outQuad, true);
                this.views.delete(id);
            }
        }
        for (const [id, view] of this.views) {
            if (kept.has(id)) continue;
            view.destroy({ children: true });
            this.views.delete(id);
        }
        this.tiles = move.tiles.map(({ id, level, place }) => ({ id, level, place }));
        for (const label of move.labels ?? []) {
            const c = this.centre(label.place);
            void floatText(this.sparks, label.text, c.x, c.y - this.config.tile * 0.2, { size: Math.round(this.config.tile * 0.3), rise: this.config.tile * 0.6, duration: 700 });
        }
    }

    // ---------------------------------------------------------------- motion

    /** Moves `view` to `to` (after `delay` ms, for `ms`); a later motion of the same view starts from where this one ends. */
    private motion(view: Container, to: Pose, delay: number, ms: number, easing: Easing, remove: boolean): void {
        const last = [...this.motions].reverse().find((m) => m.view === view);
        const from = last ? { ...last.to } : { x: view.x, y: view.y, scale: view.scale.x, alpha: view.alpha };
        this.motions.push({ view, from, to, delay: last ? Math.max(delay, last.delay + last.ms) : delay, ms, time: 0, easing, remove });
        if (!this.ticking) {
            this.ticking = true;
            Ticker.shared.add(this.tick);
        }
    }

    private animate(dt: number): void {
        const done: Motion[] = [];
        for (const m of this.motions) {
            m.time += dt;
            if (m.view.destroyed) {
                done.push(m);
                continue;
            }
            if (m.time < m.delay) continue;
            const t = Math.min(1, (m.time - m.delay) / Math.max(1, m.ms));
            this.pose(m.view, m.from, m.to, m.easing(t));
            if (t >= 1) done.push(m);
        }
        for (const m of done) this.end(m);
        if (!this.motions.length) this.stopTicking();
    }

    private pose(view: Container, from: Pose, to: Pose, k: number): void {
        view.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
        view.scale.set(from.scale + (to.scale - from.scale) * k);
        view.alpha = from.alpha + (to.alpha - from.alpha) * k;
    }

    private end(m: Motion): void {
        this.motions = this.motions.filter((x) => x !== m);
        if (m.view.destroyed) return;
        this.pose(m.view, m.from, m.to, 1);
        if (m.remove && !this.motions.some((x) => x.view === m.view)) m.view.destroy({ children: true });
    }

    /** Ends every running motion at once (a new swipe came before the last one finished). */
    private finish(): void {
        const all = this.motions;
        this.motions = [];
        for (const m of all) {
            if (m.view.destroyed) continue;
            this.pose(m.view, m.from, m.to, 1);
            if (m.remove) m.view.destroy({ children: true });
        }
        this.stopTicking();
    }

    private stopTicking(): void {
        if (!this.ticking) return;
        this.ticking = false;
        Ticker.shared.remove(this.tick);
    }

    private nudge(direction: SwipeDirection): void {
        this.finish();
        const shift = this.config.tile * 0.08;
        for (const tile of this.tiles) {
            const view = this.views.get(tile.id);
            if (!view) continue;
            const c = this.centre(tile.place);
            const out = { x: c.x + STEP[direction].x * shift, y: c.y + STEP[direction].y * shift, scale: 1, alpha: 1 };
            this.motion(view, out, 0, 70, ease.outQuad, false);
            this.motion(view, { x: c.x, y: c.y, scale: 1, alpha: 1 }, 70, 120, ease.inOutQuad, false);
        }
    }

    private celebrate(): void {
        this.finish();
        const lift = this.config.tile * 0.14;
        this.tiles.forEach((tile, k) => {
            const view = this.views.get(tile.id);
            if (!view) return;
            const c = this.centre(tile.place);
            this.motion(view, { x: c.x, y: c.y - lift, scale: 1.08, alpha: 1 }, k * 30, 150, ease.outQuad, false);
            this.motion(view, { x: c.x, y: c.y, scale: 1, alpha: 1 }, 0, 200, ease.inQuad, false);
        });
    }

    // ---------------------------------------------------------------- input

    /** A finger that has moved far enough is one swipe (until it is lifted). */
    private onDrag(e: FederatedPointerEvent): void {
        if (!this.press || !this.swipesOn) return;
        const p = this.toLocal(e.global);
        const dx = p.x - this.press.x;
        const dy = p.y - this.press.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < this.config.swipe) return;
        this.press = null;
        this.notify('swipe', Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    }

    /** On a scene and not hidden (it and every parent visible). */
    private onScreen(): boolean {
        if (this.destroyed || !this.parent) return false;
        for (let c: Container | null = this; c; c = c.parent) if (!c.visible) return false;
        return true;
    }

    /** Arrow keys (and W A S D) swipe too, while the grid is on screen. */
    private listenToKeys(): void {
        if (typeof window === 'undefined') return;
        const onKey = (e: KeyboardEvent) => {
            const direction = KEYS[e.key];
            if (!direction || !this.swipesOn || !this.onScreen() || e.repeat) return;
            e.preventDefault();
            this.notify('swipe', direction);
        };
        window.addEventListener('keydown', onKey);
        this.addSubscription(() => window.removeEventListener('keydown', onKey));
    }
}
