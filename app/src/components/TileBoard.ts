import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { ease, shake, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A tile on the board: grid place in half tiles (x, y), layer z, and the picture on it. */
export interface BoardTile {
    id: string;
    x: number;
    y: number;
    z: number;
    face: string;
}

export interface TileBoardConfig {
    /** Size of a tile's face, px. */
    tileWidth: number;
    tileHeight: number;
    /** The tile's side, drawn below and to the right of the face, px. */
    thickness: number;
    /** Every layer is shifted this much up and to the left, px (so the stack looks 3D). */
    lift: number;
    /** Size of the layout: half tiles across / down and layers (the game takes it from its layout). */
    columns: number;
    rows: number;
    layers: number;
    /** The face picture inside the tile, as a part of the face (0 … 1). */
    faceScale: number;
    /** Tiles that can't be taken now are a bit darker. */
    dimBlocked: boolean;
    assets: {
        /** The empty tile (face + side) as a picture; null = drawn. */
        tile: string | null;
        /** Face code → picture alias. */
        faces: Record<string, string>;
        /** Drawn look without a picture. */
        tileColor: number;
        sideColor: number;
        /** The chosen tile and the hinted pair. */
        selection: number;
        hint: number;
        /** Tint of blocked tiles (with `dimBlocked`). */
        blocked: number;
    };
}

export interface TileBoardCommands {
    /** Put all tiles (no animation). */
    setTiles: BoardTile[];
    /** Take tiles away (they rise and fade). */
    remove: string[];
    /** Put tiles back (they fade in). */
    add: BoardTile[];
    /** New pictures on tiles that stay in place (they flip). */
    setFaces: BoardTile[];
    /** The chosen tile, or none. */
    setSelected: string | null;
    /** Tiles that pulse (a hint). */
    setHint: string[];
    /** The tiles that can be taken now (the others are dimmed when `dimBlocked`). */
    setFree: string[];
    /** Shake a tile (it can't be taken). */
    shake: string;
}

export interface TileBoardOutput {
    /** A tile was tapped (the top one under the finger). */
    tap: string;
}

interface TileView {
    tile: BoardTile;
    view: Container;
    shadow: Graphics;
    base: Sprite;
    drawn: Graphics;
    face: Sprite;
    mark: Graphics;
}

const REMOVE_MS = 260;
const FLIP_MS = 140;

const DEFAULTS: TileBoardConfig = {
    tileWidth: 46,
    tileHeight: 62,
    thickness: 7,
    lift: 6,
    columns: 16,
    rows: 16,
    layers: 5,
    faceScale: 0.86,
    dimBlocked: true,
    assets: { tile: null, faces: {}, tileColor: 0xf7f0dc, sideColor: 0x2f7a55, selection: 0xf5c542, hint: 0x4fd06b, blocked: 0xd8d0bf },
};

/**
 * Tiles stacked in layers (mahjong solitaire): each tile has a face picture, sits on a grid of half tiles and
 * covers the tiles under it; higher layers are drawn shifted up-left over the sides of the lower ones.
 * Shows the chosen tile, a pulsing hint, dimmed blocked tiles; taps report the top tile. Origin = top-left.
 */
export class TileBoard extends Component<TileBoardConfig, TileBoardCommands, TileBoardOutput> {
    private readonly layer = new Container({ label: 'tiles' });
    private readonly views = new Map<string, TileView>();
    private selected: string | null = null;
    private hinted: string[] = [];
    private free: Set<string> | null = null;
    private pulsing = false;

    constructor(settings?: Settings<TileBoardConfig>, context?: ComponentContext) {
        super('TileBoard', DEFAULTS, settings, context);
        this.addChild(this.layer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setTiles', (tiles) => this.setTiles(tiles));
        this.onCommand('remove', (ids) => this.removeTiles(ids));
        this.onCommand('add', (tiles) => this.addTiles(tiles));
        this.onCommand('setFaces', (tiles) => this.flipFaces(tiles));
        this.onCommand('setSelected', (id) => {
            this.selected = id;
            this.drawMarks();
        });
        this.onCommand('setHint', (ids) => {
            this.hinted = [...ids];
            this.drawMarks();
        });
        this.onCommand('setFree', (ids) => {
            this.free = new Set(ids);
            this.drawMarks();
        });
        this.onCommand('shake', (id) => {
            const v = this.views.get(id);
            if (v) void shake(v.view, { intensity: this.config.tileWidth * 0.08, duration: 300 });
        });
        this.render();
    }

    get layoutWidth(): number {
        const c = this.config;
        return (c.columns / 2) * c.tileWidth + c.thickness + (c.layers - 1) * c.lift;
    }

    get layoutHeight(): number {
        const c = this.config;
        return (c.rows / 2) * c.tileHeight + c.thickness + (c.layers - 1) * c.lift;
    }

    /** Top-left of a tile's face on the board. */
    tileOrigin(tile: { x: number; y: number; z: number }): { x: number; y: number } {
        const c = this.config;
        const up = (c.layers - 1 - tile.z) * c.lift;
        return { x: (tile.x / 2) * c.tileWidth + up, y: (tile.y / 2) * c.tileHeight + up };
    }

    /** The tiles on the board now (ids). */
    get tileIds(): string[] {
        return [...this.views.keys()];
    }

    // ---------------------------------------------------------------- tiles

    private setTiles(tiles: BoardTile[]): void {
        for (const v of this.views.values()) v.view.destroy({ children: true });
        this.views.clear();
        this.selected = null;
        this.hinted = [];
        this.free = null;
        for (const tile of tiles) this.makeTile(tile);
        this.sortTiles();
        this.drawMarks();
    }

    private makeTile(tile: BoardTile): TileView {
        const view = new Container({ label: `tile:${tile.id}` });
        const shadow = new Graphics();
        const base = new Sprite();
        const drawn = new Graphics();
        const face = new Sprite();
        face.anchor.set(0.5);
        const mark = new Graphics();
        view.addChild(shadow, drawn, base, face, mark);
        this.layer.addChild(view);
        const entry: TileView = { tile: { ...tile }, view, shadow, base, drawn, face, mark };
        this.views.set(tile.id, entry);
        this.shapeTile(entry);
        return entry;
    }

    /** Size, place and pictures of one tile (pivot in the face's centre, so it can scale and flip in place). */
    private shapeTile(v: TileView): void {
        const c = this.config;
        const { tileWidth: w, tileHeight: h, thickness: t } = c;
        const o = this.tileOrigin(v.tile);
        v.view.pivot.set(w / 2, h / 2);
        v.view.position.set(o.x + w / 2, o.y + h / 2);
        // a soft shadow down-right: shows on the layer below at the edge of a stack
        const r = w * 0.12;
        v.shadow.clear();
        for (const [grow, alpha] of [[c.lift * 0.9, 0.12], [c.lift * 0.5, 0.16]] as const) v.shadow.roundRect(t * 0.4, t * 0.4, w + t * 0.6 + grow, h + t * 0.6 + grow, r + grow).fill({ color: 0x000000, alpha });
        const texture = c.assets.tile ? this.context.assets.texture(c.assets.tile) : null;
        v.base.visible = Boolean(texture);
        if (texture) {
            v.base.texture = texture;
            v.base.setSize(w + t, h + t);
        }
        v.drawn.clear();
        if (!texture) {
            v.drawn.roundRect(t * 0.5, t * 0.5, w + t * 0.5, h + t * 0.5, r).fill(c.assets.sideColor);
            v.drawn.roundRect(0, 0, w, h, r).fill(c.assets.tileColor).stroke({ color: 0x8a7a5a, width: 1 });
        }
        this.setFace(v, v.tile.face);
    }

    private setFace(v: TileView, face: string): void {
        const c = this.config;
        v.tile.face = face;
        const alias = c.assets.faces[face];
        const texture = alias ? this.context.assets.texture(alias) : null;
        v.face.visible = Boolean(texture);
        if (!texture) return;
        v.face.texture = texture;
        const box = { w: c.tileWidth * c.faceScale, h: c.tileHeight * c.faceScale };
        const k = Math.min(box.w / texture.width, box.h / texture.height);
        v.face.setSize(texture.width * k, texture.height * k);
        v.face.position.set(c.tileWidth / 2, c.tileHeight / 2);
    }

    /** Lower layers first; on a layer top rows first, then left to right (each tile covers its neighbour's side). */
    private sortTiles(): void {
        const order = [...this.views.values()].sort((a, b) => a.tile.z - b.tile.z || a.tile.y - b.tile.y || a.tile.x - b.tile.x);
        order.forEach((v, i) => this.layer.setChildIndex(v.view, i));
    }

    private removeTiles(ids: string[]): void {
        for (const id of ids) {
            const v = this.views.get(id);
            if (!v) continue;
            this.views.delete(id);
            if (this.selected === id) this.selected = null;
            v.view.eventMode = 'none';
            this.layer.addChild(v.view); // on top while it leaves
            void tween(v.view.scale, { x: 1.18, y: 1.18 }, REMOVE_MS, ease.outQuad).done;
            void tween(v.view, { alpha: 0, y: v.view.y - this.config.tileHeight * 0.25 }, REMOVE_MS, ease.inQuad).done.then(() => v.view.destroy({ children: true }));
        }
        this.hinted = this.hinted.filter((id) => this.views.has(id));
        this.drawMarks();
    }

    private addTiles(tiles: BoardTile[]): void {
        for (const tile of tiles) {
            if (this.views.has(tile.id)) continue;
            const v = this.makeTile(tile);
            v.view.alpha = 0;
            void tween(v.view, { alpha: 1 }, REMOVE_MS, ease.outQuad).done;
        }
        this.sortTiles();
        this.drawMarks();
    }

    private flipFaces(tiles: BoardTile[]): void {
        for (const tile of tiles) {
            const v = this.views.get(tile.id);
            if (!v || v.tile.face === tile.face) continue;
            const scale = v.view.scale;
            void tween(scale, { x: 0 }, FLIP_MS, ease.inQuad).done.then(() => {
                if (v.view.destroyed) return;
                this.setFace(v, tile.face);
                void tween(scale, { x: 1 }, FLIP_MS, ease.outQuad).done;
            });
        }
        this.hinted = [];
        this.drawMarks();
    }

    // ---------------------------------------------------------------- marks

    private drawMarks(): void {
        const c = this.config;
        const r = c.tileWidth * 0.12;
        for (const [id, v] of this.views) {
            const blocked = c.dimBlocked && this.free !== null && !this.free.has(id);
            const tint = id === this.selected ? 0xfff2b8 : blocked ? c.assets.blocked : 0xffffff;
            v.base.tint = tint;
            v.drawn.tint = tint;
            v.face.tint = blocked && id !== this.selected ? c.assets.blocked : 0xffffff;
            const g = v.mark.clear();
            const color = id === this.selected ? c.assets.selection : this.hinted.includes(id) ? c.assets.hint : null;
            if (color !== null) {
                g.roundRect(0, 0, c.tileWidth, c.tileHeight, r).fill({ color, alpha: 0.16 }).stroke({ color, width: Math.max(2, c.tileWidth * 0.07) });
            }
            v.mark.alpha = 1;
        }
        if (this.hinted.length) this.pulse();
    }

    /** The hinted tiles fade in and out while there is a hint. */
    private pulse(): void {
        if (this.pulsing || this.destroyed) return;
        this.pulsing = true;
        const state = { t: 0 };
        const loop = async () => {
            while (this.hinted.length && !this.destroyed) {
                await tween(state, { t: 1 }, 1040, ease.linear, () => {
                    const alpha = 0.55 + 0.45 * Math.cos(state.t * Math.PI * 2);
                    for (const id of this.hinted) {
                        const v = this.views.get(id);
                        if (v && !v.mark.destroyed) v.mark.alpha = alpha;
                    }
                }).done;
                state.t = 0;
            }
            this.pulsing = false;
            for (const v of this.views.values()) if (!v.mark.destroyed) v.mark.alpha = 1;
        };
        void loop();
    }

    // ---------------------------------------------------------------- input

    private onTap(e: FederatedPointerEvent): void {
        const p = this.toLocal(e.global);
        const c = this.config;
        const top = [...this.views.values()]
            .filter((v) => {
                const o = this.tileOrigin(v.tile);
                return p.x >= o.x && p.x <= o.x + c.tileWidth + c.thickness && p.y >= o.y && p.y <= o.y + c.tileHeight + c.thickness;
            })
            .sort((a, b) => b.tile.z - a.tile.z || b.tile.y - a.tile.y || b.tile.x - a.tile.x)[0];
        if (top) this.notify('tap', top.tile.id);
    }

    protected render(): void {
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        for (const v of this.views.values()) this.shapeTile(v);
        this.drawMarks();
    }
}
