import { Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface LineBoardConfig {
    /** Squares a side. */
    size: number;
    /** The board's side, px (the squares fit it). */
    side: number;
    padding: number;
    assets: {
        bubblesOrbImage: string | null;
        board: number;
        boardEdge: number;
        grid: number;
        /** The colour of each pair, in order. */
        colours: number[];
    };
}

export interface LineBoardCommands {
    /** Another size (a new level). */
    setSize: number;
    /** The pairs' dots: square → colour index. */
    setDots: { cell: number; colour: number }[];
    /** Each colour's line (squares in order); [] = none. */
    setLines: number[][];
    /** Colours whose line joins its dots (their dots get a ring). */
    setJoined: number[];
    setInteractive: boolean;
}

export interface LineBoardOutput {
    /** A finger went down on a square. */
    down: number;
    /** The finger moved into a square (squares in between come one by one). */
    enter: number;
    /** The finger was lifted. */
    up: void;
}

const DEFAULTS: LineBoardConfig = {
    size: 5,
    side: 360,
    padding: 8,
    assets: {
        bubblesOrbImage: null,
        board: 0x0e1418,
        boardEdge: 0xc9a24b,
        grid: 0x2a3640,
        colours: [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xd81b60, 0x795548, 0xc0ca33],
    },
};

/**
 * A board of coloured dot pairs and the lines drawn between them (Свържи цветовете): thick round lines through
 * the squares' centres, the squares a line fills tinted in its colour, joined pairs' dots ringed. It only
 * reports the finger (down / enter / up by square); the game decides what that does. Origin = top-left.
 */
export class LineBoard extends Component<LineBoardConfig, LineBoardCommands, LineBoardOutput> {
    private readonly back = new Graphics();
    private readonly fills = new Graphics();
    private readonly linesLayer = new Graphics();
    private readonly dotsLayer = new Graphics();
    private dots: { cell: number; colour: number }[] = [];
    private lines: number[][] = [];
    private joined: number[] = [];
    private last: number | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<LineBoardConfig>, context?: ComponentContext) {
        super('LineBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.fills, this.linesLayer, this.dotsLayer);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('pointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', () => this.onUp());
        this.on('pointerupoutside', () => this.onUp());
        this.onCommand('setSize', (size) => this.configure({ size }));
        this.onCommand('setDots', (dots) => {
            this.dots = dots.map((d) => ({ ...d }));
            this.drawPieces();
        });
        this.onCommand('setLines', (lines) => {
            this.lines = lines.map((l) => [...l]);
            this.drawPieces();
        });
        this.onCommand('setJoined', (joined) => {
            this.joined = [...joined];
            this.drawPieces();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.side;
    }

    get layoutHeight(): number {
        return this.config.side;
    }

    private get cell(): number {
        return (this.config.side - this.config.padding * 2) / this.config.size;
    }

    private centre(i: number): { x: number; y: number } {
        const { size, padding } = this.config;
        const c = this.cell;
        return { x: padding + (i % size) * c + c / 2, y: padding + Math.floor(i / size) * c + c / 2 };
    }

    private colour(k: number): number {
        const list = this.config.assets.colours;
        return list[k % list.length] ?? 0xffffff;
    }

    protected render(): void {
        const { size, side, padding, assets } = this.config;
        const c = this.cell;
        const g = this.back.clear().roundRect(0, 0, side, side, 12).fill(assets.board).stroke({ color: assets.boardEdge, width: 2 });
        for (let k = 0; k <= size; k++) {
            g.moveTo(padding + k * c, padding).lineTo(padding + k * c, side - padding);
            g.moveTo(padding, padding + k * c).lineTo(side - padding, padding + k * c);
        }
        g.stroke({ color: assets.grid, width: 1.2 });
        this.hitArea = new Rectangle(0, 0, side, side);
        this.drawPieces();
    }

    private drawPieces(): void {
        const c = this.cell;
        const t = this.fills.clear();
        const l = this.linesLayer.clear();
        const d = this.dotsLayer.clear();
        const { padding, size } = this.config;
        this.lines.forEach((line, k) => {
            if (!line.length) return;
            const colour = this.colour(k);
            for (const cell of line) t.rect(padding + (cell % size) * c + 1, padding + Math.floor(cell / size) * c + 1, c - 2, c - 2).fill({ color: colour, alpha: 0.22 });
            if (line.length < 2) return;
            const p0 = this.centre(line[0]);
            l.moveTo(p0.x, p0.y);
            for (const cell of line.slice(1)) {
                const p = this.centre(cell);
                l.lineTo(p.x, p.y);
            }
            l.stroke({ color: colour, width: c * 0.32, cap: 'round', join: 'round' });
        });
        for (const dot of this.dots) {
            const { x, y } = this.centre(dot.cell);
            d.circle(x, y, c * 0.34).fill(this.colour(dot.colour));
            const orb = this.loadedTexture(this.config.assets.bubblesOrbImage);
            if (orb) d.texture(orb, this.colour(dot.colour), x - c * 0.34, y - c * 0.34, c * 0.68, c * 0.68);
            d.circle(x - c * 0.1, y - c * 0.1, c * 0.1).fill({ color: 0xffffff, alpha: 0.35 });
            if (this.joined.includes(dot.colour)) d.circle(x, y, c * 0.4).stroke({ color: 0xffffff, width: 2.5, alpha: 0.9 });
        }
    }

    private cellAt(e: FederatedPointerEvent): number | null {
        const { size, padding } = this.config;
        const p = this.toLocal(e.global);
        const col = Math.floor((p.x - padding) / this.cell);
        const row = Math.floor((p.y - padding) / this.cell);
        return col < 0 || col >= size || row < 0 || row >= size ? null : row * size + col;
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const cell = this.cellAt(e);
        if (cell === null) return;
        this.last = cell;
        this.notify('down', cell);
    }

    /** Into a new square; a jump over squares comes as the squares in between (across first, then down). */
    private onMove(e: FederatedPointerEvent): void {
        if (this.last === null || !this.tapsOn) return;
        const cell = this.cellAt(e);
        if (cell === null || cell === this.last) return;
        const { size } = this.config;
        let r = Math.floor(this.last / size);
        let col = this.last % size;
        const tr = Math.floor(cell / size);
        const tc = cell % size;
        while (col !== tc) {
            col += Math.sign(tc - col);
            this.notify('enter', r * size + col);
        }
        while (r !== tr) {
            r += Math.sign(tr - r);
            this.notify('enter', r * size + col);
        }
        this.last = cell;
    }

    private onUp(): void {
        if (this.last === null) return;
        this.last = null;
        this.notify('up');
    }
}
