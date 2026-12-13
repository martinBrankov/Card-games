import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface BlockGridConfig {
    /** Squares a side. */
    size: number;
    /** Px a square. */
    cell: number;
    trayHeight: number;
    gap: number;
    /** Pieces in the tray are this big. */
    trayScale: number;
    /** A dragged piece floats this many squares above the finger. */
    lift: number;
    assets: {
        fallingBlocksGemImage: string | null;
        board: number;
        boardEdge: number;
        empty: number;
        tray: number;
        trayEdge: number;
        preview: number;
        flash: number;
        hint: number;
        over: number;
        /** The squares' colours by colour index. */
        colours: number[];
    };
}

export interface TrayPiece {
    /** Its squares from 0, 0. */
    cells: [number, number][];
    colour: number;
}

export interface BlockGridCommands {
    /** The board's squares: 0 empty, else a colour index + 1. */
    setBoard: number[];
    /** The pieces on offer (null = used). */
    setTray: (TrayPiece | null)[];
    /** Rows and columns just cleared: a short light where they were. */
    flash: { rows: number[]; cols: number[] };
    /** Shows for a moment where a tray piece would go (its top-left square). */
    showHint: { slot: number; cell: number };
    setOver: boolean;
    setInteractive: boolean;
}

export interface BlockGridOutput {
    /** A tray piece was let go with its top-left over `cell` (−1 = off the board). */
    place: { slot: number; cell: number };
}

const DEFAULTS: BlockGridConfig = {
    size: 10,
    cell: 34,
    trayHeight: 110,
    gap: 12,
    trayScale: 0.6,
    lift: 1.6,
    assets: {
        fallingBlocksGemImage: null,
        board: 0x0d1117,
        boardEdge: 0xc9a24b,
        empty: 0x18212b,
        tray: 0x1a120c,
        trayEdge: 0x8a6a3a,
        preview: 0xffffff,
        flash: 0xfff3c4,
        hint: 0x7fe0ff,
        over: 0x000000,
        colours: [0xf2b632, 0x1e88e5, 0x43a047, 0x00acc1, 0xe53935, 0x8e24aa, 0xd81b60, 0xfb8c00, 0x26a69a, 0x3949ab, 0xc0ca33, 0x8d6e63],
    },
};

const PAD = 4;

/**
 * A block-puzzle table (Блоков пъзел): the square board and a tray of three pieces below it. A tray piece is
 * dragged onto the board (it grows to full size and floats above the finger; where it would land is previewed
 * when it fits) and reported with the square under its top-left; the game decides. Origin = top-left.
 */
export class BlockGrid extends Component<BlockGridConfig, BlockGridCommands, BlockGridOutput> {
    private readonly back = new Graphics();
    private readonly squares = new Graphics();
    private readonly preview = new Graphics();
    private readonly flashLayer = new Graphics();
    private readonly hintLayer = new Graphics();
    private readonly shade = new Graphics();
    private readonly trayLayer = new Container({ label: 'tray' });
    private board: number[] = [];
    private tray: (TrayPiece | null)[] = [];
    private views: (Container | null)[] = [];
    private drag: { slot: number; dx: number; dy: number } | null = null;
    private over = false;
    private tapsOn = true;

