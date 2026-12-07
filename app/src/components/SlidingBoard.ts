import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, aroundPlayArea, type PictureInset } from './base/boardPicture';

export interface SlidingBoardConfig {
    /** Tiles per side (4 = the 15-puzzle). */
    size: number;
    /** Size of one place, px. */
    tile: number;
    /** Space between tiles, px. */
    gap: number;
    /** Padding inside the frame, px. */
    padding: number;
    /** Ms of one slide. */
    slideMs: number;
    /** Where the tiles lie in `assets.trayImage` (it replaces `padding`). */
    inset: PictureInset;
    assets: {
        frame: number;
        frameEdge: number;
        well: number;
        tile: number;
        tileLight: number;
        tileEdge: number;
        text: number;
        /** Tile in its right place. */
        home: number;
        /** Pictures (asset aliases; missing ones are drawn): the tray, a tile, a tile in its right place. */
        trayImage: string | null;
        tileImage: string | null;
        homeImage: string | null;
    };
}

export interface SlidingBoardCommands {
    /** The numbers in reading order, 0 = the empty place. Tiles that moved slide to their new place. */
    setTiles: number[];
    /** Whether taps are reported. */
    setInteractive: boolean;
    /** Lights every tile (the puzzle is solved). */
    celebrate: void;
    /** Another board size (a new level); the tiles come with the next `setTiles`. */
    setSize: { size: number; tile: number };
}

export interface SlidingBoardOutput {
    /** A place was tapped (row × size + col). */
    tap: number;
}

const DEFAULTS: SlidingBoardConfig = {
    size: 4,
    tile: 84,
    gap: 6,
    padding: 10,
    slideMs: 120,
    inset: NO_INSET,
    assets: {
        frame: 0x10241a,
        frameEdge: 0xc9a24b,
        well: 0x0b1a12,
        tile: 0x1d4a33,
        tileLight: 0x2f6b4a,
        tileEdge: 0xc9a24b,
        text: 0xf0c96e,
        home: 0x245a3e,
        trayImage: null,
        tileImage: null,
        homeImage: null,
    },
};

interface TileView {
    view: Container;
    face: Graphics;
    picture: Sprite;
}

/**
 * The board of a sliding puzzle („Пъзел 15“): numbered tiles in a framed well with one empty place.
 * The game gives the order; tiles that changed place slide there (each tile is a number, so it is the
 * same tile wherever it goes). Tiles in their right place are a little lighter. Taps come out as places.
 * With pictures the tray and the tiles are pictures (the numbers stay written). Origin = top-left of the frame.
 */
export class SlidingBoard extends Component<SlidingBoardConfig, SlidingBoardCommands, SlidingBoardOutput> {
    private readonly tray = new Sprite();
    private readonly back = new Graphics();
    private readonly layer = new Container({ label: 'tiles' });
    private readonly tiles = new Map<number, TileView>();
    private order: number[] = [];
    private tapsOn = true;

