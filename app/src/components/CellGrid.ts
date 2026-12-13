import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent, type Texture } from 'pixi.js';
import { Label, ease, shake, tween, type FontKind, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { fitInside, framePicture } from './base/boardPicture';

/** A mark in a cell: a flag, a mine, the mine that went off, a wrong flag (`cross`). */
export type CellIcon = 'flag' | 'mine' | 'mineHit' | 'gem' | 'cross' | null;

/** What one cell shows. Everything is optional: an empty object is an empty cell. */
export interface GridCell {
    /** The big content (a digit, a number). */
    text?: string;
    /** Colour of `text`; default `assets.text`. */
    color?: number;
    /** Own background; default the grid's. */
    fill?: number | null;
    /** Drawn as a raised (covered) square, like a button. */
    raised?: boolean;
    /** Small digits 1–9 placed in a 3 × 3 inside the cell (pencil marks). */
    notes?: number[];
    /** A small label in the top-left corner (a crossword's word number). */
    corner?: string;
    /** A dark clue cell (Какуро): split by a diagonal, the sum of the run to the right above it, of the run below under it (null = none). */
    clue?: { across: number | null; down: number | null };
    icon?: CellIcon;
}

export interface CellGridConfig {
    rows: number;
    cols: number;
    /** Size of one cell, px. */
    cell: number;
    /** A thicker line every `block` cells (3 for sudoku); 0 = none. */
    block: number;
    /** Padding inside the frame, px. */
    padding: number;
    font: FontKind;
    /** Size of `text` relative to the cell. */
    textScale: number;
    /** Thin lines between the cells (off when the cells are pictures with their own edges). */
    lines: boolean;
    /** `assets.frameImage` as a nine-slice: its frame in the texture (texture units) and how thick it is drawn, px (≤ `padding`). */
    frame: { edge: number; border: number };
    assets: {
        wordSearchPaperImage: string | null;
        lightsOutLampImage: string | null;
        lightsOutDarkImage: string | null;
        litColour: number | null;
        frame: number;
        frameEdge: number;
        background: number;
        line: number;
        blockLine: number;
        raised: number;
        raisedLight: number;
        raisedShade: number;
        text: number;
        notes: number;
        selected: number;
        highlight: number;
        flag: number;
        mine: number;
        /**
         * Pictures (asset aliases; missing ones are drawn): the frame / panel under the grid (nine-slice,
         * see `frame`), a covered cell, an open cell, the marks, and a glow flashed over completed rows / boxes.
         */
        frameImage: string | null;
        raisedImage: string | null;
        openImage: string | null;
        gemImage: string | null;
        flagImage: string | null;
        crossImage: string | null;
        mineImage: string | null;
        mineHitImage: string | null;
        flashImage: string | null;
        /** The dashed outline of a cage (Убийствено судоку) and its sum. */
        cage: number;
        cageText: number;
        /** A clue cell (Какуро), its diagonal and its sums. */
        clue: number;
        clueLine: number;
        clueText: number;
    };
}

/** A group of cells outlined together, with its label (the sum of a Убийствено судоку cage). */
export interface GridCage {
    cells: number[];
    label: string;
}

export interface CellGridCommands {
    /** Every cell, in reading order (rows × cols). */
    setCells: GridCell[];
    /** Changes some cells (index → look). */
    updateCells: { index: number; cell: GridCell }[];
    /** The chosen cell (gold frame), or none. */
    setSelected: number | null;
    /** Softly lit cells (row / column / box of the chosen one, the same digit…). */
    setHighlight: number[];
    /** Whether taps are reported. */
    setInteractive: boolean;
    /** A short golden flash over these cells. */
    flash: number[];
    /** Shakes the grid (a wrong move). */
    shake: void;
    /** Another size (a new level): the cells are cleared. */
    setSize: { rows: number; cols: number; cell: number };
    /** Cages drawn as dashed outlines inside their cells, each with its label in its top-left cell; [] = none. */
    setCages: GridCage[];
}

export interface CellGridOutput {
    /** A cell was tapped (row × cols + col). */
    tap: number;
    /** A cell was held for a moment (long press). */
    hold: number;
    /** A finger moving over the grid from the cell it went down on to the one it is over now. */
    sweep: { from: number; to: number };
    /** A finger slid from one cell to another and was lifted. */
    swipe: { from: number; to: number };
}

const DEFAULTS: CellGridConfig = {
    rows: 9,
    cols: 9,
    cell: 38,
    block: 0,
    padding: 6,
    font: 'serif',
    textScale: 0.62,
    lines: true,
    frame: { edge: 0, border: 0 },
    assets: {
        wordSearchPaperImage: null,
        lightsOutLampImage: null,
        lightsOutDarkImage: null,
        litColour: null,
        frame: 0x10241a,
        frameEdge: 0xc9a24b,
        background: 0xf3e6c4,
        line: 0x9c8a5f,
        blockLine: 0x2b1a0a,
        raised: 0x1d4a33,
        raisedLight: 0x3f7a57,
        raisedShade: 0x0b2416,
        text: 0x2b1a0a,
        notes: 0x6b5a3a,
        selected: 0xe2b85a,
        highlight: 0xe9d9a6,
        flag: 0xc0392b,
        mine: 0x1a1a1a,
        frameImage: null,
        raisedImage: null,
        openImage: null,
        gemImage: null,
        flagImage: null,
        crossImage: null,
        mineImage: null,
        mineHitImage: null,
        flashImage: null,
        cage: 0x5a4632,
        clue: 0x2b1d12,
        clueLine: 0x8a6a3a,
        clueText: 0xf3dca0,
        cageText: 0x3b2a18,
    },
};

/** A glow over a whole row / column / box when the flash picture is used: how far it reaches out of it, px. */
const FLASH_SPREAD = 3;

const HOLD_MS = 420;
const MOVE_TOLERANCE = 12;

/**
 * A grid of square cells for puzzles (Судоку, Миночистач): each cell shows a background (flat or
 * raised like a covered button), a big text, small pencil marks or a drawn icon (flag, mine, cross).
 * The game says what every cell looks like; taps and long presses come out as cell indices.
 * Thicker lines every `block` cells, a chosen cell (gold frame) and lit cells. With pictures the frame, the
 * covered / open cells, the marks and the flash are pictures; texts, lines and lights stay drawn.
 * Origin = top-left of the frame.
 */
export class CellGrid extends Component<CellGridConfig, CellGridCommands, CellGridOutput> {
    private readonly back = new Graphics();
    private readonly frameLayer = new Container({ label: 'frame' });
    private readonly tileLayer = new Container({ label: 'tiles' });
    private readonly lit = new Graphics();
    private readonly lines = new Graphics();
    private readonly icons = new Graphics();
    private readonly iconLayer = new Container({ label: 'marks' });
    private readonly flashLayer = new Container({ label: 'flash' });
    private tileSprites: Sprite[] = [];
    private iconSprites: Sprite[] = [];
    private readonly texts = new Container({ label: 'texts' });
    private readonly notes = new Container({ label: 'notes' });
    private readonly chosen = new Graphics();
    private readonly glow = new Graphics();
    private readonly cageLines = new Graphics();
    private readonly cageLabels = new Container({ label: 'cages' });
    private readonly clueLabels = new Container({ label: 'clues' });
    /** The clue texts drawn, by cell (kept while the clue stays). */
    private clueTexts = new Map<number, { key: string; labels: Label[] }>();
    /** The corner labels drawn, by cell. */
    private cornerTexts = new Map<number, { key: string; label: Label }>();
    private cages: GridCage[] = [];
    private cells: GridCell[] = [];
    private labels: (Label | null)[] = [];
    private noteLabels: (Label[] | null)[] = [];
    private selected: number | null = null;
    private highlight: number[] = [];
    private tapsOn = true;
    private hold: { index: number; x: number; y: number; timer: ReturnType<typeof setTimeout>; fired: boolean } | null = null;
    /** A slide in progress: where it started, the cell it is over. */
    private drag: { from: number; last: number } | null = null;

    constructor(settings?: Settings<CellGridConfig>, context?: ComponentContext) {
        super('CellGrid', DEFAULTS, settings, context);
        this.addChild(this.frameLayer, this.back, this.tileLayer, this.lit, this.lines, this.cageLines, this.cageLabels, this.icons, this.clueLabels, this.iconLayer, this.texts, this.notes, this.glow, this.flashLayer, this.chosen);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('pointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', () => {
            this.cancelHold();
            this.endDrag();
        });
        this.onCommand('setCells', (cells) => {
            this.cells = [...cells];
            this.drawCells();
        });
        this.onCommand('updateCells', (changes) => {
            for (const { index, cell } of changes) this.cells[index] = cell;
            this.drawCells();
        });
        this.onCommand('setSelected', (index) => {
            this.selected = index;
            this.drawChosen();
        });
        this.onCommand('setHighlight', (cells) => {
            this.highlight = [...cells];
            this.drawLit();
        });
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.cancelHold();
        });
        this.onCommand('flash', (cells) => this.flashCells(cells));
        this.onCommand('shake', () => void shake(this, { intensity: 5, duration: 260 }));
        this.onCommand('setCages', (cages) => {
            this.cages = cages.map((c) => ({ cells: [...c.cells], label: c.label }));
            this.drawCages();
        });
        this.onCommand('setSize', ({ rows, cols, cell }) => {
            this.cells = [];
            this.selected = null;
            this.highlight = [];
            this.configure({ rows, cols, cell });
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.cols * this.config.cell + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.config.rows * this.config.cell + this.config.padding * 2;
    }

    /** Top-left of a cell in the grid's coordinates. */
    private cellOrigin(index: number): { x: number; y: number } {
        const { cols, cell, padding } = this.config;
        return { x: padding + (index % cols) * cell, y: padding + Math.floor(index / cols) * cell };
    }

    // ---------------------------------------------------------------- drawing

    protected render(): void {
        const { rows, cols, cell, padding } = this.config;
        this.hitArea = new Rectangle(padding, padding, cols * cell, rows * cell);
        // the size may have changed (another level): pencil marks are placed again when needed
        for (const set of this.noteLabels) set?.forEach((label) => label.destroy());
        this.noteLabels = [];
        this.drawFramePicture();
        this.drawFrameAndLines();
        this.drawCells();
        this.drawCages();
        this.drawLit();
        this.drawChosen();
    }

    /**
     * Each cage as a dashed line a little inside its outer edges (it runs on across the cells of the cage),
     * and its label on a small patch in its first cell.
     */
    private drawCages(): void {
        const { cols, rows, cell, assets } = this.config;
        const g = this.cageLines.clear();
        for (const child of this.cageLabels.removeChildren()) child.destroy();
        const d = Math.max(2, cell * 0.08);
        const dash = (x0: number, y0: number, x1: number, y1: number) => {
            const len = Math.hypot(x1 - x0, y1 - y0);
            const on = 3;
            const off = 2.5;
            for (let t = 0; t < len; t += on + off) {
                const a = t / len;
                const b = Math.min(t + on, len) / len;
                g.moveTo(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a).lineTo(x0 + (x1 - x0) * b, y0 + (y1 - y0) * b);
            }
        };
        for (const cage of this.cages) {
            const inside = new Set(cage.cells);
            const has = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < cols && inside.has(r * cols + c);
            for (const i of cage.cells) {
                const r = Math.floor(i / cols);
                const c = i % cols;
                const { x, y } = this.cellOrigin(i);
                const left = has(r, c - 1);
                const right = has(r, c + 1);
                const up = has(r - 1, c);
                const down = has(r + 1, c);
                if (!up) dash(x + (left ? 0 : d), y + d, x + cell - (right ? 0 : d), y + d);
                if (!down) dash(x + (left ? 0 : d), y + cell - d, x + cell - (right ? 0 : d), y + cell - d);
                if (!left) dash(x + d, y + (up ? 0 : d), x + d, y + cell - (down ? 0 : d));
                if (!right) dash(x + cell - d, y + (up ? 0 : d), x + cell - d, y + cell - (down ? 0 : d));
            }
            const first = Math.min(...cage.cells);
            const { x, y } = this.cellOrigin(first);
            const label = this.make(Label, { texts: { text: cage.label }, size: Math.max(8, Math.round(cell * 0.24)), weight: '800', color: assets.cageText, font: 'ui', anchorX: 0, anchorY: 0 });
            label.position.set(x + d + 0.5, y + d - 0.5);
            const patch = new Graphics().rect(x + d - 0.5, y + d - 0.5, label.width + 2, label.height).fill({ color: assets.background, alpha: 0.95 });
            this.cageLabels.addChild(patch, label);
        }
        g.stroke({ color: assets.cage, width: 1.2, alpha: 0.85 });
    }

    /** The frame picture (nine-slice) around the grid, if there is one. */
    private drawFramePicture(): void {
        for (const child of this.frameLayer.removeChildren()) child.destroy();
        const picture = this.loadedTexture(this.config.assets.frameImage);
        if (!picture) return;
        const { edge, border } = this.config.frame;
        this.frameLayer.addChild(framePicture(picture, this.layoutWidth, this.layoutHeight, edge, border));
    }

    private drawFrameAndLines(): void {
        const { rows, cols, cell, padding, block, assets } = this.config;
        const w = cols * cell;
        const h = rows * cell;
        const g = this.lines.clear();
        if (!this.config.lines) return;
        for (let c = 1; c < cols; c++) g.moveTo(padding + c * cell, padding).lineTo(padding + c * cell, padding + h);
        for (let r = 1; r < rows; r++) g.moveTo(padding, padding + r * cell).lineTo(padding + w, padding + r * cell);
        g.stroke({ color: assets.line, width: 1, alpha: 0.7 });
        if (block > 0) {
            for (let c = block; c < cols; c += block) g.moveTo(padding + c * cell, padding).lineTo(padding + c * cell, padding + h);
            for (let r = block; r < rows; r += block) g.moveTo(padding, padding + r * cell).lineTo(padding + w, padding + r * cell);
            g.stroke({ color: assets.blockLine, width: 2.5 });
        }
        g.roundRect(padding - 1, padding - 1, w + 2, h + 2, 3).stroke({ color: assets.blockLine, width: 2 });
    }

    private drawCells(): void {
        const { rows, cols, cell, padding, assets, font, textScale } = this.config;
        const count = rows * cols;
        const b = this.back.clear();
        const framed = Boolean(this.loadedTexture(assets.frameImage));
        if (!framed) {
            b.roundRect(0, 0, this.layoutWidth, this.layoutHeight, 10).fill(assets.frame).stroke({ color: assets.frameEdge, width: 2 });
            b.rect(padding, padding, cols * cell, rows * cell).fill(assets.background);
        }
        const paper = this.loadedTexture(assets.wordSearchPaperImage);
        if (paper) b.texture(paper, 0xffffff, padding, padding, cols * cell, rows * cell);
        const lit = this.loadedTexture(assets.lightsOutLampImage);
        const dark = this.loadedTexture(assets.lightsOutDarkImage);
        const raised = this.loadedTexture(assets.raisedImage);
        const open = this.loadedTexture(assets.openImage);
        const icons = this.icons.clear();
        let tiles = 0;
        let marks = 0;
        for (let i = 0; i < count; i++) {
            const look = this.cells[i] ?? {};
            const { x, y } = this.cellOrigin(i);
            const tile = look.raised ? (look.fill === assets.litColour ? lit : dark) ?? raised : open;
            if (tile) {
                this.tileSprite(tiles++, tile, x, y);
                if (!look.raised && look.fill !== undefined && look.fill !== null) icons.rect(x, y, cell, cell).fill({ color: look.fill, alpha: 0.45 });
            } else if (look.raised) {
                const inset = Math.max(1, cell * 0.04);
                b.rect(x, y, cell, cell).fill(assets.raisedShade);
                b.roundRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2, cell * 0.12).fill(look.fill ?? assets.raised);
                b.roundRect(x + inset, y + inset, cell - inset * 2, (cell - inset * 2) * 0.45, cell * 0.12).fill({ color: assets.raisedLight, alpha: 0.35 });
            } else if (look.clue) {
                b.rect(x, y, cell, cell).fill(assets.clue);
                if (look.clue.across !== null || look.clue.down !== null) icons.moveTo(x + 1, y + 1).lineTo(x + cell - 1, y + cell - 1).stroke({ color: assets.clueLine, width: 1.2 });
            } else if (look.fill !== undefined && look.fill !== null) b.rect(x, y, cell, cell).fill(look.fill);
            this.putClue(i, look.clue ?? null, x, y);
            this.putCorner(i, look.corner ?? '', x, y);
            if (look.icon) {
                const picture = this.iconPicture(look.icon);
                if (picture) this.iconSprite(marks++, picture, x + cell / 2, y + cell / 2);
                else this.drawIcon(icons, look.icon, x + cell / 2, y + cell / 2);
            }
            this.putText(i, look.text ?? '', look.color ?? assets.text, x + cell / 2, y + cell / 2, Math.round(cell * textScale), font);
            this.putNotes(i, look.notes ?? [], x, y);
        }
        for (const [i, known] of this.cornerTexts)
            if (i >= count) {
                known.label.destroy();
                this.cornerTexts.delete(i);
            }
        for (const [i, known] of this.clueTexts)
            if (i >= count) {
                known.labels.forEach((l) => l.destroy());
                this.clueTexts.delete(i);
            }
        for (let i = count; i < this.labels.length; i++) this.labels[i]?.destroy();
        this.labels.length = Math.min(this.labels.length, count);
        this.hideFrom(this.tileSprites, tiles);
        this.hideFrom(this.iconSprites, marks);
    }

    /** A small label in a cell's top-left corner (kept while it stays the same). */
    private putCorner(i: number, text: string, x: number, y: number): void {
        const { cell, assets } = this.config;
        const key = text ? `${text}/${x}/${y}/${cell}` : '';
        const known = this.cornerTexts.get(i);
        if (known?.key === key) return;
        known?.label.destroy();
        this.cornerTexts.delete(i);
        if (!text) return;
        const label = this.make(Label, { texts: { text }, size: Math.max(7, Math.round(cell * 0.26)), weight: '700', color: assets.notes, font: 'ui', anchorX: 0, anchorY: 0 });
        label.position.set(x + cell * 0.07, y + cell * 0.04);
        this.clueLabels.addChild(label);
        this.cornerTexts.set(i, { key, label });
    }

    /** The sums of a clue cell: the run to the right in the upper-right half, the run below in the lower-left. */
    private putClue(i: number, clue: GridCell['clue'] | null, x: number, y: number): void {
        const { cell, assets } = this.config;
        const key = clue ? `${clue.across ?? ''}/${clue.down ?? ''}/${x}/${y}/${cell}` : '';
        const known = this.clueTexts.get(i);
        if (known?.key === key) return;
        known?.labels.forEach((l) => l.destroy());
        this.clueTexts.delete(i);
        if (!clue) return;
        const size = Math.max(8, Math.round(cell * 0.28));
        const make = (n: number, px: number, py: number) => {
            const label = this.make(Label, { texts: { text: String(n) }, size, weight: '800', color: assets.clueText, font: 'ui', anchorX: 0.5, anchorY: 0.5 });
            label.position.set(px, py);
            this.clueLabels.addChild(label);
            return label;
        };
        const labels: Label[] = [];
        if (clue.across !== null) labels.push(make(clue.across, x + cell * 0.7, y + cell * 0.3));
        if (clue.down !== null) labels.push(make(clue.down, x + cell * 0.3, y + cell * 0.72));
        this.clueTexts.set(i, { key, labels });
    }

    /** Sprite number `k` of the cell pictures, put over the cell at (x, y). */
    private tileSprite(k: number, texture: Texture, x: number, y: number): void {
        const sprite = (this.tileSprites[k] ??= this.tileLayer.addChild(new Sprite()));
        sprite.texture = texture;
        sprite.visible = true;
        sprite.position.set(x, y);
        sprite.setSize(this.config.cell, this.config.cell);
    }

    /** Sprite number `k` of the mark pictures, centred on (x, y). */
    private iconSprite(k: number, texture: Texture, x: number, y: number): void {
        const sprite = (this.iconSprites[k] ??= this.iconLayer.addChild(new Sprite()));
        sprite.texture = texture;
        sprite.visible = true;
        sprite.anchor.set(0.5);
        sprite.position.set(x, y);
        fitInside(sprite, this.config.cell * 0.78);
    }

    private hideFrom(sprites: Sprite[], used: number): void {
        for (let k = used; k < sprites.length; k++) sprites[k].visible = false;
    }

    private iconPicture(icon: NonNullable<CellIcon>): Texture | null {
        const { assets } = this.config;
        const alias = { gem: assets.gemImage, flag: assets.flagImage, cross: assets.crossImage, mine: assets.mineImage, mineHit: assets.mineHitImage ?? assets.mineImage }[icon];
        return this.loadedTexture(alias);
    }

    private putText(i: number, text: string, color: number, x: number, y: number, size: number, font: FontKind): void {
        let label = this.labels[i] ?? null;
        if (!text) {
            if (label) label.visible = false;
            return;
        }
        if (!label) {
            label = this.make(Label, { texts: { text }, size, weight: '700', color, font, anchorX: 0.5, anchorY: 0.5 });
            this.texts.addChild(label);
            this.labels[i] = label;
        } else {
            this.tell(label, 'setText', text);
            this.tell(label, 'setColor', color);
        }
        label.visible = true;
        label.position.set(x, y + size * 0.04);
    }

    /** Pencil marks: digit d sits in place d of a 3 × 3 (1 top-left … 9 bottom-right). Labels are made the first time a cell needs them. */
    private putNotes(i: number, digits: number[], x: number, y: number): void {
        const { cell, assets } = this.config;
        let set = this.noteLabels[i] ?? null;
        if (!digits.length && !set) return;
        if (!set) {
            const size = Math.max(7, Math.round(cell * 0.26));
            set = Array.from({ length: 9 }, (_, k) => {
                const label = this.make(Label, { texts: { text: String(k + 1) }, size, weight: '600', color: assets.notes, font: 'ui', anchorX: 0.5, anchorY: 0.5 });
                label.position.set(x + cell * (0.2 + (k % 3) * 0.3), y + cell * (0.2 + Math.floor(k / 3) * 0.3));
                this.notes.addChild(label);
                return label;
            });
            this.noteLabels[i] = set;
        }
        set.forEach((label, k) => (label.visible = digits.includes(k + 1)));
    }

    private drawIcon(g: Graphics, icon: NonNullable<CellIcon>, cx: number, cy: number): void {
        const { cell, assets } = this.config;
        const s = cell * 0.32;
        if (icon === 'gem') {
            g.poly([cx, cy - s, cx + s, cy, cx, cy + s, cx - s, cy]).fill(assets.text);
        } else if (icon === 'flag') {
            g.rect(cx - s * 0.55, cy + s * 0.75, s * 1.3, s * 0.18).fill(assets.mine);
            g.rect(cx - s * 0.12, cy - s * 0.9, s * 0.16, s * 1.7).fill(assets.mine);
            g.poly([cx + 0.04 * s, cy - s * 0.92, cx + s * 0.95, cy - s * 0.5, cx + 0.04 * s, cy - s * 0.08]).fill(assets.flag);
        } else if (icon === 'mine' || icon === 'mineHit') {
            for (let k = 0; k < 4; k++) {
                const a = (k * Math.PI) / 4;
                g.moveTo(cx - Math.cos(a) * s * 1.05, cy - Math.sin(a) * s * 1.05).lineTo(cx + Math.cos(a) * s * 1.05, cy + Math.sin(a) * s * 1.05);
            }
            g.stroke({ color: assets.mine, width: Math.max(1.5, s * 0.16), cap: 'round' });
            g.circle(cx, cy, s * 0.72).fill(assets.mine);
            g.circle(cx - s * 0.25, cy - s * 0.25, s * 0.2).fill({ color: 0xffffff, alpha: 0.8 });
        } else {
            g.moveTo(cx - s, cy - s).lineTo(cx + s, cy + s).moveTo(cx + s, cy - s).lineTo(cx - s, cy + s).stroke({ color: assets.flag, width: Math.max(2, s * 0.22), cap: 'round' });
        }
    }

    private drawLit(): void {
        const { cell, assets } = this.config;
        const g = this.lit.clear();
        for (const i of this.highlight) {
            const { x, y } = this.cellOrigin(i);
            g.rect(x, y, cell, cell);
        }
        if (this.highlight.length) g.fill({ color: assets.highlight, alpha: 0.55 });
    }

    private drawChosen(): void {
        const g = this.chosen.clear();
        if (this.selected === null) return;
        const { cell, assets } = this.config;
        const { x, y } = this.cellOrigin(this.selected);
        g.rect(x, y, cell, cell).fill({ color: assets.selected, alpha: 0.35 });
        g.roundRect(x + 1.5, y + 1.5, cell - 3, cell - 3, 3).stroke({ color: assets.selected, width: 3 });
    }

    private flashCells(cells: number[]): void {
        const { cell, assets } = this.config;
        const picture = this.loadedTexture(assets.flashImage);
        if (picture) return this.flashPicture(picture, cells);
        const g = this.glow.clear();
        for (const i of cells) {
            const { x, y } = this.cellOrigin(i);
            g.rect(x, y, cell, cell);
        }
        g.fill({ color: assets.selected, alpha: 0.85 });
        g.alpha = 1;
        void tween(g, { alpha: 0 }, 650, ease.inQuad).done;
    }

    /** The flash as glow pictures: one over each whole row, column or box among `cells`, one over each other cell. */
    private flashPicture(picture: Texture, cells: number[]): void {
        const { cell, padding } = this.config;
        for (const child of this.flashLayer.removeChildren()) child.destroy();
        const edge = Math.min(picture.width, picture.height) * 0.16;
        for (const r of this.wholeUnits(cells)) {
            const glow = framePicture(picture, r.w * cell + FLASH_SPREAD * 2, r.h * cell + FLASH_SPREAD * 2, edge, Math.min(10, cell * 0.3));
            glow.position.set(padding + r.col * cell - FLASH_SPREAD, padding + r.row * cell - FLASH_SPREAD);
            this.flashLayer.addChild(glow);
        }
        this.flashLayer.alpha = 1;
        void tween(this.flashLayer, { alpha: 0 }, 900, ease.inQuad).done;
    }

    /** `cells` as rectangles (in cells): whole rows, columns and boxes, then every cell left over. */
    private wholeUnits(cells: number[]): { col: number; row: number; w: number; h: number }[] {
        const { rows, cols, block } = this.config;
        const set = new Set(cells);
        const left = new Set(cells);
        const units: { col: number; row: number; w: number; h: number }[] = [];
        const take = (col: number, row: number, w: number, h: number) => {
            const inside: number[] = [];
            for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) inside.push(r * cols + c);
            if (!inside.every((i) => set.has(i))) return;
            units.push({ col, row, w, h });
            for (const i of inside) left.delete(i);
        };
        for (let r = 0; r < rows; r++) take(0, r, cols, 1);
        for (let c = 0; c < cols; c++) take(c, 0, 1, rows);
        if (block > 0) for (let r = 0; r < rows; r += block) for (let c = 0; c < cols; c += block) take(c, r, block, block);
        for (const i of left) units.push({ col: i % cols, row: Math.floor(i / cols), w: 1, h: 1 });
        return units;
    }

    // ---------------------------------------------------------------- input

    private cellAt(e: FederatedPointerEvent): number | null {
        const { rows, cols, cell, padding } = this.config;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - padding) / cell);
        const row = Math.floor((p.y - padding) / cell);
        return col < 0 || col >= cols || row < 0 || row >= rows ? null : row * cols + col;
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const index = this.cellAt(e);
        if (index === null) return;
        this.cancelHold();
        this.drag = { from: index, last: index };
        const hold = { index, x: e.global.x, y: e.global.y, fired: false, timer: setTimeout(() => {
            hold.fired = true;
            this.notify('hold', index);
        }, HOLD_MS) };
        this.hold = hold;
    }

    private onMove(e: FederatedPointerEvent): void {
        if (this.hold && Math.hypot(e.global.x - this.hold.x, e.global.y - this.hold.y) > MOVE_TOLERANCE) this.cancelHold();
        if (!this.drag || !this.tapsOn) return;
        const index = this.cellAt(e);
        if (index === null || index === this.drag.last) return;
        this.drag.last = index;
        this.notify('sweep', { from: this.drag.from, to: index });
    }

    private onUp(e: FederatedPointerEvent): void {
        const hold = this.hold;
        this.cancelHold();
        const slid = this.endDrag();
        if (!this.tapsOn || !hold || hold.fired || slid) return;
        const index = this.cellAt(e);
        if (index === hold.index) this.notify('tap', index);
    }

    /** Ends a slide; one that reached another cell comes out as `swipe` (and is no tap). */
    private endDrag(): boolean {
        const drag = this.drag;
        this.drag = null;
        if (!drag || drag.last === drag.from || !this.tapsOn) return false;
        this.notify('swipe', { from: drag.from, to: drag.last });
        return true;
    }

    private cancelHold(): void {
        if (this.hold) clearTimeout(this.hold.timer);
        this.hold = null;
    }
}
