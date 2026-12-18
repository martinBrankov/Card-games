import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { drawDomino, type DominoLook } from './base/dominoTile';

/** A tile as it lies in the line: `left` touches the tile before it, `right` the one after. */
export interface DominoPlaced {
    id: string;
    left: number;
    right: number;
}

export type DominoEnd = 'left' | 'right';

export interface DominoLineConfig {
    width: number;
    /** Rows of the snake (the tiles shrink when they need more). */
    rows: number;
    /** The long side of a tile, px. */
    tile: number;
    /** The felt's height; null = `rows` rows of `tile`. A taller felt has bigger tiles (up to `MAX_GROW` × `tile`)
     * and room for more rows. */
    height: number | null;
    gap: number;
    assets: {
        table: number;
        tableEdge: number;
        face: number;
        edge: number;
        pip: number;
        divider: number;
        /** The ring round an end that can be chosen, and round the last tile. */
        glow: number;
        /** The blank face of a tile (horizontal, no pips); missing → drawn. */
        faceImage: string | null;
    };
}

export interface DominoLineCommands {
    /** The whole line, first tile to last. New tiles pop in, the others slide to their new places. */
    setLine: DominoPlaced[];
    /** Ends to light and offer for a tap; [] = none. */
    setEnds: DominoEnd[];
    /** The tile played last (a soft ring), or none. */
    setLast: string | null;
    /** A new felt height (null = its own), e.g. to fill the room a screen leaves it. */
    setHeight: number | null;
}

export interface DominoLineOutput {
    /** A lit end was tapped. */
    end: DominoEnd;
}

const DEFAULTS: DominoLineConfig = {
    width: 360,
    rows: 4,
    tile: 40,
    height: null,
    gap: 2,
    assets: { table: 0x0c2a1c, tableEdge: 0xc9a24b, face: 0xf6efdc, edge: 0x9c8a66, pip: 0x1b1b1b, divider: 0x9c8a66, glow: 0xf0c96e, faceImage: null },
};

const MARGIN = 8;
/** A taller felt lets the tiles grow up to this many times `tile`. */
const MAX_GROW = 1.5;
const MOVE_MS = 260;

interface Spot {
    x: number;
    y: number;
    /** Drawn as (a | b) from the left / top. */
    a: number;
    b: number;
    vertical: boolean;
    long: number;
}

/**
 * The line of played dominoes on a felt, laid as a snake: left to right, the next row right to left, and so
 * on, each tile turned so the touching numbers meet; doubles lie across. When the rows are full the tiles
 * shrink. The ends to choose from are lit and tappable (`end`). Origin = top-left.
 */
export class DominoLine extends Component<DominoLineConfig, DominoLineCommands, DominoLineOutput> {
    private readonly felt = new Graphics();
    private readonly layer = new Container({ label: 'tiles' });
    private readonly glow = new Graphics();
    private views = new Map<string, { view: Container; key: string }>();
    private line: DominoPlaced[] = [];
    private ends: DominoEnd[] = [];
    private last: string | null = null;
    private spots: Spot[] = [];

