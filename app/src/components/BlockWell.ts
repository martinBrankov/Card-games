import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type WellDir = 'left' | 'right' | 'down';

export interface BlockWellConfig {
    cols: number;
    rows: number;
    /** Px a square. */
    cell: number;
    /** The side panel with the next piece, px wide (0 = none). */
    panel: number;
    gap: number;
    /** A finger that moved less than this, px, tapped. */
    tapSlop: number;
    texts: {
        next: string;
    };
    assets: {
        fallingBlocksGemImage: string | null;
        well: number;
        wellEdge: number;
        grid: number;
        ghost: number;
        flash: number;
        over: number;
        text: number;
        /** The squares' colours by colour index. */
        colours: number[];
    };
}

export interface BlockWellCommands {
    /** The locked squares, row by row: 0 empty, else a colour index + 1. */
    setBoard: number[];
    /** The falling piece's squares (x, y in squares; above the top is hidden), its colour and where it would land. */
    setPiece: { cells: [number, number][]; colour: number; ghost: [number, number][] } | null;
    /** The next piece (its squares from 0, 0) for the side panel. */
    setNext: { cells: [number, number][]; colour: number } | null;
    /** Rows just cleared: a short flash where they were. */
    flashRows: number[];
    /** The well greys out (game over). */
    setOver: boolean;
    setInteractive: boolean;
}

export interface BlockWellOutput {
    /** A tap on the well. */
    tap: void;
    /** One square's worth of finger slide left or right, or a quick slide down. */
    slide: WellDir;
}

const DEFAULTS: BlockWellConfig = {
    cols: 9,
    rows: 16,
    cell: 26,
    panel: 96,
    gap: 10,
    tapSlop: 8,
    texts: { next: 'СЛЕДВАЩО' },
    assets: {
        fallingBlocksGemImage: null,
        well: 0x0d1117,
        wellEdge: 0xc9a24b,
        grid: 0x1c2530,
        ghost: 0xffffff,
        flash: 0xfff3c4,
        over: 0x000000,
        text: 0xe8d7a8,
        colours: [0xe53935, 0x1e88e5, 0x00acc1, 0xfdd835, 0x8e24aa, 0x43a047, 0xfb8c00, 0xf06292, 0x3949ab, 0x8d6e63, 0xc0ca33, 0x26a69a],
    },
};

/**
 * The well of a falling-blocks game (Падащи блокчета): locked squares as small gems, the falling piece and a
 * faint ghost where it would land, a side panel with the next piece. A tap on the well, a slide sideways (one
 * report a square) or a quick slide down are reported; the game decides. Origin = top-left.
 */
export class BlockWell extends Component<BlockWellConfig, BlockWellCommands, BlockWellOutput> {
    private readonly back = new Graphics();
    private readonly squares = new Graphics();
    private readonly pieceLayer = new Graphics();
    private readonly flash = new Graphics();
    private readonly shade = new Graphics();
    private readonly panelLayer = new Container({ label: 'next' });
    private readonly nextLayer = new Graphics();
    private board: number[] = [];
    private piece: BlockWellCommands['setPiece'] = null;
    private next: BlockWellCommands['setNext'] = null;
    private over = false;
    private tapsOn = true;
    private finger: { x: number; y: number; at: number; startX: number; startY: number; slid: boolean } | null = null;

