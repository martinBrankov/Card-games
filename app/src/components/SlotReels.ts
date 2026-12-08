import { Container, Graphics, Sprite, Ticker } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, type PictureInset } from './base/boardPicture';

/** A winning line to show: its cells as [reel, row], and its colour. */
export interface SlotWin {
    cells: [number, number][];
    color?: number;
}

export interface SlotReelsConfig {
    /** Columns (reels) and visible symbols on each. */
    reels: number;
    rows: number;
    /** Width of the machine, px (its height follows the cabinet picture, or the cells when drawn). */
    width: number;
    /** A symbol fills this part of its cell. */
    symbolScale: number;
    /** How long the first reel spins, ms; every next one stops `stagger` later. */
    spinMs: number;
    stagger: number;
    /** Symbols that pass a cell per second while spinning. */
    speed: number;
    assets: {
        /** The cabinet around the reels (asset alias); null = drawn. */
        cabinet: string | null;
        /** Where its window is (fractions of the picture). */
        window: PictureInset;
        /** Symbol pictures, by symbol index; a missing one is drawn (a coloured coin with `letters[i]`). */
        symbols: (string | null)[];
        colors: number[];
        letters: string[];
        /** Behind the reels. */
        glass: number;
        /** Drawn cabinet. */
        frame: number;
        edge: number;
    };
}

export interface SlotReelsCommands {
    /** Shows these symbols at once: `grid[reel][row]`. */
    setGrid: number[][];
    /** Spins every reel and stops them one by one on `grid` (`stopped` when the last one rests). */
    spin: { grid: number[][] };
    /** Stops the spin now (the reels land at once). */
    hurry: void;
    /** Lights the cells of these lines (and draws each line through them). */
    showWins: SlotWin[];
    clearWins: void;
}

export interface SlotReelsOutput {
    reelStopped: number;
    stopped: void;
}

const DEFAULTS: SlotReelsConfig = {
    reels: 5,
    rows: 3,
    width: 380,
    symbolScale: 0.84,
    spinMs: 900,
    stagger: 260,
    speed: 16,
    assets: {
        cabinet: null,
        window: NO_INSET,
        symbols: [],
        colors: [0xc2283a, 0xf2c84a, 0xd09a3a, 0xf6d45a, 0x7fc8f0, 0xe0a030],
        letters: ['🍒', 'Л', 'К', '★', '♦', '♛'],
        glass: 0x1a0a10,
        frame: 0x4a1420,
        edge: 0xd4a84a,
    },
};

/** Line colours when a win has none. */
const LINE_COLORS = [0xffd36a, 0xff7a6a, 0x7ad0ff, 0x9af07a, 0xf09aff, 0xffb04a];
/** The drawn cabinet's frame, px. */
const DRAWN_BORDER = 14;
/** How far a reel runs past its symbol before it settles back, cells. */
const OVERSHOOT = 0.22;
const SETTLE_MS = 160;

interface Reel {
    view: Container;
    cells: Container[];
    /** Symbols from the top of the strip down; the window shows `rows` of them from `position`. */
    strip: number[];
    position: number;
    spin: { from: number; to: number; start: number; duration: number } | null;
}

/**
 * The reels of a slot machine (Слот): `reels` × `rows` symbols in a cabinet's window. `spin` runs every
 * reel down a strip of random symbols and lands them one after another on the result (a short overshoot
 * and settle); `showWins` lights the winning cells, dims the rest and draws the lines. The game decides
 * the symbols (its logic); this only shows them. Origin = top-left; `width` wide.
 */
export class SlotReels extends Component<SlotReelsConfig, SlotReelsCommands, SlotReelsOutput> {
    private readonly back = new Graphics();
    private readonly reelLayer = new Container({ label: 'reels' });
    private readonly windowMask = new Graphics();
    private readonly cabinet = new Sprite();
    private readonly frame = new Graphics();
    private readonly lines = new Graphics();
    private reels: Reel[] = [];
    private grid: number[][] = [];
    private box = { x: 0, y: 0, width: 0, height: 0, cellW: 0, cellH: 0, total: 0 };
    private running = false;
    private wins: SlotWin[] = [];
    private glow = 0;
    private readonly tick = (ticker: Ticker) => this.update(ticker.deltaMS);

