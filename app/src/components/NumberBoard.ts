import { Container, Graphics, NineSliceSprite, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/**
 * How a number looks: `idle` not chosen, `picked` chosen by the player, `hit` chosen and drawn,
 * `drawn` drawn but not chosen, `marked` daubed (bingo).
 */
export type NumberState = 'idle' | 'picked' | 'hit' | 'drawn' | 'marked';

/** A framed picture around the board: its 9-slice edges and where its window starts, in texture points; `scale` = px per point. */
export interface NumberBoardFrame {
    picture: string | null;
    slice: [number, number, number, number];
    window: [number, number, number, number];
    scale: number;
}

export interface NumberBoardConfig {
    columns: number;
    rows: number;
    /** The number of each cell, row by row; null = a free cell (the star in the middle of a bingo card). */
    numbers: (number | null)[];
    /** A cell, px, and the space between cells. */
    cell: number;
    gap: number;
    /** A wider gap after every this many columns (two bingo cards side by side); 0 = none. */
    splitEvery: number;
    split: number;
    /** Letters over the columns (Б И Н Г О); [] = no header row. */
    headers: string[];
    frame: NumberBoardFrame | null;
    /** Space between the frame's window and the cells, px. */
    padding: number;
    assets: {
        /** A tile picture per state (missing → `idle`'s, or drawn). */
        tiles: Partial<Record<NumberState, string | null>>;
        /** Over a marked cell (an ink blot). */
        daub: string | null;
        /** Round a cell of a winning line. */
        win: string | null;
        /** Drawn tiles per state, the text per state, the header and the free cell. */
        colors: Record<NumberState, number>;
        text: Record<NumberState, number>;
        header: number;
        free: string;
        back: number;
    };
}

export interface NumberBoardCommands {
    setNumbers: (number | null)[];
    /** The state of every cell (by cell index); cells not listed are idle. */
    setStates: Record<number, NumberState>;
    /** The cells of winning lines (gold frames); [] = none. */
    setWinning: number[];
    /** Cells that need one more number (a soft pulse); [] = none. */
    setWaiting: number[];
    setEnabled: boolean;
}

export interface NumberBoardOutput {
    /** A cell was tapped (its index). */
    tap: number;
}


const DEFAULTS: NumberBoardConfig = {
    columns: 10,
    rows: 8,
    numbers: Array.from({ length: 80 }, (_, i) => i + 1),
    cell: 34,
    gap: 3,
    splitEvery: 0,
    split: 12,
    headers: [],
    frame: null,
    padding: 6,
    assets: {
        tiles: {},
        daub: null,
        win: null,
        colors: { idle: 0x101a3a, picked: 0x1f3fa8, hit: 0xe0a030, drawn: 0x101a3a, marked: 0xf3e6c4 },
        text: { idle: 0xc8cde8, picked: 0xffffff, hit: 0x2b1a0a, drawn: 0xffd36a, marked: 0x7a1020 },
        header: 0xffd36a,
        free: '★',
        back: 0x0a1028,
    },
};

/**
 * A board of numbered tiles (Кено: 80 numbers; Бинго: cards of 5 × 5 under Б И Н Г О): every cell a
 * tile picture by its state (idle, picked, hit, drawn, marked), an ink blot on daubed cells, gold frames
 * on winning lines, a soft pulse on cells one number from a win. Taps come out as the cell's index.
 * A framed picture (9-sliced) can surround it. Origin = top-left.
 */
export class NumberBoard extends Component<NumberBoardConfig, NumberBoardCommands, NumberBoardOutput> {
    private readonly back = new Graphics();
    private frameView: NineSliceSprite | null = null;
    private readonly cells = new Container({ label: 'cells' });
    private readonly overlay = new Container({ label: 'overlay' });
    private views: Container[] = [];
    private states: Record<number, NumberState> = {};
    private winning: number[] = [];
    private waiting = new Set<number>();
    private enabled = true;
    private start = { x: 0, y: 0 };
    private size = { width: 0, height: 0 };

    constructor(settings?: Settings<NumberBoardConfig>, context?: ComponentContext) {
        super('NumberBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.cells, this.overlay);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.tap(e));
        this.onCommand('setNumbers', (numbers) => this.configure({ numbers }));
        this.onCommand('setStates', (states) => this.setStates(states));
        this.onCommand('setWinning', (cells) => {
            this.winning = cells;
            this.drawOverlay();
        });
        this.onCommand('setWaiting', (cells) => {
            this.waiting = new Set(cells);
            this.drawOverlay();
        });
        this.onCommand('setEnabled', (on) => {
            this.enabled = on;
            this.cursor = on ? 'pointer' : 'default';
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.size.width;
    }

    get layoutHeight(): number {
        return this.size.height;
    }

    /** Where cell `index` is (its top-left, px). */
    private cellAt(index: number): { x: number; y: number } {
        const { columns, cell, gap, splitEvery, split, headers } = this.config;
        const c = index % columns;
        const r = Math.floor(index / columns);
        const splits = splitEvery > 0 ? Math.floor(c / splitEvery) : 0;
        const header = headers.length ? cell * 0.72 + gap : 0;
        return { x: this.start.x + c * (cell + gap) + splits * split, y: this.start.y + header + r * (cell + gap) };
    }

    protected render(): void {
        const { columns, rows, cell, gap, splitEvery, split, headers, frame, padding, assets } = this.config;
        const splits = splitEvery > 0 ? Math.ceil(columns / splitEvery) - 1 : 0;
        const gridW = columns * cell + (columns - 1) * gap + splits * split;
        const gridH = (headers.length ? cell * 0.72 + gap : 0) + rows * cell + (rows - 1) * gap;
        this.frameView?.destroy();
        this.frameView = null;
        const texture = frame ? this.loadedTexture(frame.picture) : null;
        if (frame && texture) {
            const [wl, wt, wr, wb] = frame.window.map((v) => v * frame.scale);
            const width = gridW + wl + wr + padding * 2;
            const height = gridH + wt + wb + padding * 2;
            const [l, t, r, b] = frame.slice;
            const view = new NineSliceSprite({ texture, leftWidth: l, topHeight: t, rightWidth: r, bottomHeight: b });
            view.width = width / frame.scale;
            view.height = height / frame.scale;
            view.scale.set(frame.scale);
            this.addChildAt(view, 1);
            this.frameView = view;
            this.start = { x: wl + padding, y: wt + padding };
            this.size = { width, height };
            this.back.clear().rect(wl, wt, gridW + padding * 2, gridH + padding * 2).fill(assets.back);
        } else {
            this.start = { x: padding, y: padding };
            this.size = { width: gridW + padding * 2, height: gridH + padding * 2 };
            this.back.clear().roundRect(0, 0, this.size.width, this.size.height, 10).fill(assets.back).stroke({ color: 0xc9a24b, width: 2 });
        }
        this.hitArea = new Rectangle(0, 0, this.size.width, this.size.height);
        // headers over the columns
        for (const child of this.cells.removeChildren()) child.destroy({ children: true });
        headers.forEach((text, c) => {
            const { x, y } = this.cellAt(c);
            const label = this.make(Label, { texts: { text }, size: cell * 0.56, weight: '800', font: 'serif', color: assets.header, anchorX: 0.5, anchorY: 0.5 });
            label.position.set(x + cell / 2, y - gap - cell * 0.36);
            this.cells.addChild(label);
        });
        this.views = Array.from({ length: columns * rows }, (_, i) => {
            const view = new Container({ label: `cell${i}` });
            const { x, y } = this.cellAt(i);
            view.position.set(x + cell / 2, y + cell / 2);
            this.cells.addChild(view);
            return view;
        });
        this.views.forEach((_, i) => this.drawCell(i));
        this.drawOverlay();
    }

    private setStates(states: Record<number, NumberState>): void {
        const before = this.states;
        this.states = { ...states };
        this.views.forEach((view, i) => {
            const was = before[i] ?? 'idle';
            const now = this.states[i] ?? 'idle';
            if (was === now) return;
            this.drawCell(i);
            if (now === 'hit' || now === 'marked' || now === 'drawn') {
                view.scale.set(1.25);
                tween(view.scale, { x: 1, y: 1 }, 220, ease.outBack);
            }
        });
    }

    private drawCell(i: number): void {
        const view = this.views[i];
        if (!view) return;
        for (const child of view.removeChildren()) child.destroy({ children: true });
        const { cell, numbers, assets } = this.config;
        const state = this.states[i] ?? 'idle';
        const number = numbers[i];
        const tile = this.loadedTexture(assets.tiles[state] ?? (state === 'drawn' || state === 'marked' ? assets.tiles.idle : null));
        if (tile) {
            const sprite = new Sprite(tile);
            sprite.anchor.set(0.5);
            sprite.width = cell;
            sprite.height = cell;
            view.addChild(sprite);
        } else {
            view.addChild(new Graphics().roundRect(-cell / 2, -cell / 2, cell, cell, cell * 0.16).fill(assets.colors[state]).stroke({ color: 0xc9a24b, width: 1.2, alpha: 0.8 }));
        }
        if (state === 'drawn') view.addChild(new Graphics().circle(0, 0, cell * 0.36).stroke({ color: assets.text.drawn, width: 1.6, alpha: 0.9 }));
        const text = number === null ? assets.free : String(number ?? '');
        view.addChild(this.make(Label, { texts: { text }, size: cell * (text.length > 2 ? 0.36 : 0.44), weight: '800', font: 'serif', color: assets.text[state], anchorX: 0.5, anchorY: 0.5 }));
        if (state === 'marked' && number !== null) {
            const daub = this.loadedTexture(assets.daub);
            if (daub) {
                const sprite = new Sprite(daub);
                sprite.anchor.set(0.5);
                sprite.width = cell * 0.92;
                sprite.height = cell * 0.92;
                sprite.alpha = 0.82;
                view.addChild(sprite);
            } else {
                view.addChild(new Graphics().circle(0, 0, cell * 0.4).fill({ color: 0xc0102a, alpha: 0.5 }));
            }
        }
    }

    private drawOverlay(): void {
        for (const child of this.overlay.removeChildren()) child.destroy({ children: true });
        const { cell, assets } = this.config;
        const win = this.loadedTexture(assets.win);
        for (const i of this.winning) {
            const { x, y } = this.cellAt(i);
            if (win) {
                const sprite = new Sprite(win);
                sprite.anchor.set(0.5);
                sprite.width = cell * 1.08;
                sprite.height = cell * 1.08;
                sprite.position.set(x + cell / 2, y + cell / 2);
                this.overlay.addChild(sprite);
            } else {
                this.overlay.addChild(new Graphics().roundRect(x - 1, y - 1, cell + 2, cell + 2, cell * 0.18).stroke({ color: 0xffd36a, width: 3 }));
            }
        }
        for (const i of this.waiting) {
            const { x, y } = this.cellAt(i);
            const ring = new Graphics().roundRect(x + 1, y + 1, cell - 2, cell - 2, cell * 0.16).stroke({ color: 0xffe08a, width: 2 });
            this.overlay.addChild(ring);
            const blink = async () => {
                while (!ring.destroyed) {
                    await tween(ring, { alpha: 0.2 }, 520, ease.inOutQuad).done;
                    if (ring.destroyed) return;
                    await tween(ring, { alpha: 1 }, 520, ease.inOutQuad).done;
                }
            };
            blink();
        }
    }

    private tap(e: FederatedPointerEvent): void {
        if (!this.enabled) return;
        const p = e.getLocalPosition(this);
        const { cell } = this.config;
        const index = this.views.findIndex((_, i) => {
            const { x, y } = this.cellAt(i);
            return p.x >= x && p.x < x + cell && p.y >= y && p.y < y + cell;
        });
        if (index >= 0) this.notify('tap', index);
    }
}
