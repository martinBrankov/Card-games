import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { pieceSprite } from './base/boardPicture';

export interface DropBoardConfig {
    columns: number;
    rows: number;
    /** Distance between holes, px. */
    cell: number;
    /** The frame round the holes, px. */
    padding: number;
    /** How long a disc takes to fall the whole height, ms. */
    dropMs: number;
    assets: {
        frame: number;
        frameEdge: number;
        /** What shows through an empty hole. */
        hole: number;
        /** Colour of the discs of player 1, 2, … */
        discs: number[];
        /** The ring round the discs of the winning line. */
        win: number;
        /** Pictures (asset aliases) of the discs of player 1, 2, …; missing ones are drawn. */
        discImages: (string | null)[];
    };
}

export interface DropBoardCommands {
    /** Every place, reading order from the top row: 0 = empty, n = a disc of player n. New discs drop in from above, gone ones fade. */
    setDiscs: number[];
    /** Places to ring (the winning line); [] = none. */
    setLine: number[];
    /** Whether taps are reported. */
    setInteractive: boolean;
}

export interface DropBoardOutput {
    /** A column was tapped. */
    tap: number;
}

const DEFAULTS: DropBoardConfig = {
    columns: 7,
    rows: 6,
    cell: 50,
    padding: 10,
    dropMs: 420,
    assets: {
        frame: 0x16306e,
        frameEdge: 0xc9a24b,
        hole: 0x081226,
        discs: [0xe0b046, 0xb8262e],
        win: 0xfff2c4,
        discImages: [],
    },
};

/** Hole and disc radius as parts of a cell. */
const HOLE = 0.4;
const DISC = 0.43;

/**
 * An upright board of columns that discs drop into (Четири в редица): a frame with round holes stands in
 * front of the discs, so a new disc falls from above the board behind the frame to its place and bounces.
 * The game gives every place; taps come out as the column. A ring lights the winning line. Origin = top-left.
 */
export class DropBoard extends Component<DropBoardConfig, DropBoardCommands, DropBoardOutput> {
    private readonly back = new Graphics();
    private readonly layer = new Container({ label: 'discs' });
    private readonly front = new Graphics();
    private readonly rims = new Graphics();
    private readonly glow = new Graphics();
    private views: (Container | null)[] = [];
    private discs: number[] = [];
    private line: number[] = [];
    private tapsOn = true;

