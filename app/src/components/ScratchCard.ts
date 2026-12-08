import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, type PictureInset } from './base/boardPicture';

/** What is under the foil of one cell: a picture (asset alias) or, without it, a drawn coin with `label`. */
export interface ScratchSymbol {
    picture: string | null;
    label: string;
    color: number;
}

export interface ScratchCardConfig {
    /** Width of the ticket, px (its height follows the picture). */
    width: number;
    columns: number;
    rows: number;
    /** Space between the cells, px. */
    gap: number;
    /** Radius of the scratch, px. */
    brush: number;
    /** A cell opens fully once this part of it is scratched. */
    reveal: number;
    assets: {
        ticket: string | null;
        /** Where its window is (fractions of the picture). */
        window: PictureInset;
        foil: string | null;
        /** Follows the finger while scratching. */
        coin: string | null;
        /** Drawn ticket, cell and foil. */
        paper: number;
        frame: number;
        silver: number;
    };
}

export interface ScratchCardCommands {
    /** A new ticket: these symbols under fresh foil (one per cell, row by row). */
    cover: ScratchSymbol[];
    /** All the foil comes off. */
    revealAll: void;
    /** Gold frames round these cells (the win); [] = none. */
    highlight: number[];
    setEnabled: boolean;
}

export interface ScratchCardOutput {
    /** A cell opened (its index). */
    revealed: number;
    /** Every cell is open. */
    done: void;
    /** The first scratch on a ticket. */
    started: void;
}

const DEFAULTS: ScratchCardConfig = {
    width: 380,
    columns: 3,
    rows: 2,
    gap: 8,
    brush: 15,
    reveal: 0.5,
    assets: { ticket: null, window: NO_INSET, foil: null, coin: null, paper: 0x0e3a2a, frame: 0xc9a24b, silver: 0xb8bcc4 },
};

/** Samples per cell side to measure how much of it is scratched. */
const SAMPLES = 10;
const DRAWN_BORDER = 16;

interface Cell {
    x: number;
    y: number;
    width: number;
    height: number;
    foil: Container;
    scratched: boolean[];
    open: boolean;
}

/**
 * A scratch ticket (Скратч): cells with symbols under silver foil in the window of a ticket picture.
 * Dragging a finger scratches the foil off where it goes (an inverse mask of round strokes); a cell
 * scratched past `reveal` opens fully (`revealed`), all open → `done`. A coin follows the finger.
 * The game decides what is under the foil (`cover`). Origin = top-left; `width` wide.
 */
export class ScratchCard extends Component<ScratchCardConfig, ScratchCardCommands, ScratchCardOutput> {
    private readonly paper = new Graphics();
    private readonly symbols = new Container({ label: 'symbols' });
    private readonly foils = new Container({ label: 'foils' });
    private readonly scratches = new Graphics();
    private readonly ticket = new Sprite();
    private readonly frame = new Graphics();
    private readonly glow = new Graphics();
    private readonly coin = new Container({ label: 'coin' });
    private cells: Cell[] = [];
    private contents: ScratchSymbol[] = [];
    private size = { width: 0, height: 0 };
    /** The ticket's window, px. */
    private window = { x: 0, y: 0, width: 0, height: 0 };
    private last: { x: number; y: number } | null = null;
    private enabled = true;
    private started = false;

