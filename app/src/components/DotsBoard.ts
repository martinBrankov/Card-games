import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DotsBoardConfig {
    /** Boxes across and down. */
    cols: number;
    rows: number;
    /** Distance between dots, px. */
    cell: number;
    padding: number;
    /** What a box of each player shows (1 = the player, 2 = the bot). */
    texts: { owners: [string, string] };
    assets: {
        board: number;
        boardEdge: number;
        dot: number;
        ghost: number;
        /** Colours of player 1 and 2. */
        players: [number, number];
        last: number;
    };
}

export interface DotsState {
    /** Owner of every line (0 = not drawn): first the across lines row by row ((rows + 1) × cols), then the down lines (rows × (cols + 1)). */
    lines: number[];
    /** Owner of every box (0 = open), reading order. */
    boxes: number[];
}

export interface DotsBoardCommands {
    setState: DotsState;
    /** The last line drawn (it pulses), or none. */
    setLast: number | null;
    setInteractive: boolean;
}

export interface DotsBoardOutput {
    /** A line between two neighbouring dots was tapped (its number, see `DotsState.lines`). */
    tap: number;
}

const DEFAULTS: DotsBoardConfig = {
    cols: 5,
    rows: 5,
    cell: 64,
    padding: 22,
    texts: { owners: ['Т', 'Г'] },
    assets: { board: 0x10241a, boardEdge: 0xc9a24b, dot: 0xf0c96e, ghost: 0x3f5a48, players: [0xd9534f, 0x4a90d9], last: 0xffffff },
};

/**
 * The board of „Точки и квадратчета“: a grid of golden dots; lines between neighbours are drawn in the
 * colour of who drew them, and a closed box is filled with its owner's colour and letter. The game
 * gives the lines and boxes; a tap near the middle of a free line comes out as its number.
 * Origin = top-left.
 */
export class DotsBoard extends Component<DotsBoardConfig, DotsBoardCommands, DotsBoardOutput> {
    private readonly back = new Graphics();
    private readonly fills = new Graphics();
    private readonly linesG = new Graphics();
    private readonly dots = new Graphics();
    private readonly letters = new Container({ label: 'letters' });
    private state: DotsState = { lines: [], boxes: [] };
    private last: number | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<DotsBoardConfig>, context?: ComponentContext) {
        super('DotsBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.fills, this.letters, this.linesG, this.dots);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setState', (state) => {
            const before = this.state.boxes;
            this.state = { lines: [...state.lines], boxes: [...state.boxes] };
            this.draw(before);
        });
        this.onCommand('setLast', (last) => {
            this.last = last;
            this.draw(this.state.boxes);
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.cols * this.config.cell + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.config.rows * this.config.cell + this.config.padding * 2;
    }

    private get across(): number {
        return (this.config.rows + 1) * this.config.cols;
    }

    /** The two ends of a line. */
    private ends(line: number): [{ x: number; y: number }, { x: number; y: number }] {
        const { cols, cell, padding } = this.config;
        const dot = (r: number, c: number) => ({ x: padding + c * cell, y: padding + r * cell });
        if (line < this.across) {
            const r = Math.floor(line / cols);
            const c = line % cols;
            return [dot(r, c), dot(r, c + 1)];
        }
        const k = line - this.across;
        const r = Math.floor(k / (cols + 1));
        const c = k % (cols + 1);
        return [dot(r, c), dot(r + 1, c)];
    }

    protected render(): void {
        const { rows, cols, cell, padding, assets } = this.config;
        const W = this.layoutWidth;
        const H = this.layoutHeight;
        this.back.clear().roundRect(0, 4, W, H, 14).fill({ color: 0x000000, alpha: 0.35 }).roundRect(0, 0, W, H, 14).fill(assets.board).stroke({ color: assets.boardEdge, width: 2 });
        const d = this.dots.clear();
        for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) d.circle(padding + c * cell, padding + r * cell, 5).fill(assets.dot);
        this.hitArea = new Rectangle(0, 0, W, H);
        this.draw(this.state.boxes);
    }

    private draw(before: number[]): void {
        const { cols, cell, padding, assets, texts } = this.config;
        const total = this.across + this.config.rows * (cols + 1);
        const g = this.linesG.clear();
        for (let line = 0; line < total; line++) {
            const owner = this.state.lines[line] ?? 0;
            const [a, b] = this.ends(line);
            if (!owner) {
                g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: assets.ghost, width: 2, alpha: 0.6 });
                continue;
            }
            g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: assets.players[owner - 1], width: 6, cap: 'round' });
            if (line === this.last) g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: assets.last, width: 2, cap: 'round', alpha: 0.8 });
        }
        const f = this.fills.clear();
        for (const child of this.letters.removeChildren()) child.destroy();
        this.state.boxes.forEach((owner, i) => {
            if (!owner) return;
            const x = padding + (i % cols) * cell;
            const y = padding + Math.floor(i / cols) * cell;
            f.roundRect(x + 4, y + 4, cell - 8, cell - 8, 6).fill({ color: assets.players[owner - 1], alpha: 0.35 });
            const label = this.make(Label, { texts: { text: texts.owners[owner - 1] }, size: Math.round(cell * 0.42), weight: '700', color: assets.players[owner - 1], font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            label.position.set(x + cell / 2, y + cell / 2);
            this.letters.addChild(label);
            if (!before[i]) {
                label.scale.set(0.2);
                void tween(label.scale, { x: 1, y: 1 }, 260, ease.outBack).done;
            }
        });
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        const total = this.across + this.config.rows * (this.config.cols + 1);
        let best = -1;
        let bestDistance = this.config.cell * 0.42;
        for (let line = 0; line < total; line++) {
            if (this.state.lines[line]) continue;
            const [a, b] = this.ends(line);
            const d = Math.hypot(p.x - (a.x + b.x) / 2, p.y - (a.y + b.y) / 2);
            if (d < bestDistance) {
                best = line;
                bestDistance = d;
            }
        }
        if (best >= 0) this.notify('tap', best);
    }
}
