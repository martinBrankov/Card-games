import { Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type SnakeDir = 'up' | 'down' | 'left' | 'right';

export interface SnakeFieldConfig {
    transparent: boolean;
    cols: number;
    rows: number;
    /** Px a square. */
    cell: number;
    padding: number;
    /** The edges lead round (drawn as an open, dashed edge). */
    wrap: boolean;
    /** A slide longer than this, px, turns. */
    swipe: number;
    assets: {
        snakeLawnImage: string | null;
        snakeHeadImage: string | null;
        snakeAppleImage: string | null;
        snakeBodyImage: string | null;
        field: number;
        fieldAlt: number;
        edge: number;
        body: number;
        bodyEdge: number;
        head: number;
        food: number;
        leaf: number;
        gem: number;
        stone: number;
        over: number;
    };
}

export interface SnakeFieldCommands {
    setSize: { cols: number; rows: number; wrap: boolean };
    /** The snake (squares, head first) and where it heads, the food, the gem (or −1), the stones. */
    setState: { snake: number[]; dir: SnakeDir; food: number; gem: number; stones: number[] };
    setOver: boolean;
    setInteractive: boolean;
}

export interface SnakeFieldOutput {
    /** A finger slid this way on the field. */
    swipe: SnakeDir;
}

const DEFAULTS: SnakeFieldConfig = {
    transparent: false,
    cols: 16,
    rows: 18,
    cell: 22,
    padding: 6,
    wrap: false,
    swipe: 18,
    assets: {
        snakeLawnImage: null,
        snakeHeadImage: null,
        snakeAppleImage: null,
        snakeBodyImage: null,
        field: 0x13261a,
        fieldAlt: 0x16301f,
        edge: 0xc9a24b,
        body: 0x3fa34d,
        bodyEdge: 0x1f5a28,
        head: 0x56c463,
        food: 0xe53935,
        leaf: 0x7cb342,
        gem: 0x4fc3f7,
        stone: 0x6d6a64,
        over: 0x000000,
    },
};

/**
 * The field of a snake game (Змия): a chequered meadow, the snake as one thick rounded line (broken where it goes
 * round the edge) with a head that looks where it goes, an apple, a gem, stones. A slide of the finger on the field
 * gives the way; the game decides. Origin = top-left.
 */
export class SnakeField extends Component<SnakeFieldConfig, SnakeFieldCommands, SnakeFieldOutput> {
    private readonly back = new Graphics();
    private readonly things = new Graphics();
    private readonly body = new Graphics();
    private readonly shade = new Graphics();
    private state: SnakeFieldCommands['setState'] = { snake: [], dir: 'right', food: -1, gem: -1, stones: [] };
    private over = false;
    private tapsOn = true;
    private finger: { x: number; y: number; used: boolean } | null = null;

    constructor(settings?: Settings<SnakeFieldConfig>, context?: ComponentContext) {
        super('SnakeField', DEFAULTS, settings, context);
        this.addChild(this.back, this.things, this.body, this.shade);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            if (!this.tapsOn) return;
            const p = this.toLocal(e.global);
            this.finger = { x: p.x, y: p.y, used: false };
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', () => (this.finger = null));
        this.on('pointerupoutside', () => (this.finger = null));
        this.onCommand('setSize', (size) => this.configure(size));
        this.onCommand('setState', (state) => {
            this.state = { ...state, snake: [...state.snake], stones: [...state.stones] };
            this.drawThings();
            this.drawSnake();
        });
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
        return this.config.cols * this.config.cell + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.config.rows * this.config.cell + this.config.padding * 2;
    }

    private centre(cell: number): { x: number; y: number } {
        const { cols, cell: c, padding } = this.config;
        return { x: padding + (cell % cols) * c + c / 2, y: padding + Math.floor(cell / cols) * c + c / 2 };
    }

    protected render(): void {
        const { cols, rows, cell, padding, assets, wrap } = this.config;
        const g = this.back.clear().roundRect(0, 0, this.layoutWidth, this.layoutHeight, 10).fill({ color: assets.field, alpha: this.config.transparent ? 0.44 : 1 });
        const lawn = this.loadedTexture(assets.snakeLawnImage);
        if (lawn) g.texture(lawn, 0xffffff, padding, padding, cols * cell, rows * cell);
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if ((x + y) % 2) g.rect(padding + x * cell, padding + y * cell, cell, cell).fill({ color: assets.fieldAlt, alpha: lawn || this.config.transparent ? 0.18 : 1 });
        if (wrap) {
            // an open edge: dashes, the snake goes through
            const w = this.layoutWidth;
            const h = this.layoutHeight;
            for (let x = 8; x < w - 8; x += 14) g.moveTo(x, 1).lineTo(Math.min(x + 7, w - 8), 1).moveTo(x, h - 1).lineTo(Math.min(x + 7, w - 8), h - 1);
            for (let y = 8; y < h - 8; y += 14) g.moveTo(1, y).lineTo(1, Math.min(y + 7, h - 8)).moveTo(w - 1, y).lineTo(w - 1, Math.min(y + 7, h - 8));
            g.stroke({ color: assets.edge, width: 2, alpha: 0.8 });
        } else g.roundRect(0, 0, this.layoutWidth, this.layoutHeight, 10).stroke({ color: assets.edge, width: 3 });
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        this.drawThings();
        this.drawSnake();
        this.drawShade();
    }

    private drawThings(): void {
        const { cell, assets } = this.config;
        const g = this.things.clear();
        for (const s of this.state.stones) {
            const { x, y } = this.centre(s);
            g.roundRect(x - cell * 0.45, y - cell * 0.42, cell * 0.9, cell * 0.84, cell * 0.25).fill(assets.stone).stroke({ color: 0x000000, width: 1, alpha: 0.4 });
            g.circle(x - cell * 0.15, y - cell * 0.15, cell * 0.12).fill({ color: 0xffffff, alpha: 0.18 });
        }
        if (this.state.food >= 0) {
            const { x, y } = this.centre(this.state.food);
            const apple = this.loadedTexture(assets.snakeAppleImage);
            if (apple) g.texture(apple, 0xffffff, x - cell / 2, y - cell / 2, cell, cell);
            else {
                g.circle(x, y + cell * 0.04, cell * 0.36).fill(assets.food).stroke({ color: 0x000000, width: 1, alpha: 0.35 });
                g.circle(x - cell * 0.12, y - cell * 0.06, cell * 0.09).fill({ color: 0xffffff, alpha: 0.45 });
                g.ellipse(x + cell * 0.12, y - cell * 0.34, cell * 0.14, cell * 0.07).fill(assets.leaf);
            }
        }
        if (this.state.gem >= 0) {
            const { x, y } = this.centre(this.state.gem);
            const r = cell * 0.42;
            g.poly([x, y - r, x + r * 0.85, y, x, y + r, x - r * 0.85, y]).fill(assets.gem).stroke({ color: 0xffffff, width: 1.2, alpha: 0.7 });
            g.poly([x, y - r, x + r * 0.42, y, x, y + r * 0.2, x - r * 0.42, y]).fill({ color: 0xffffff, alpha: 0.3 });
        }
    }

    private drawSnake(): void {
        const { cell, assets } = this.config;
        const g = this.body.clear();
        const snake = this.state.snake;
        if (!snake.length) return;
        const pts = snake.map((s) => this.centre(s));
        // one rounded line, broken where the snake goes round the edge
        const width = cell * 0.74;
        let open = false;
        for (let k = pts.length - 1; k >= 0; k--) {
            const p = pts[k];
            const prev = pts[k + 1];
            const near = prev && Math.abs(prev.x - p.x) + Math.abs(prev.y - p.y) <= cell * 1.01;
            if (!open || !near) {
                if (open) g.stroke({ color: assets.body, width, cap: 'round', join: 'round' });
                g.moveTo(p.x, p.y);
                open = true;
            }
            g.lineTo(p.x + 0.01, p.y);
        }
        g.stroke({ color: assets.body, width, cap: 'round', join: 'round' });
        const scales = this.loadedTexture(assets.snakeBodyImage);
        const face = this.loadedTexture(assets.snakeHeadImage);
        if (scales && face) {
            for (let i = pts.length - 1; i > 0; i--) {
                g.texture(scales, 0xffffff, pts[i].x - cell / 2, pts[i].y - cell / 2, cell, cell);
            }
            const angle = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[this.state.dir];
            g.context.save().translate(pts[0].x, pts[0].y).rotate(angle).texture(face, 0xffffff, -cell * 0.6, -cell / 2, cell * 1.2, cell).restore();
            return;
        }
        // a darker back stripe
        for (let k = 1; k < pts.length; k += 2) g.circle(pts[k].x, pts[k].y, cell * 0.1).fill({ color: assets.bodyEdge, alpha: 0.55 });
        const head = pts[0];
        g.circle(head.x, head.y, cell * 0.44).fill(assets.head).stroke({ color: assets.bodyEdge, width: 1.5 });
        const look = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[this.state.dir];
        const side = [-look[1], look[0]];
        for (const s of [-1, 1]) {
            const ex = head.x + look[0] * cell * 0.14 + side[0] * s * cell * 0.17;
            const ey = head.y + look[1] * cell * 0.14 + side[1] * s * cell * 0.17;
            g.circle(ex, ey, cell * 0.1).fill(0xffffff);
            g.circle(ex + look[0] * cell * 0.04, ey + look[1] * cell * 0.04, cell * 0.05).fill(0x111111);
        }
    }

    private drawShade(): void {
        this.shade.clear();
        if (this.over) this.shade.roundRect(0, 0, this.layoutWidth, this.layoutHeight, 10).fill({ color: this.config.assets.over, alpha: 0.45 });
    }

    /** A slide past the threshold gives its way; the finger can go on and turn again. */
    private onMove(e: FederatedPointerEvent): void {
        const f = this.finger;
        if (!f || !this.tapsOn) return;
        const p = this.toLocal(e.global);
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < this.config.swipe) return;
        const dir: SnakeDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        this.finger = { x: p.x, y: p.y, used: true };
        this.notify('swipe', dir);
    }
}
