import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, shake, tween, type FontKind, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A drawn mark in a cell. */
export type CellIcon = 'flag' | 'mine' | 'cross' | null;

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
    assets: {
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
    };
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
}

export interface CellGridOutput {
    /** A cell was tapped (row × cols + col). */
    tap: number;
    /** A cell was held for a moment (long press). */
    hold: number;
}

const DEFAULTS: CellGridConfig = {
    rows: 9,
    cols: 9,
    cell: 38,
    block: 0,
    padding: 6,
    font: 'serif',
    textScale: 0.62,
    assets: {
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
    },
};

const HOLD_MS = 420;
const MOVE_TOLERANCE = 12;

/**
 * A grid of square cells for puzzles (Судоку, Миночистач): each cell shows a background (flat or
 * raised like a covered button), a big text, small pencil marks or a drawn icon (flag, mine, cross).
 * The game says what every cell looks like; taps and long presses come out as cell indices.
 * Thicker lines every `block` cells, a chosen cell (gold frame) and lit cells. Origin = top-left of the frame.
 */
export class CellGrid extends Component<CellGridConfig, CellGridCommands, CellGridOutput> {
    private readonly back = new Graphics();
    private readonly lit = new Graphics();
    private readonly lines = new Graphics();
    private readonly icons = new Graphics();
    private readonly texts = new Container({ label: 'texts' });
    private readonly notes = new Container({ label: 'notes' });
    private readonly chosen = new Graphics();
    private readonly glow = new Graphics();
    private cells: GridCell[] = [];
    private labels: (Label | null)[] = [];
    private noteLabels: (Label[] | null)[] = [];
    private selected: number | null = null;
    private highlight: number[] = [];
    private tapsOn = true;
    private hold: { index: number; x: number; y: number; timer: ReturnType<typeof setTimeout>; fired: boolean } | null = null;

    constructor(settings?: Settings<CellGridConfig>, context?: ComponentContext) {
        super('CellGrid', DEFAULTS, settings, context);
        this.addChild(this.back, this.lit, this.lines, this.icons, this.texts, this.notes, this.glow, this.chosen);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('pointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', () => this.cancelHold());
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
        this.drawFrameAndLines();
        this.drawCells();
        this.drawLit();
        this.drawChosen();
    }

    private drawFrameAndLines(): void {
        const { rows, cols, cell, padding, block, assets } = this.config;
        const w = cols * cell;
        const h = rows * cell;
        const g = this.lines.clear();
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
        b.roundRect(0, 0, this.layoutWidth, this.layoutHeight, 10).fill(assets.frame).stroke({ color: assets.frameEdge, width: 2 });
        b.rect(padding, padding, cols * cell, rows * cell).fill(assets.background);
        const icons = this.icons.clear();
        for (let i = 0; i < count; i++) {
            const look = this.cells[i] ?? {};
            const { x, y } = this.cellOrigin(i);
            if (look.raised) {
                const inset = Math.max(1, cell * 0.04);
                b.rect(x, y, cell, cell).fill(assets.raisedShade);
                b.roundRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2, cell * 0.12).fill(look.fill ?? assets.raised);
                b.roundRect(x + inset, y + inset, cell - inset * 2, (cell - inset * 2) * 0.45, cell * 0.12).fill({ color: assets.raisedLight, alpha: 0.35 });
            } else if (look.fill !== undefined && look.fill !== null) b.rect(x, y, cell, cell).fill(look.fill);
            if (look.icon) this.drawIcon(icons, look.icon, x + cell / 2, y + cell / 2);
            this.putText(i, look.text ?? '', look.color ?? assets.text, x + cell / 2, y + cell / 2, Math.round(cell * textScale), font);
            this.putNotes(i, look.notes ?? [], x, y);
        }
        for (let i = count; i < this.labels.length; i++) this.labels[i]?.destroy();
        this.labels.length = Math.min(this.labels.length, count);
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
        if (icon === 'flag') {
            g.rect(cx - s * 0.55, cy + s * 0.75, s * 1.3, s * 0.18).fill(assets.mine);
            g.rect(cx - s * 0.12, cy - s * 0.9, s * 0.16, s * 1.7).fill(assets.mine);
            g.poly([cx + 0.04 * s, cy - s * 0.92, cx + s * 0.95, cy - s * 0.5, cx + 0.04 * s, cy - s * 0.08]).fill(assets.flag);
        } else if (icon === 'mine') {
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
        const g = this.glow.clear();
        for (const i of cells) {
            const { x, y } = this.cellOrigin(i);
            g.rect(x, y, cell, cell);
        }
        g.fill({ color: assets.selected, alpha: 0.85 });
        g.alpha = 1;
        void tween(g, { alpha: 0 }, 650, ease.inQuad).done;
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
        const hold = { index, x: e.global.x, y: e.global.y, fired: false, timer: setTimeout(() => {
            hold.fired = true;
            this.notify('hold', index);
        }, HOLD_MS) };
        this.hold = hold;
    }

    private onMove(e: FederatedPointerEvent): void {
        if (this.hold && Math.hypot(e.global.x - this.hold.x, e.global.y - this.hold.y) > MOVE_TOLERANCE) this.cancelHold();
    }

    private onUp(e: FederatedPointerEvent): void {
        const hold = this.hold;
        this.cancelHold();
        if (!this.tapsOn || !hold || hold.fired) return;
        const index = this.cellAt(e);
        if (index === hold.index) this.notify('tap', index);
    }

    private cancelHold(): void {
        if (this.hold) clearTimeout(this.hold.timer);
        this.hold = null;
    }
}