    constructor(settings?: Settings<BlockGridConfig>, context?: ComponentContext) {
        super('BlockGrid', DEFAULTS, settings, context);
        this.addChild(this.back, this.squares, this.preview, this.flashLayer, this.hintLayer, this.shade, this.trayLayer);
        this.eventMode = 'static';
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', () => this.onUp());
        this.on('pointerupoutside', () => this.onUp());
        this.onCommand('setBoard', (board) => {
            this.board = [...board];
            this.drawSquares();
        });
        this.onCommand('setTray', (tray) => {
            this.tray = tray.map((p) => (p ? { cells: p.cells.map((c) => [...c] as [number, number]), colour: p.colour } : null));
            this.drawTray();
        });
        this.onCommand('flash', ({ rows, cols }) => this.flash(rows, cols));
        this.onCommand('showHint', ({ slot, cell }) => this.showHint(slot, cell));
        this.onCommand('setOver', (over) => {
            this.over = over;
            this.drawShade();
        });
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.cancelDrag();
        });
        this.render();
    }

    private get boardSide(): number {
        return this.config.size * this.config.cell + PAD * 2;
    }

    get layoutWidth(): number {
        return this.boardSide;
    }

    get layoutHeight(): number {
        return this.trayTop + this.config.trayHeight;
    }

    private get trayTop(): number {
        return this.boardSide + this.config.gap;
    }

    protected render(): void {
        const { assets, trayHeight } = this.config;
        this.back.clear().roundRect(0, 0, this.boardSide, this.boardSide, 8).fill(assets.board).stroke({ color: assets.boardEdge, width: 2 });
        this.back.roundRect(0, this.trayTop, this.boardSide, trayHeight, 10).fill({ color: assets.tray, alpha: 0.75 }).stroke({ color: assets.trayEdge, width: 1.5, alpha: 0.8 });
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        this.drawSquares();
        this.drawTray();
        this.drawShade();
    }

    private colour(k: number): number {
        const list = this.config.assets.colours;
        return list[((k % list.length) + list.length) % list.length] ?? 0xffffff;
    }

    /** One square as a small gem. */
    private gem(g: Graphics, x: number, y: number, size: number, colour: number, alpha = 1): void {
        g.roundRect(x + 1, y + 1, size - 2, size - 2, size * 0.18).fill({ color: colour, alpha }).stroke({ color: 0x000000, width: 1, alpha: 0.35 * alpha });
        const gem = this.loadedTexture(this.config.assets.fallingBlocksGemImage);
        if (gem && alpha === 1) {
            g.texture(gem, colour, x + 1, y + 1, size - 2, size - 2);
            return;
        }
        g.roundRect(x + size * 0.18, y + size * 0.14, size * 0.4, size * 0.16, size * 0.08).fill({ color: 0xffffff, alpha: 0.35 * alpha });
    }

    private drawSquares(): void {
        const { size, cell, assets } = this.config;
        const g = this.squares.clear();
        for (let i = 0; i < size * size; i++) {
            const x = PAD + (i % size) * cell;
            const y = PAD + Math.floor(i / size) * cell;
            const v = this.board[i] ?? 0;
            if (v) this.gem(g, x, y, cell, this.colour(v - 1));
            else g.roundRect(x + 1.5, y + 1.5, cell - 3, cell - 3, cell * 0.16).fill(assets.empty);
        }
    }

    /** The pieces in the tray, each centred in its third. */
    private drawTray(): void {
        const { cell, trayScale, trayHeight } = this.config;
        this.cancelDrag();
        for (const child of this.trayLayer.removeChildren()) child.destroy({ children: true });
        this.views = this.tray.map((piece, slot) => {
            if (!piece) return null;
            const view = new Container({ label: `piece ${slot}` });
            const g = new Graphics();
            for (const [x, y] of piece.cells) this.gem(g, x * cell, y * cell, cell, this.colour(piece.colour));
            view.addChild(g);
            const w = (Math.max(...piece.cells.map((c) => c[0])) + 1) * cell;
            const h = (Math.max(...piece.cells.map((c) => c[1])) + 1) * cell;
            view.scale.set(trayScale);
            const third = this.boardSide / 3;
            view.position.set(third * slot + (third - w * trayScale) / 2, this.trayTop + (trayHeight - h * trayScale) / 2);
            view.eventMode = 'static';
            view.cursor = 'grab';
            // the whole third of the tray picks its piece up (small pieces are easy to grab)
            view.hitArea = new Rectangle((third * slot - view.x) / trayScale, (this.trayTop - view.y) / trayScale, third / trayScale, trayHeight / trayScale);
            view.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(slot, e));
            this.trayLayer.addChild(view);
            return view;
        });
    }

    private onDown(slot: number, e: FederatedPointerEvent): void {
        const view = this.views[slot];
        if (!this.tapsOn || !view) return;
        const piece = this.tray[slot] as TrayPiece;
        const { cell, lift } = this.config;
        const w = (Math.max(...piece.cells.map((c) => c[0])) + 1) * cell;
        const h = (Math.max(...piece.cells.map((c) => c[1])) + 1) * cell;
        // full size, centred over the finger and floating above it
        this.drag = { slot, dx: w / 2, dy: h + lift * cell * 0.5 };
        view.scale.set(1);
        this.trayLayer.addChild(view);
        this.follow(e);
    }

    private follow(e: FederatedPointerEvent): void {
        if (!this.drag) return;
        const view = this.views[this.drag.slot];
        if (!view) return;
        const p = this.toLocal(e.global);
        view.position.set(p.x - this.drag.dx, p.y - this.drag.dy);
        this.drawPreview();
    }

    private onMove(e: FederatedPointerEvent): void {
        this.follow(e);
    }

    /** The square under the dragged piece's top-left, or −1. */
    private target(): number {
        if (!this.drag) return -1;
        const view = this.views[this.drag.slot];
        if (!view) return -1;
        const { size, cell } = this.config;
        const col = Math.round((view.x - PAD) / cell);
        const row = Math.round((view.y - PAD) / cell);
        return col < -2 || row < -2 || col >= size || row >= size ? -1 : row * size + col;
    }

    /** Where the piece would land, when it fits there (just a picture – the game decides). */
    private drawPreview(): void {
        const g = this.preview.clear();
        const at = this.target();
        if (!this.drag || at < 0) return;
        const { size, cell, assets } = this.config;
        const piece = this.tray[this.drag.slot] as TrayPiece;
        const col = at % size;
        const row = Math.floor(at / size);
        const squares = piece.cells.map(([x, y]) => [col + x, row + y]);
        if (squares.some(([x, y]) => x < 0 || y < 0 || x >= size || y >= size || this.board[y * size + x])) return;
        for (const [x, y] of squares) g.roundRect(PAD + x * cell + 2, PAD + y * cell + 2, cell - 4, cell - 4, cell * 0.16).fill({ color: this.colour(piece.colour), alpha: 0.35 }).stroke({ color: assets.preview, width: 1.5, alpha: 0.6 });
    }

    private onUp(): void {
        const drag = this.drag;
        if (!drag) return;
        const cell = this.target();
        this.drag = null;
        this.preview.clear();
        // back to the tray first; a placed piece disappears with the new tray
        this.drawTray();
        this.notify('place', { slot: drag.slot, cell });
    }

    private cancelDrag(): void {
        this.drag = null;
        this.preview.clear();
    }

    private flash(rows: number[], cols: number[]): void {
        const { size, cell, assets } = this.config;
        const g = this.flashLayer.clear();
        for (const r of rows) g.rect(PAD, PAD + r * cell, size * cell, cell).fill({ color: assets.flash, alpha: 0.7 });
        for (const c of cols) g.rect(PAD + c * cell, PAD, cell, size * cell).fill({ color: assets.flash, alpha: 0.7 });
        this.flashLayer.alpha = 1;
        void tween(this.flashLayer, { alpha: 0 }, 320, ease.outQuad);
    }

    private showHint(slot: number, at: number): void {
        const piece = this.tray[slot];
        if (!piece) return;
        const { size, cell, assets } = this.config;
        const g = this.hintLayer.clear();
        const col = at % size;
        const row = Math.floor(at / size);
        for (const [x, y] of piece.cells) g.roundRect(PAD + (col + x) * cell + 2, PAD + (row + y) * cell + 2, cell - 4, cell - 4, cell * 0.16).stroke({ color: assets.hint, width: 3 });
        const view = this.views[slot];
        if (view) {
            const b = view.getLocalBounds();
            g.roundRect(view.x - 4, view.y - 4, b.width * view.scale.x + 8, b.height * view.scale.y + 8, 6).stroke({ color: assets.hint, width: 2.5 });
        }
        this.hintLayer.alpha = 1;
        void tween(this.hintLayer, { alpha: 0 }, 2200, (t) => (t < 0.6 ? 0 : (t - 0.6) / 0.4));
    }

    private drawShade(): void {
        this.shade.clear();
        if (this.over) this.shade.roundRect(0, 0, this.boardSide, this.boardSide, 8).fill({ color: this.config.assets.over, alpha: 0.45 });
    }
}