    constructor(settings?: Settings<BlockWellConfig>, context?: ComponentContext) {
        super('BlockWell', DEFAULTS, settings, context);
        this.addChild(this.back, this.squares, this.pieceLayer, this.flash, this.shade, this.panelLayer);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.onUp(e));
        this.onCommand('setBoard', (board) => {
            this.board = [...board];
            this.drawSquares();
        });
        this.onCommand('setPiece', (piece) => {
            this.piece = piece;
            this.drawPiece();
        });
        this.onCommand('setNext', (next) => {
            this.next = next;
            this.drawNext();
        });
        this.onCommand('flashRows', (rows) => this.flashRows(rows));
        this.onCommand('setOver', (over) => {
            this.over = over;
            this.drawShade();
        });
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.finger = null;
        });
        this.render();
    }

    get layoutWidth(): number {
        const { cols, cell, panel, gap } = this.config;
        return cols * cell + 8 + (panel ? gap + panel : 0);
    }

    get layoutHeight(): number {
        return this.config.rows * this.config.cell + 8;
    }

    private get wellWidth(): number {
        return this.config.cols * this.config.cell + 8;
    }

    protected render(): void {
        const { cols, rows, cell, assets, panel, gap } = this.config;
        const g = this.back.clear();
        g.roundRect(0, 0, this.wellWidth, this.layoutHeight, 8).fill(assets.well).stroke({ color: assets.wellEdge, width: 2 });
        for (let x = 1; x < cols; x++) g.moveTo(4 + x * cell, 4).lineTo(4 + x * cell, 4 + rows * cell);
        for (let y = 1; y < rows; y++) g.moveTo(4, 4 + y * cell).lineTo(4 + cols * cell, 4 + y * cell);
        g.stroke({ color: assets.grid, width: 1 });
        for (const child of this.panelLayer.removeChildren()) if (child !== this.nextLayer) child.destroy();
        if (panel) {
            const px = this.wellWidth + gap;
            const box = new Graphics().roundRect(px, 0, panel, panel + 26, 8).fill({ color: assets.well, alpha: 0.85 }).stroke({ color: assets.wellEdge, width: 1.5 });
            const label = new Text({ text: this.config.texts.next, style: { fontFamily: 'Georgia, serif', fontSize: 12, fontWeight: 'bold', fill: assets.text } });
            label.anchor.set(0.5, 0);
            label.position.set(px + panel / 2, 6);
            this.panelLayer.addChild(box, label, this.nextLayer);
        }
        this.hitArea = new Rectangle(0, 0, this.wellWidth, this.layoutHeight);
        this.drawSquares();
        this.drawPiece();
        this.drawNext();
        this.drawShade();
    }

    /** One square as a small gem: the colour, a lighter top-left, a darker edge. */
    private gem(g: Graphics, x: number, y: number, size: number, colour: number, alpha = 1): void {
        const inset = 1;
        g.roundRect(x + inset, y + inset, size - 2 * inset, size - 2 * inset, size * 0.18).fill({ color: colour, alpha }).stroke({ color: 0x000000, width: 1, alpha: 0.35 * alpha });
        const gem = this.loadedTexture(this.config.assets.fallingBlocksGemImage);
        if (gem && alpha === 1) {
            g.texture(gem, colour, x + 1, y + 1, size - 2, size - 2);
            return;
        }
        g.roundRect(x + size * 0.18, y + size * 0.14, size * 0.4, size * 0.16, size * 0.08).fill({ color: 0xffffff, alpha: 0.35 * alpha });
    }

    private colour(k: number): number {
        const list = this.config.assets.colours;
        return list[((k % list.length) + list.length) % list.length] ?? 0xffffff;
    }

    private drawSquares(): void {
        const { cols, cell } = this.config;
        const g = this.squares.clear();
        this.board.forEach((v, i) => {
            if (!v) return;
            this.gem(g, 4 + (i % cols) * cell, 4 + Math.floor(i / cols) * cell, cell, this.colour(v - 1));
        });
    }

    private drawPiece(): void {
        const { cell, assets, rows } = this.config;
        const g = this.pieceLayer.clear();
        if (!this.piece) return;
        for (const [x, y] of this.piece.ghost) {
            if (y < 0 || y >= rows) continue;
            g.roundRect(4 + x * cell + 2, 4 + y * cell + 2, cell - 4, cell - 4, cell * 0.18).stroke({ color: assets.ghost, width: 1.5, alpha: 0.35 });
        }
        for (const [x, y] of this.piece.cells) if (y >= 0) this.gem(g, 4 + x * cell, 4 + y * cell, cell, this.colour(this.piece.colour));
    }

    private drawNext(): void {
        const { panel, gap } = this.config;
        const g = this.nextLayer.clear();
        if (!panel || !this.next) return;
        const w = Math.max(...this.next.cells.map((c) => c[0])) + 1;
        const h = Math.max(...this.next.cells.map((c) => c[1])) + 1;
        const size = Math.min(18, (panel - 16) / Math.max(w, h, 3));
        const ox = this.wellWidth + gap + (panel - w * size) / 2;
        const oy = 26 + (panel - h * size) / 2;
        for (const [x, y] of this.next.cells) this.gem(g, ox + x * size, oy + y * size, size, this.colour(this.next.colour));
    }

    private drawShade(): void {
        const { assets } = this.config;
        this.shade.clear();
        if (this.over) this.shade.roundRect(0, 0, this.wellWidth, this.layoutHeight, 8).fill({ color: assets.over, alpha: 0.5 });
    }

    private flashRows(rows: number[]): void {
        const { cols, cell, assets } = this.config;
        const g = this.flash.clear();
        // a light where the full rows were, fading
        for (const row of rows) g.rect(4, 4 + row * cell, cols * cell, cell).fill({ color: assets.flash, alpha: 0.75 });
        this.flash.alpha = 1;
        void tween(this.flash, { alpha: 0 }, 260, ease.outQuad);
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        this.finger = { x: p.x, y: p.y, at: performance.now(), startX: p.x, startY: p.y, slid: false };
    }

    /** Every square's width of sideways slide is one move. */
    private onMove(e: FederatedPointerEvent): void {
        const f = this.finger;
        if (!f) return;
        const p = this.toLocal(e.global);
        const step = this.config.cell * 0.9;
        while (p.x - f.x >= step) {
            f.x += step;
            f.slid = true;
            this.notify('slide', 'right');
        }
        while (f.x - p.x >= step) {
            f.x -= step;
            f.slid = true;
            this.notify('slide', 'left');
        }
    }

    private onUp(e: FederatedPointerEvent): void {
        const f = this.finger;
        this.finger = null;
        if (!f || !this.tapsOn) return;
        const p = this.toLocal(e.global);
        const dx = p.x - f.startX;
        const dy = p.y - f.startY;
        const ms = performance.now() - f.at;
        if (!f.slid && dy > this.config.cell * 2 && dy > Math.abs(dx) * 1.5 && ms < 600) {
            this.notify('slide', 'down');
            return;
        }
        if (!f.slid && Math.hypot(dx, dy) < this.config.tapSlop) this.notify('tap');
    }
}
