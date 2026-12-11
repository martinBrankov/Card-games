import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** What a square shows: 0 nothing, 1 filled, 2 crossed out („X“ – sure to be empty). */
export type NonogramMark = 0 | 1 | 2;

export interface NonogramBoardConfig {
    rows: number;
    cols: number;
    /** A square, px. */
    cell: number;
    /** Room for this many numbers by a row / over a column. */
    slots: number;
    /** A clue number's slot, px. */
    clueCell: number;
    padding: number;
    /** A thicker line every this many squares (0 = none). */
    block: number;
    assets: {
        board: number;
        boardEdge: number;
        empty: number;
        line: number;
        blockLine: number;
        filled: number;
        cross: number;
        clueBack: number;
        clueText: number;
        /** The squares a stroke will paint. */
        preview: number;
    };
}

export interface NonogramBoardCommands {
    setClues: { rows: number[][]; cols: number[][] };
    /** Every square (reading order). */
    setMarks: NonogramMark[];
    /** Lines whose filled squares already match their numbers (dimmed). */
    setDone: { rows: boolean[]; cols: boolean[] };
    /** Squares a stroke in progress will paint; [] = none. */
    setPreview: number[];
    setInteractive: boolean;
    /** Another size (a new level). */
    setSize: { rows: number; cols: number; cell: number; slots: number; clueCell: number; block: number };
}

export interface NonogramBoardOutput {
    tap: number;
    /** A finger slid along a row or a column from one square to another. */
    stroke: { from: number; to: number };
    /** The stroke so far (for a preview). */
    sweep: { from: number; to: number };
}

const DEFAULTS: NonogramBoardConfig = {
    rows: 10,
    cols: 10,
    cell: 28,
    slots: 5,
    clueCell: 15,
    padding: 8,
    block: 5,
    assets: {
        board: 0x1b130c,
        boardEdge: 0xc9a24b,
        empty: 0xf3e6c4,
        line: 0xb9a27a,
        blockLine: 0x5a4632,
        filled: 0x2b1d12,
        cross: 0xb0412e,
        clueBack: 0x2b1d12,
        clueText: 0xf3dca0,
        preview: 0xf0c96e,
    },
};

/**
 * A nonogram: the squares with a strip of clue numbers over the columns and by the rows. A tap marks one
 * square; a slide along a row or column paints a line of them (`stroke`, shown as it goes). Lines that
 * already match their numbers have them dimmed. Origin = top-left.
 */