    constructor(settings?: Settings<DropBoardConfig>, context?: ComponentContext) {
        super('DropBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.layer, this.front, this.rims, this.glow);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setDiscs', (discs) => this.show(discs));
        this.onCommand('setLine', (line) => {
            this.line = [...line];
            this.drawGlow();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.columns * this.config.cell + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.config.rows * this.config.cell + this.config.padding * 2;
    }

    /** Centre of a place. */
    private spot(index: number): { x: number; y: number } {
        const { columns, cell, padding } = this.config;
        return { x: padding + (index % columns) * cell + cell / 2, y: padding + Math.floor(index / columns) * cell + cell / 2 };
    }

    protected render(): void {
        const { columns, rows, cell, assets } = this.config;
        const w = this.layoutWidth;
        const h = this.layoutHeight;
        const r = cell * HOLE;
        this.back.clear().roundRect(3, 6, w - 6, h - 2, 16).fill({ color: 0x000000, alpha: 0.35 }).roundRect(4, 4, w - 8, h - 8, 12).fill(assets.hole);
        const f = this.front.clear().roundRect(0, 0, w, h, 16).fill(assets.frame);
        for (let i = 0; i < columns * rows; i++) {
            const { x, y } = this.spot(i);
            f.circle(x, y, r).cut();
        }
        const g = this.rims.clear();
        g.roundRect(1.5, 1.5, w - 3, h - 3, 15).stroke({ color: assets.frameEdge, width: 3 });
        g.roundRect(5, 5, w - 10, 6, 3).fill({ color: 0xffffff, alpha: 0.1 });
        for (let i = 0; i < columns * rows; i++) {
            const { x, y } = this.spot(i);
            g.circle(x, y, r).stroke({ color: 0x000000, width: 2.5, alpha: 0.45 });
            const a0 = Math.PI * 0.15;
            g.moveTo(x + Math.cos(a0) * (r + 1.5), y + Math.sin(a0) * (r + 1.5))
                .arc(x, y, r + 1.5, a0, Math.PI * 0.85)
                .stroke({ color: 0xffffff, width: 1.2, alpha: 0.22 });
        }
        this.hitArea = new Rectangle(0, -cell, w, h + cell);
        for (const v of this.views) v?.destroy({ children: true });
        this.views = [];
        const discs = this.discs;
        this.discs = [];
        this.show(discs, false);
        this.drawGlow();
    }

    /** A disc of `player`: its picture, or drawn (a coin with a sunk centre and a shine). */
    private drawDisc(view: Container, player: number): void {
        const { cell, assets } = this.config;
        const r = cell * DISC;
        for (const child of view.removeChildren()) child.destroy();
        const picture = this.loadedTexture(assets.discImages[player - 1] ?? null);
        if (picture) {
            view.addChild(pieceSprite(picture, r * 2));
            return;
        }
        const color = assets.discs[(player - 1) % Math.max(1, assets.discs.length)] ?? 0xffffff;
        const g = new Graphics();
        g.circle(0, 0, r).fill(color);
        g.circle(0, 0, r * 0.68).stroke({ color: 0x000000, width: r * 0.12, alpha: 0.22 });
        g.circle(-r * 0.3, -r * 0.34, r * 0.26).fill({ color: 0xffffff, alpha: 0.35 });
        view.addChild(g);
    }

    private show(discs: number[], animate = true): void {
        const before = this.discs;
        this.discs = [...discs];
        const { cell, rows, dropMs } = this.config;
        discs.forEach((player, i) => {
            const old = before[i] ?? 0;
            const view = this.views[i] ?? null;
            if (!player) {
                if (view) {
                    this.views[i] = null;
                    if (animate) void tween(view, { alpha: 0 }, 200).done.then(() => view.destroy({ children: true }));
                    else view.destroy({ children: true });
                }
                return;
            }
            if (view && old === player) return;
            if (view) return this.drawDisc(view, player);
            const disc = new Container();
            const { x, y } = this.spot(i);
            disc.position.set(x, y);
            this.layer.addChild(disc);
            this.views[i] = disc;
            this.drawDisc(disc, player);
            if (animate) this.drop(disc, y, Math.floor(i / this.config.columns) + 1, rows, cell, dropMs);
        });
    }

    /** Falls from above the board to `y`, faster the further it falls, and bounces once. */
    private drop(disc: Container, y: number, row: number, rows: number, cell: number, dropMs: number): void {
        disc.y = -cell / 2;
        const ms = dropMs * Math.sqrt(row / rows);
        void tween(disc, { y }, ms, ease.inQuad).done.then(() => {
            if (disc.destroyed) return;
            void tween(disc, { y: y - cell * 0.1 }, 70, ease.outQuad).done.then(() => {
                if (!disc.destroyed) void tween(disc, { y }, 70, ease.inQuad).done;
            });
        });
    }

    private drawGlow(): void {
        const { cell, assets } = this.config;
        const g = this.glow.clear();
        for (const p of this.line) {
            const { x, y } = this.spot(p);
            g.circle(x, y, cell * DISC + 1).stroke({ color: assets.win, width: 4 });
            g.circle(x, y, cell * DISC + 5).stroke({ color: assets.win, width: 2, alpha: 0.4 });
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const { columns, cell, padding } = this.config;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - padding) / cell);
        if (col < 0 || col >= columns) return;
        this.notify('tap', col);
    }
}