    constructor(settings?: Settings<ScratchCardConfig>, context?: ComponentContext) {
        super('ScratchCard', DEFAULTS, settings, context);
        this.addChild(this.paper, this.symbols, this.foils, this.scratches, this.ticket, this.frame, this.glow, this.coin);
        this.foils.setMask({ mask: this.scratches, inverse: true });
        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.down(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.move(e));
        this.on('pointerup', () => this.up());
        this.on('pointerupoutside', () => this.up());
        this.onCommand('cover', (symbols) => {
            this.contents = symbols;
            this.started = false;
            this.build();
        });
        this.onCommand('revealAll', () => this.cells.forEach((_, i) => this.open(i)));
        this.onCommand('highlight', (cells) => this.drawGlow(cells));
        this.onCommand('setEnabled', (on) => {
            this.enabled = on;
            if (!on) this.up();
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.size.width;
    }

    get layoutHeight(): number {
        return this.size.height;
    }

    protected render(): void {
        const { width, assets } = this.config;
        const texture = this.loadedTexture(assets.ticket);
        let window: { x: number; y: number; width: number; height: number };
        this.frame.clear();
        if (texture) {
            const height = (width * texture.height) / texture.width;
            this.size = { width, height };
            this.ticket.texture = texture;
            this.ticket.width = width;
            this.ticket.height = height;
            this.ticket.visible = true;
            const w = assets.window;
            window = { x: width * w.left, y: height * w.top, width: width * (1 - w.left - w.right), height: height * (1 - w.top - w.bottom) };
        } else {
            const height = width * 0.56;
            this.size = { width, height };
            this.ticket.visible = false;
            window = { x: DRAWN_BORDER, y: DRAWN_BORDER, width: width - DRAWN_BORDER * 2, height: height - DRAWN_BORDER * 2 };
            this.frame.roundRect(1, 1, width - 2, height - 2, 14).stroke({ color: assets.frame, width: 3 }).rect(DRAWN_BORDER - 2, DRAWN_BORDER - 2, window.width + 4, window.height + 4).stroke({ color: assets.frame, width: 2 });
        }
        this.hitArea = new Rectangle(0, 0, this.size.width, this.size.height);
        // the paper under the cells: just the window under a picture, the whole ticket when drawn
        const paper = texture ? { x: window.x - 4, y: window.y - 4, width: window.width + 8, height: window.height + 8 } : { x: 0, y: 0, ...this.size };
        this.paper.clear().roundRect(paper.x, paper.y, paper.width, paper.height, 12).fill(assets.paper);
        this.window = window;
        this.build();
    }

    /** The cells anew: symbols, fresh foil, no scratches. */
    private build(): void {
        for (const child of this.symbols.removeChildren()) child.destroy({ children: true });
        for (const child of this.foils.removeChildren()) child.destroy({ children: true });
        // an inverse mask needs a shape: a dot outside the ticket (an empty mask would hide all the foil)
        this.scratches.clear().rect(-6, -6, 2, 2).fill(0xffffff);
        this.drawGlow([]);
        const { columns, rows, gap, assets } = this.config;
        const w = (this.window.width - gap * (columns + 1)) / columns;
        const h = (this.window.height - gap * (rows + 1)) / rows;
        const foilTexture = this.loadedTexture(assets.foil);
        this.cells = Array.from({ length: columns * rows }, (_, i) => {
            const x = this.window.x + gap + (i % columns) * (w + gap);
            const y = this.window.y + gap + Math.floor(i / columns) * (h + gap);
            // the symbol on its paper
            const spot = new Container();
            spot.position.set(x + w / 2, y + h / 2);
            spot.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, 8).fill({ color: 0xfff6dc, alpha: 0.1 }).stroke({ color: assets.frame, width: 1, alpha: 0.5 }));
            const symbol = this.contents[i];
            if (symbol) spot.addChild(this.symbolView(symbol, Math.min(w, h) * 0.82));
            this.symbols.addChild(spot);
            // the foil over it
            const foil = new Container();
            // a filled shape, not a masked sprite: a mask inside the inverse scratch mask would turn it around
            const plate = new Graphics().roundRect(0, 0, w, h, 8).fill(foilTexture ? { texture: foilTexture, color: 0xffffff } : { color: assets.silver });
            foil.addChild(plate);
            foil.addChild(new Graphics().roundRect(0.5, 0.5, w - 1, h - 1, 8).stroke({ color: 0xffffff, width: 1, alpha: 0.5 }));
            const mark = this.make(Label, { texts: { text: '?' }, size: Math.min(w, h) * 0.42, weight: '800', font: 'serif', color: 0x7a7f88, anchorX: 0.5, anchorY: 0.5 });
            mark.position.set(w / 2, h / 2);
            mark.alpha = 0.55;
            foil.addChild(mark);
            foil.position.set(x, y);
            this.foils.addChild(foil);
            return { x, y, width: w, height: h, foil, scratched: new Array(SAMPLES * SAMPLES).fill(false), open: false };
        });
    }