    constructor(settings?: Settings<SlidingBoardConfig>, context?: ComponentContext) {
        super('SlidingBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.tray, this.layer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setTiles', (order) => this.show(order));
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.onCommand('celebrate', () => this.celebrate());
        this.onCommand('setSize', ({ size, tile }) => {
            this.order = [];
            this.configure({ size, tile });
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.box.width;
    }

    /** The tiles' square, px. */
    private get span(): number {
        const { size, tile, gap } = this.config;
        return size * tile + (size - 1) * gap;
    }

    /** The board's size and where the tiles start: inside the tray picture's frame, or after `padding`. */
    private get box(): { width: number; x: number; y: number } {
        const { padding, inset, assets } = this.config;
        if (this.loadedTexture(assets.trayImage)) return aroundPlayArea(this.span, this.span, inset);
        return { width: this.span + padding * 2, x: padding, y: padding };
    }

    get layoutHeight(): number {
        return this.layoutWidth;
    }

    private placeOf(index: number): { x: number; y: number } {
        const { size, tile, gap } = this.config;
        const { x, y } = this.box;
        return { x: x + (index % size) * (tile + gap), y: y + Math.floor(index / size) * (tile + gap) };
    }

    protected render(): void {
        const { assets } = this.config;
        const { width: w, x, y } = this.box;
        const span = this.span;
        const tray = this.loadedTexture(assets.trayImage);
        this.tray.visible = Boolean(tray);
        this.back.clear();
        if (tray) {
            this.tray.texture = tray;
            this.tray.setSize(w, w);
            this.back.roundRect(2, 6, w - 4, w - 4, 14).fill({ color: 0x000000, alpha: 0.35 });
        } else {
            this.back.roundRect(0, 0, w, w, 14).fill(assets.frame).stroke({ color: assets.frameEdge, width: 3 });
            this.back.roundRect(x - 3, y - 3, span + 6, span + 6, 8).fill(assets.well);
        }
        this.hitArea = new Rectangle(x, y, span, span);
        for (const t of this.tiles.values()) t.view.destroy({ children: true });
        this.tiles.clear();
        const order = this.order;
        this.order = [];
        if (order.length) this.show(order);
    }

    private makeTile(n: number): TileView {
        const { tile, assets } = this.config;
        const view = new Container({ label: `tile-${n}` });
        const face = new Graphics();
        const picture = new Sprite();
        const label = this.make(Label, { texts: { text: String(n) }, size: Math.round(tile * 0.42), weight: '700', color: assets.text, font: 'serif', anchorX: 0.5, anchorY: 0.5 });
        label.position.set(tile / 2, tile / 2 + 1);
        view.addChild(face, picture, label);
        this.layer.addChild(view);
        return { view, face, picture };
    }

    private paint(t: TileView, home: boolean): void {
        const { tile, assets } = this.config;
        const r = tile * 0.14;
        const picture = this.loadedTexture(home ? (assets.homeImage ?? assets.tileImage) : assets.tileImage) ?? this.loadedTexture(assets.tileImage);
        t.face.clear().roundRect(picture ? 2 : 0, 3, picture ? tile - 4 : tile, tile, r).fill({ color: 0x000000, alpha: 0.45 });
        t.picture.visible = Boolean(picture);
        if (picture) {
            t.picture.texture = picture;
            t.picture.setSize(tile, tile);
            return;
        }
        t.face.roundRect(0, 0, tile, tile, r).fill(home ? assets.home : assets.tile).stroke({ color: assets.tileEdge, width: 2 });
        t.face.roundRect(4, 4, tile - 8, tile * 0.42, r * 0.8).fill({ color: assets.tileLight, alpha: 0.45 });
    }

    private show(order: number[]): void {
        const animate = this.order.length === order.length;
        this.order = [...order];
        const seen = new Set<number>();
        order.forEach((n, index) => {
            if (n === 0) return;
            seen.add(n);
            let t = this.tiles.get(n);
            const fresh = !t;
            if (!t) {
                t = this.makeTile(n);
                this.tiles.set(n, t);
            }
            this.paint(t, n === index + 1);
            const { x, y } = this.placeOf(index);
            if (animate && !fresh && (t.view.x !== x || t.view.y !== y)) void tween(t.view, { x, y }, this.config.slideMs, ease.outQuad).done;
            else t.view.position.set(x, y);
        });
        for (const [n, t] of this.tiles) {
            if (seen.has(n)) continue;
            t.view.destroy({ children: true });
            this.tiles.delete(n);
        }
    }

    private celebrate(): void {
        let k = 0;
        for (const t of this.tiles.values()) {
            const view = t.view;
            const delay = k++ * 40;
            setTimeout(() => {
                if (view.destroyed) return;
                void tween(view, { y: view.y - 8 }, 140, ease.outQuad).done.then(() => !view.destroyed && tween(view, { y: view.y + 8 }, 180, ease.inQuad));
            }, delay);
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const { size, tile, gap } = this.config;
        const { x, y } = this.box;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - x) / (tile + gap));
        const row = Math.floor((p.y - y) / (tile + gap));
        if (col < 0 || col >= size || row < 0 || row >= size) return;
        this.notify('tap', row * size + col);
    }
}