export class NonogramBoard extends Component<NonogramBoardConfig, NonogramBoardCommands, NonogramBoardOutput> {
    private readonly back = new Graphics();
    private readonly marksLayer = new Graphics();
    private readonly previewLayer = new Graphics();
    private readonly gridLines = new Graphics();
    private readonly clueLayer = new Container({ label: 'clues' });
    private clues: { rows: number[][]; cols: number[][] } = { rows: [], cols: [] };
    private marks: NonogramMark[] = [];
    private done: { rows: boolean[]; cols: boolean[] } = { rows: [], cols: [] };
    private rowLabels: Label[][] = [];
    private colLabels: Label[][] = [];
    private drag: { from: number; last: number } | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<NonogramBoardConfig>, context?: ComponentContext) {
        super('NonogramBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.marksLayer, this.previewLayer, this.gridLines, this.clueLayer);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('pointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', () => this.onUp());
        this.on('pointerupoutside', () => this.onUp());
        this.onCommand('setClues', (clues) => {
            this.clues = { rows: clues.rows.map((r) => [...r]), cols: clues.cols.map((c) => [...c]) };
            this.drawClues();
        });
        this.onCommand('setMarks', (marks) => {
            this.marks = [...marks];
            this.drawMarks();
        });
        this.onCommand('setDone', (done) => {
            this.done = { rows: [...done.rows], cols: [...done.cols] };
            this.tintClues();
        });
        this.onCommand('setPreview', (cells) => this.drawPreview(cells));
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.onCommand('setSize', (size) => {
            this.marks = [];
            this.configure(size);
        });
        this.render();
    }

    /** Where the squares start (after the clue strips). */
    private get start(): { x: number; y: number } {
        const { slots, clueCell, padding } = this.config;
        return { x: padding + slots * clueCell, y: padding + slots * clueCell };
    }

    get layoutWidth(): number {
        return this.start.x + this.config.cols * this.config.cell + this.config.padding;
    }

    get layoutHeight(): number {
        return this.start.y + this.config.rows * this.config.cell + this.config.padding;
    }

    private box(i: number): { x: number; y: number } {
        const { cols, cell } = this.config;
        const o = this.start;
        return { x: o.x + (i % cols) * cell, y: o.y + Math.floor(i / cols) * cell };
    }

    protected render(): void {
        const { rows, cols, cell, slots, clueCell, padding, block, assets } = this.config;
        const o = this.start;
        const w = this.layoutWidth;
        const h = this.layoutHeight;
        const b = this.back.clear().roundRect(0, 0, w, h, 10).fill(assets.board).stroke({ color: assets.boardEdge, width: 2 });
        // the clue strips
        b.rect(o.x, padding, cols * cell, slots * clueCell - 2).fill({ color: assets.clueBack, alpha: 1 });
        b.rect(padding, o.y, slots * clueCell - 2, rows * cell).fill({ color: assets.clueBack, alpha: 1 });
        b.rect(o.x, o.y, cols * cell, rows * cell).fill(assets.empty);
        const g = this.gridLines.clear();
        for (let r = 0; r <= rows; r++) g.moveTo(o.x, o.y + r * cell).lineTo(o.x + cols * cell, o.y + r * cell);
        for (let c = 0; c <= cols; c++) g.moveTo(o.x + c * cell, o.y).lineTo(o.x + c * cell, o.y + rows * cell);
        g.stroke({ color: assets.line, width: 1 });
        if (block > 0) {
            for (let r = 0; r <= rows; r += block) g.moveTo(o.x, o.y + r * cell).lineTo(o.x + cols * cell, o.y + r * cell);
            for (let c = 0; c <= cols; c += block) g.moveTo(o.x + c * cell, o.y).lineTo(o.x + c * cell, o.y + rows * cell);
            g.moveTo(o.x, o.y + rows * cell).lineTo(o.x + cols * cell, o.y + rows * cell);
            g.moveTo(o.x + cols * cell, o.y).lineTo(o.x + cols * cell, o.y + rows * cell);
            g.stroke({ color: assets.blockLine, width: 2 });
        }
        this.hitArea = new Rectangle(o.x, o.y, cols * cell, rows * cell);
        this.drawClues();
        this.drawMarks();
    }

    private drawClues(): void {
        const { rows, cols, cell, slots, clueCell, padding, assets } = this.config;
        for (const child of this.clueLayer.removeChildren()) child.destroy();
        const o = this.start;
        const size = Math.max(8, Math.round(Math.min(clueCell, cell) * 0.72));
        const make = (n: number, x: number, y: number) => {
            const label = this.make(Label, { texts: { text: String(n) }, size, weight: '800', color: assets.clueText, font: 'ui', anchorX: 0.5, anchorY: 0.5 });
            label.position.set(x, y);
            this.clueLayer.addChild(label);
            return label;
        };
        // row numbers right-aligned by the row, column numbers bottom-aligned over the column
        this.rowLabels = Array.from({ length: rows }, (_, r) => {
            const nums = this.clues.rows[r] ?? [];
            return nums.map((n, k) => make(n, padding + (slots - nums.length + k + 0.5) * clueCell, o.y + (r + 0.5) * cell));
        });
        this.colLabels = Array.from({ length: cols }, (_, c) => {
            const nums = this.clues.cols[c] ?? [];
            return nums.map((n, k) => make(n, o.x + (c + 0.5) * cell, padding + (slots - nums.length + k + 0.5) * clueCell));
        });
        this.tintClues();
    }

    private tintClues(): void {
        this.rowLabels.forEach((labels, r) => labels.forEach((l) => (l.alpha = this.done.rows[r] ? 0.35 : 1)));
        this.colLabels.forEach((labels, c) => labels.forEach((l) => (l.alpha = this.done.cols[c] ? 0.35 : 1)));
    }

    private drawMarks(): void {
        const { cell, assets } = this.config;
        const g = this.marksLayer.clear();
        this.marks.forEach((m, i) => {
            if (!m) return;
            const { x, y } = this.box(i);
            if (m === 1) g.rect(x + 1, y + 1, cell - 2, cell - 2).fill(assets.filled);
            else {
                const k = cell * 0.28;
                g.moveTo(x + k, y + k).lineTo(x + cell - k, y + cell - k).moveTo(x + cell - k, y + k).lineTo(x + k, y + cell - k).stroke({ color: assets.cross, width: Math.max(1.5, cell * 0.08) });
            }
        });
    }

    private drawPreview(cells: number[]): void {
        const { cell, assets } = this.config;
        const g = this.previewLayer.clear();
        for (const i of cells) {
            const { x, y } = this.box(i);
            g.rect(x + 1, y + 1, cell - 2, cell - 2).fill({ color: assets.preview, alpha: 0.5 });
        }
        if (cells.length) {
            this.previewLayer.alpha = 0.6;
            void tween(this.previewLayer, { alpha: 1 }, 120, ease.outQuad).done;
        }
    }

    private cellAt(e: FederatedPointerEvent): number | null {
        const { rows, cols, cell } = this.config;
        const o = this.start;
        const p = this.toLocal(e.global);
        const c = Math.floor((p.x - o.x) / cell);
        const r = Math.floor((p.y - o.y) / cell);
        return c < 0 || c >= cols || r < 0 || r >= rows ? null : r * cols + c;
    }

    /** The square a slide reaches, held to the start's row or column (whichever it strays from less). */
    private along(from: number, to: number): number {
        const { cols } = this.config;
        const dr = Math.abs(Math.floor(to / cols) - Math.floor(from / cols));
        const dc = Math.abs((to % cols) - (from % cols));
        return dc >= dr ? Math.floor(from / cols) * cols + (to % cols) : Math.floor(to / cols) * cols + (from % cols);
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const i = this.cellAt(e);
        if (i !== null) this.drag = { from: i, last: i };
    }

    private onMove(e: FederatedPointerEvent): void {
        if (!this.drag || !this.tapsOn) return;
        const i = this.cellAt(e);
        if (i === null) return;
        const to = this.along(this.drag.from, i);
        if (to === this.drag.last) return;
        this.drag.last = to;
        this.notify('sweep', { from: this.drag.from, to });
    }

    private onUp(): void {
        const drag = this.drag;
        this.drag = null;
        if (!drag || !this.tapsOn) return;
        if (drag.last === drag.from) this.notify('tap', drag.from);
        else this.notify('stroke', { from: drag.from, to: drag.last });
    }
}