    private symbolView(symbol: ScratchSymbol, size: number): Container {
        const texture = this.loadedTexture(symbol.picture);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.scale.set(Math.min(size / texture.width, size / texture.height));
            return sprite;
        }
        const view = new Container();
        view.addChild(new Graphics().circle(0, 0, size * 0.42).fill(symbol.color).stroke({ color: 0xfff1c0, width: 2 }));
        view.addChild(this.make(Label, { texts: { text: symbol.label }, size: size * 0.3, weight: '800', font: 'serif', color: 0x1a1208, anchorX: 0.5, anchorY: 0.5 }));
        return view;
    }

    // ---------------------------------------------------------------- scratching

    private down(e: FederatedPointerEvent): void {
        if (!this.enabled) return;
        const p = e.getLocalPosition(this);
        this.last = { x: p.x, y: p.y };
        this.showCoin(p.x, p.y);
        this.scratch(p.x, p.y, p.x, p.y);
    }

    private move(e: FederatedPointerEvent): void {
        if (!this.last) return;
        const p = e.getLocalPosition(this);
        this.scratch(this.last.x, this.last.y, p.x, p.y);
        this.last = { x: p.x, y: p.y };
        this.coin.position.set(p.x, p.y);
    }

    private up(): void {
        this.last = null;
        this.coin.visible = false;
    }

    private showCoin(x: number, y: number): void {
        for (const child of this.coin.removeChildren()) child.destroy({ children: true });
        const texture = this.loadedTexture(this.config.assets.coin);
        const d = this.config.brush * 2.6;
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.width = d;
            sprite.height = d;
            this.coin.addChild(sprite);
        } else {
            this.coin.addChild(new Graphics().circle(0, 0, d / 2).fill(0xd4a84a).stroke({ color: 0x6a4a18, width: 2 }));
        }
        this.coin.position.set(x, y);
        this.coin.visible = true;
    }

    /** A round stroke from a to b through the foil; the cells it crossed count it. */
    private scratch(ax: number, ay: number, bx: number, by: number): void {
        const r = this.config.brush;
        if (!this.started) {
            this.started = true;
            this.notify('started');
        }
        this.scratches.moveTo(ax, ay).lineTo(bx + 0.01, by).stroke({ color: 0xffffff, width: r * 2, cap: 'round' });
        const length = Math.hypot(bx - ax, by - ay);
        const steps = Math.max(1, Math.ceil(length / (r / 2)));
        this.cells.forEach((cell, i) => {
            if (cell.open) return;
            if (Math.max(ax, bx) + r < cell.x || Math.min(ax, bx) - r > cell.x + cell.width) return;
            if (Math.max(ay, by) + r < cell.y || Math.min(ay, by) - r > cell.y + cell.height) return;
            for (let s = 0; s <= steps; s++) {
                const px = ax + ((bx - ax) * s) / steps;
                const py = ay + ((by - ay) * s) / steps;
                for (let k = 0; k < SAMPLES * SAMPLES; k++) {
                    if (cell.scratched[k]) continue;
                    const sx = cell.x + ((k % SAMPLES) + 0.5) * (cell.width / SAMPLES);
                    const sy = cell.y + (Math.floor(k / SAMPLES) + 0.5) * (cell.height / SAMPLES);
                    if ((sx - px) ** 2 + (sy - py) ** 2 <= r * r) cell.scratched[k] = true;
                }
            }
            const part = cell.scratched.filter(Boolean).length / cell.scratched.length;
            if (part >= this.config.reveal) this.open(i);
        });
    }

    /** The cell's foil fades away. */
    private open(i: number): void {
        const cell = this.cells[i];
        if (!cell || cell.open) return;
        cell.open = true;
        tween(cell.foil, { alpha: 0 }, 260, ease.outQuad).done.then(() => {
            if (!cell.foil.destroyed) cell.foil.visible = false;
        });
        this.notify('revealed', i);
        if (this.cells.every((c) => c.open)) this.notify('done');
    }

    private drawGlow(cells: number[]): void {
        const g = this.glow.clear();
        for (const i of cells) {
            const c = this.cells[i];
            if (c) g.roundRect(c.x - 2, c.y - 2, c.width + 4, c.height + 4, 10).stroke({ color: 0xffe08a, width: 3.5 }).roundRect(c.x, c.y, c.width, c.height, 8).fill({ color: 0xffe08a, alpha: 0.12 });
        }
    }
}
