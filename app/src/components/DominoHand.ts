import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings, type TweenHandle } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { drawDomino, type DominoLook } from './base/dominoTile';

/** A tile in the hand: its id and its two numbers (`a` on top). */
export interface DominoInHand {
    id: string;
    a: number;
    b: number;
    /** Only its back is seen: the numbers are made up. */
    hidden?: boolean;
}

export interface DominoHandConfig {
    maxWidth: number;
    /** Rows the tiles may take (they shrink when they need more). */
    rows: number;
    /** The long side of a tile, px. */
    tile: number;
    gap: number;
    assets: {
        face: number;
        edge: number;
        pip: number;
        divider: number;
        /** The ring round a playable tile and the chosen one. */
        glow: number;
        faceImage: string | null;
    };
}

export interface DominoHandCommands {
    setTiles: DominoInHand[];
    /** Tiles that can be played now (lifted, ringed); the others dim. null = no marks (not your turn). */
    setPlayable: string[] | null;
    /** The chosen tile (lifted higher), or none. */
    setSelected: string | null;
    setInteractive: boolean;
}

export interface DominoHandOutput {
    tap: string;
}

const DEFAULTS: DominoHandConfig = {
    maxWidth: 370,
    rows: 2,
    tile: 52,
    gap: 6,
    assets: { face: 0xf6efdc, edge: 0x9c8a66, pip: 0x1b1b1b, divider: 0x9c8a66, glow: 0xf0c96e, faceImage: null },
};

const LIFT = 6;

/**
 * The player's dominoes standing upright in one or two centred rows. Playable tiles are lifted and ringed,
 * the others dim; the chosen one stands higher. New tiles pop in, played ones go. Taps give the tile's id.
 * Origin = top-left.
 */
export class DominoHand extends Component<DominoHandConfig, DominoHandCommands, DominoHandOutput> {
    private readonly layer = new Container({ label: 'tiles' });
    /** The way of each tile to its place: a new one takes over from the one before. */
    private readonly moves = new Map<Container, TweenHandle>();
    private views = new Map<string, Container>();
    private tiles: DominoInHand[] = [];
    private playable: string[] | null = null;
    private selected: string | null = null;
    private boxes = new Map<string, Rectangle>();
    private tapsOn = true;
    private long = 0;

    constructor(settings?: Settings<DominoHandConfig>, context?: ComponentContext) {
        super('DominoHand', DEFAULTS, settings, context);
        this.addChild(this.layer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setTiles', (tiles) => this.show(tiles, true));
        this.onCommand('setPlayable', (ids) => {
            this.playable = ids ? [...ids] : null;
            this.arrange(true);
        });
        this.onCommand('setSelected', (id) => {
            this.selected = id;
            this.arrange(true);
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.maxWidth;
    }

    get layoutHeight(): number {
        const { rows, tile, gap } = this.config;
        return rows * (tile + gap) + LIFT * 2;
    }

    private get look(): DominoLook {
        const a = this.config.assets;
        return { face: a.face, edge: a.edge, pip: a.pip, divider: a.divider, faceImage: this.loadedTexture(a.faceImage) };
    }

    protected render(): void {
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        for (const move of this.moves.values()) move.stop();
        this.moves.clear();
        for (const view of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        this.long = 0;
        this.show(this.tiles, false);
    }

    /** The tile size that fits every tile in the rows. */
    private fitLong(count: number): number {
        const { maxWidth, rows, tile, gap } = this.config;
        let long = tile;
        while (long > 20 && Math.ceil(count / Math.max(1, Math.floor((maxWidth + gap) / (long / 2 + gap)))) > rows) long *= 0.92;
        return long;
    }

    private show(tiles: DominoInHand[], animate: boolean): void {
        this.tiles = tiles.map((t) => ({ ...t }));
        const long = this.fitLong(this.tiles.length);
        const look = this.look;
        const resized = Math.abs(long - this.long) > 0.01;
        this.long = long;
        const keep = new Set(this.tiles.map((t) => t.id));
        for (const [id, view] of this.views) {
            if (keep.has(id)) continue;
            this.views.delete(id);
            this.moves.get(view)?.stop();
            this.moves.delete(view);
            view.destroy({ children: true });
        }
        for (const t of this.tiles) {
            let view = this.views.get(t.id);
            if (!view || resized) {
                if (!view) {
                    view = new Container({ label: animate ? 'new' : 'tile' });
                    this.layer.addChild(view);
                    this.views.set(t.id, view);
                }
                drawDomino(view, t.a, t.b, long, true, look, t.hidden);
            }
        }
        this.arrange(animate);
    }

    /** Places the tiles in centred rows, lifts the playable and the chosen ones, rings them. */
    private arrange(animate: boolean): void {
        const { maxWidth, gap, assets } = this.config;
        const long = this.long || this.config.tile;
        const short = long / 2;
        const perRow = Math.max(1, Math.floor((maxWidth + gap) / (short + gap)));
        const rowsUsed = Math.max(1, Math.ceil(this.tiles.length / perRow));
        this.boxes.clear();
        this.tiles.forEach((t, i) => {
            const view = this.views.get(t.id);
            if (!view) return;
            const row = Math.floor(i / perRow);
            const inRow = Math.min(perRow, this.tiles.length - row * perRow);
            const rowWidth = inRow * short + (inRow - 1) * gap;
            const x = (maxWidth - rowWidth) / 2 + (i % perRow) * (short + gap) + short / 2;
            const baseY = LIFT * 2 + row * (long + gap) + long / 2 + (this.config.rows - rowsUsed) * (long + gap) * 0.5;
            const can = !t.hidden && (this.playable?.includes(t.id) ?? false);
            const chosen = this.selected === t.id;
            const y = baseY - (chosen ? LIFT * 2 : can ? LIFT : 0);
            const alpha = this.playable && !can && !t.hidden ? 0.5 : 1;
            view.getChildByLabel('ring')?.destroy();
            if (can || chosen) {
                // it belongs to the tile and goes wherever the tile goes
                view.addChild(new Graphics({ label: 'ring' })).roundRect(-short / 2 - 3, -long / 2 - 3, short + 6, long + 6, 6)
                    .stroke({ color: assets.glow, width: chosen ? 3 : 2, alpha: chosen ? 1 : 0.8 });
            }
            this.moves.get(view)?.stop();
            if (view.label === 'new') {
                // a new tile rises into its place
                view.label = 'tile';
                view.position.set(x, y + 14);
                view.alpha = 0;
                this.moves.set(view, tween(view, { y, alpha }, 220, ease.outQuad));
            } else if (animate) this.moves.set(view, tween(view, { x, y, alpha }, 160, ease.outQuad));
            else {
                view.position.set(x, y);
                view.alpha = alpha;
            }
            const box = new Rectangle(x - short / 2, y - long / 2, short, long);
            this.boxes.set(t.id, box);
        });
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        for (const [id, box] of this.boxes) {
            if (p.x >= box.x - 2 && p.x <= box.x + box.width + 2 && p.y >= box.y - 4 && p.y <= box.y + box.height + 4) {
                this.notify('tap', id);
                return;
            }
        }
    }
}