    constructor(settings?: Settings<SlotReelsConfig>, context?: ComponentContext) {
        super('SlotReels', DEFAULTS, settings, context);
        this.addChild(this.back, this.reelLayer, this.windowMask, this.lines, this.frame, this.cabinet);
        this.reelLayer.mask = this.windowMask;
        this.onCommand('setGrid', (grid) => {
            this.grid = grid.map((col) => [...col]);
            this.stopAll(false);
            this.layoutReels();
        });
        this.onCommand('spin', ({ grid }) => this.spin(grid));
        this.onCommand('hurry', () => this.hurry());
        this.onCommand('showWins', (wins) => this.showWins(wins));
        this.onCommand('clearWins', () => this.showWins([]));
        Ticker.shared.add(this.tick);
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.box.total;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick);
        super.destroy(options);
    }

    protected render(): void {
        const { width, reels, rows, assets } = this.config;
        const texture = this.loadedTexture(assets.cabinet);
        if (texture) {
            const height = (width * texture.height) / texture.width;
            const w = assets.window;
            this.box = { x: width * w.left, y: height * w.top, width: width * (1 - w.left - w.right), height: height * (1 - w.top - w.bottom), cellW: 0, cellH: 0, total: height };
            this.cabinet.texture = texture;
            this.cabinet.width = width;
            this.cabinet.height = height;
            this.cabinet.visible = true;
            this.frame.clear();
        } else {
            const inner = width - DRAWN_BORDER * 2;
            const cellH = (inner / reels) * 0.86;
            const height = cellH * rows + DRAWN_BORDER * 2;
            this.box = { x: DRAWN_BORDER, y: DRAWN_BORDER, width: inner, height: cellH * rows, cellW: 0, cellH: 0, total: height };
            this.cabinet.visible = false;
            // the frame with the window cut out of it
            this.frame
                .clear()
                .roundRect(0, 0, width, height, 18)
                .fill(assets.frame)
                .rect(DRAWN_BORDER, DRAWN_BORDER, inner, cellH * rows)
                .cut()
                .roundRect(1, 1, width - 2, height - 2, 18)
                .stroke({ color: assets.edge, width: 2 })
                .rect(DRAWN_BORDER - 1, DRAWN_BORDER - 1, inner + 2, cellH * rows + 2)
                .stroke({ color: assets.edge, width: 2 });
        }
        this.box.cellW = this.box.width / reels;
        this.box.cellH = this.box.height / rows;
        const { x, y, width: bw, height: bh } = this.box;
        this.back.clear().rect(x, y, bw, bh).fill(assets.glass);
        // a soft shade at the top and bottom of the window, like a drum
        for (let i = 0; i < 6; i++) {
            const a = 0.07 * (6 - i);
            this.back.rect(x, y + (i * bh) / 40, bw, bh / 40).fill({ color: 0x000000, alpha: a });
            this.back.rect(x, y + bh - ((i + 1) * bh) / 40, bw, bh / 40).fill({ color: 0x000000, alpha: a });
        }
        this.windowMask.clear().rect(x, y, bw, bh).fill(0xffffff);
        if (!this.grid.length) this.grid = Array.from({ length: reels }, (_, r) => Array.from({ length: rows }, (_, k) => (r + k * 2) % Math.max(1, assets.colors.length)));
        this.layoutReels();
    }

    // ---------------------------------------------------------------- reels

    private layoutReels(): void {
        for (const reel of this.reels) reel.view.destroy({ children: true });
        const { reels, rows } = this.config;
        this.reels = Array.from({ length: reels }, (_, r) => {
            const view = new Container({ label: `reel${r}` });
            view.position.set(this.box.x + r * this.box.cellW, this.box.y);
            this.reelLayer.addChild(view);
            const cells = Array.from({ length: rows + 1 }, () => {
                const cell = new Container();
                view.addChild(cell);
                return cell;
            });
            const reel: Reel = { view, cells, strip: [...(this.grid[r] ?? [])], position: 0, spin: null };
            this.drawReel(reel);
            return reel;
        });
        this.drawWins();
    }

    /** Puts the strip's symbols at `position` into the reel's cells. */
    private drawReel(reel: Reel): void {
        const { rows } = this.config;
        const first = Math.floor(reel.position);
        const shift = reel.position - first;
        reel.cells.forEach((cell, k) => {
            const index = first + k;
            const symbol = reel.strip[index];
            const key = `${symbol}`;
            if (cell.label !== key) {
                for (const child of cell.removeChildren()) child.destroy({ children: true });
                if (symbol !== undefined) cell.addChild(this.symbolView(symbol));
                cell.label = key;
            }
            cell.visible = symbol !== undefined && k <= rows;
            cell.position.set(this.box.cellW / 2, (k - shift + 0.5) * this.box.cellH);
        });
    }

    private symbolView(symbol: number): Container {
        const { assets, symbolScale } = this.config;
        const size = Math.min(this.box.cellW, this.box.cellH) * symbolScale;
        const texture = this.loadedTexture(assets.symbols[symbol]);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            const k = Math.min(size / texture.width, size / texture.height);
            sprite.scale.set(k);
            return sprite;
        }
        const view = new Container();
        const color = assets.colors[symbol % assets.colors.length] ?? 0xcccccc;
        view.addChild(new Graphics().circle(0, 0, size / 2).fill(color).stroke({ color: 0xffffff, width: 2, alpha: 0.6 }));
        view.addChild(this.make(Label, { texts: { text: assets.letters[symbol] ?? String(symbol) }, size: size * 0.5, weight: '800', font: 'serif', color: 0x1a0a08, anchorX: 0.5, anchorY: 0.5 }));
        return view;
    }

    private spin(grid: number[][]): void {
        const { rows, spinMs, stagger, speed } = this.config;
        const kinds = Math.max(1, this.config.assets.colors.length, this.config.assets.symbols.length);
        this.showWins([]);
        this.grid = grid.map((col) => [...col]);
        this.running = true;
        const now = performance.now();
        this.reels.forEach((reel, r) => {
            const duration = spinMs + r * stagger;
            const run = Math.max(rows + 2, Math.round((speed * duration) / 1000));
            // the strip: the result at the top, then the random symbols the reel passes, then what it shows now
            const passing = Array.from({ length: run }, () => Math.floor(Math.random() * kinds));
            const now0 = reel.strip.slice(Math.floor(reel.position), Math.floor(reel.position) + rows + 1);
            // one more above the result: the reel runs a little past it before it settles
            const above = Math.floor(Math.random() * kinds);
            reel.strip = [above, ...(grid[r] ?? []), ...passing, ...now0];
            const from = 1 + (grid[r]?.length ?? 0) + passing.length;
            reel.position = from;
            reel.spin = { from, to: 1, start: now, duration };
        });
    }

    /** All reels land now. */
    private hurry(): void {
        if (!this.running) return;
        const now = performance.now();
        this.reels.forEach((reel, r) => {
            if (reel.spin) reel.spin.duration = Math.min(reel.spin.duration, now - reel.spin.start + 120 + r * 60);
        });
    }

    private update(dt: number): void {
        if (this.wins.length) {
            this.glow += dt / 1000;
            this.lines.alpha = 0.75 + 0.25 * Math.sin(this.glow * 6);
        }
        if (!this.running) return;
        const now = performance.now();
        this.reels.forEach((reel, r) => {
            const s = reel.spin;
            if (!s) return;
            const t = Math.min(1, (now - s.start) / s.duration);
            // constant speed, then a short ease into a point a little past the symbol
            const distance = s.from - s.to + OVERSHOOT;
            const p = t < 0.8 ? (t / 0.8) * 0.88 : 0.88 + 0.12 * ease.outQuad((t - 0.8) / 0.2);
            reel.position = s.from - distance * p;
            this.drawReel(reel);
            if (t < 1) return;
            reel.spin = null;
            reel.position = s.to - OVERSHOOT;
            const settle = { position: reel.position };
            tween(settle, { position: s.to }, SETTLE_MS, ease.outQuad, () => {
                if (this.destroyed) return;
                reel.position = settle.position;
                this.drawReel(reel);
            }).done.then(() => {
                if (this.destroyed) return;
                reel.strip = [...(this.grid[r] ?? [])];
                reel.position = 0;
                this.drawReel(reel);
                this.notify('reelStopped', r);
                if (r === this.reels.length - 1) {
                    this.running = false;
                    this.notify('stopped');
                }
            });
        });
    }

    private stopAll(notify: boolean): void {
        const was = this.running;
        this.running = false;
        for (const reel of this.reels) reel.spin = null;
        if (was && notify) this.notify('stopped');
    }

    // ---------------------------------------------------------------- wins

    private showWins(wins: SlotWin[]): void {
        this.wins = wins;
        this.glow = 0;
        this.drawWins();
    }

    private drawWins(): void {
        const g = this.lines;
        g.clear();
        g.alpha = 1;
        const lit = new Set<string>();
        for (const win of this.wins) for (const [r, k] of win.cells) lit.add(`${r}:${k}`);
        this.reels.forEach((reel, r) =>
            reel.cells.forEach((cell, k) => {
                cell.alpha = this.wins.length && !lit.has(`${r}:${k}`) ? 0.4 : 1;
            }),
        );
        const { cellW, cellH, x, y } = this.box;
        this.wins.forEach((win, i) => {
            const color = win.color ?? LINE_COLORS[i % LINE_COLORS.length];
            const centre = ([r, k]: [number, number]) => [x + (r + 0.5) * cellW, y + (k + 0.5) * cellH] as const;
            for (const cell of win.cells) {
                const [cx, cy] = centre(cell);
                g.roundRect(cx - cellW / 2 + 3, cy - cellH / 2 + 3, cellW - 6, cellH - 6, 8).stroke({ color, width: 3, alpha: 0.95 });
            }
            // the line across the whole window through its cells
            const first = centre(win.cells[0]);
            g.moveTo(x + 2, first[1]);
            for (const cell of win.cells) g.lineTo(...centre(cell));
            g.lineTo(x + this.box.width - 2, centre(win.cells[win.cells.length - 1])[1]);
            g.stroke({ color, width: 3, alpha: 0.85, cap: 'round', join: 'round' });
        });
    }
}