    constructor(settings?: Settings<DominoLineConfig>, context?: ComponentContext) {
        super('DominoLine', DEFAULTS, settings, context);
        this.addChild(this.felt, this.layer, this.glow);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setLine', (line) => this.show(line, true));
        this.onCommand('setEnds', (ends) => {
            this.ends = [...ends];
            this.drawGlow();
        });
        this.onCommand('setLast', (last) => {
            this.last = last;
            this.drawGlow();
        });
        this.onCommand('setHeight', (height) => {
            if (height !== this.config.height) this.configure({ height });
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height ?? this.config.rows * (this.config.tile + this.config.gap * 3) + MARGIN * 2;
    }

    /** The tile size to start from: `tile`, or bigger when the felt is taller than `rows` rows of it. */
    private get startTile(): number {
        const { rows, tile, gap, height } = this.config;
        if (height === null) return tile;
        return Math.max(tile, Math.min(tile * MAX_GROW, (height - MARGIN * 2) / rows - gap * 3));
    }

    private get look(): DominoLook {
        const a = this.config.assets;
        return { face: a.face, edge: a.edge, pip: a.pip, divider: a.divider, faceImage: this.loadedTexture(a.faceImage) };
    }

    protected render(): void {
        const { assets } = this.config;
        const w = this.layoutWidth;
        const h = this.layoutHeight;
        this.felt.clear().roundRect(0, 0, w, h, 14).fill({ color: assets.table, alpha: 0.55 }).stroke({ color: assets.tableEdge, width: 1.5, alpha: 0.7 });
        this.hitArea = new Rectangle(0, 0, w, h);
        for (const { view } of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        this.show(this.line, false);
    }

    /**
     * The snake for a tile size: where every tile goes and how it is turned, or null when it needs too many
     * rows. A row turns under its last tile, so the line runs on without a jump.
     */
    private snake(line: DominoPlaced[], long: number): Spot[] | null {
        const { width, gap } = this.config;
        const rowH = long + gap * 3;
        const rows = Math.max(1, Math.floor((this.layoutHeight - MARGIN * 2) / rowH));
        const placed: { left: number; size: number; row: number; dir: 1 | -1 }[] = [];
        let dir: 1 | -1 = 1;
        let row = 0;
        let inRow = 0;
        let edge = MARGIN;
        let lastLeft = MARGIN;
        let lastRight = MARGIN;
        for (const p of line) {
            const size = p.left === p.right ? long / 2 : long;
            const over = dir === 1 ? edge + size > width - MARGIN : edge - size < MARGIN;
            if (over && inRow) {
                row++;
                inRow = 0;
                dir = dir === 1 ? -1 : 1;
                edge = dir === -1 ? lastRight : lastLeft;
            }
            const left = dir === 1 ? edge : edge - size;
            placed.push({ left, size, row, dir });
            lastLeft = left;
            lastRight = left + size;
            edge = dir === 1 ? lastRight + gap : left - gap;
            inRow++;
        }
        const count = row + 1;
        if (line.length && count > rows) return null;
        // a single row is centred
        const shift = count === 1 && placed.length ? (width - (lastRight - MARGIN)) / 2 - MARGIN : 0;
        const top = (this.layoutHeight - count * rowH) / 2 + rowH / 2;
        return placed.map((q, i) => {
            const p = line[i];
            return {
                x: q.left + q.size / 2 + shift,
                y: top + q.row * rowH,
                a: q.dir === 1 ? p.left : p.right,
                b: q.dir === 1 ? p.right : p.left,
                vertical: p.left === p.right,
                long,
            };
        });
    }

    private show(line: DominoPlaced[], animate: boolean): void {
        this.line = line.map((p) => ({ ...p }));
        let long = this.startTile;
        let spots = this.snake(this.line, long);
        while (!spots && long > 16) {
            long *= 0.9;
            spots = this.snake(this.line, long);
        }
        this.spots = spots ?? [];
        const look = this.look;
        const keep = new Set(this.line.map((p) => p.id));
        for (const [id, { view }] of this.views) {
            if (keep.has(id)) continue;
            this.views.delete(id);
            view.destroy({ children: true });
        }
        this.line.forEach((p, i) => {
            const spot = this.spots[i];
            if (!spot) return;
            const key = `${spot.a}${spot.b}${spot.vertical}${spot.long.toFixed(1)}`;
            const known = this.views.get(p.id);
            if (!known) {
                const view = new Container();
                drawDomino(view, spot.a, spot.b, spot.long, spot.vertical, look);
                view.position.set(spot.x, spot.y);
                this.layer.addChild(view);
                this.views.set(p.id, { view, key });
                if (animate) {
                    view.alpha = 0;
                    view.scale.set(1.3);
                    void tween(view, { alpha: 1 }, 160).done;
                    void tween(view.scale, { x: 1, y: 1 }, 260, ease.outBack).done;
                }
                return;
            }
            if (known.key !== key) {
                drawDomino(known.view, spot.a, spot.b, spot.long, spot.vertical, look);
                known.key = key;
            }
            if (animate) void tween(known.view, { x: spot.x, y: spot.y }, MOVE_MS, ease.outQuad).done;
            else known.view.position.set(spot.x, spot.y);
        });
        this.drawGlow();
    }

    /** The rectangle of the tile at a place of the line. */
    private box(index: number): Rectangle | null {
        const s = this.spots[index];
        if (!s) return null;
        const w = s.vertical ? s.long / 2 : s.long;
        const h = s.vertical ? s.long : s.long / 2;
        return new Rectangle(s.x - w / 2, s.y - h / 2, w, h);
    }

    private endIndex(end: DominoEnd): number {
        return end === 'left' ? 0 : this.line.length - 1;
    }

    private drawGlow(): void {
        const { assets } = this.config;
        const g = this.glow.clear();
        const lastIndex = this.line.findIndex((p) => p.id === this.last);
        const lastBox = lastIndex >= 0 ? this.box(lastIndex) : null;
        if (lastBox && !this.ends.length) g.roundRect(lastBox.x - 2, lastBox.y - 2, lastBox.width + 4, lastBox.height + 4, 5).stroke({ color: assets.glow, width: 1.5, alpha: 0.6 });
        for (const end of this.ends) {
            const b = this.box(this.endIndex(end));
            if (!b) continue;
            g.roundRect(b.x - 4, b.y - 4, b.width + 8, b.height + 8, 7).fill({ color: assets.glow, alpha: 0.25 }).stroke({ color: assets.glow, width: 3 });
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.ends.length) return;
        const p = this.toLocal(e.global);
        // the nearest lit end within reach of a finger
        let best: { end: DominoEnd; d: number } | null = null;
        for (const end of this.ends) {
            const b = this.box(this.endIndex(end));
            if (!b) continue;
            const d = Math.hypot(p.x - (b.x + b.width / 2), p.y - (b.y + b.height / 2));
            if (d < 44 && (!best || d < best.d)) best = { end, d };
        }
        if (best) this.notify('end', best.end);
    }
}
