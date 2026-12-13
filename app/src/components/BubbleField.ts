import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface BubbleFieldConfig {
    /** Bubbles in a full row. */
    cols: number;
    rows: number;
    /** Px a bubble is wide. */
    unit: number;
    padding: number;
    /** Where the cannon is, in bubbles. */
    cannon: [number, number];
    /** The steepest aim, radians from straight up. */
    maxAngle: number;
    /** Bubbles a second a shot flies. */
    speed: number;
    assets: {
        bubblesOrbImage: string | null;
        back: number;
        edge: number;
        line: number;
        aim: number;
        cannon: number;
        /** The bubbles' colours by colour index. */
        colours: number[];
    };
}

export interface BubbleFieldCommands {
    /** The bubbles: ROWS × COLS colours (−1 empty) and the row shift. */
    setBoard: { board: number[]; parity: number };
    /** The bubble in the cannon and the next one (−1 = none). */
    setLoaded: { current: number; next: number };
    /** A shot's flight (in bubbles) – reported as `landed` when it is over. */
    fire: { path: [number, number][]; colour: number };
    /** Bubbles that pop (where they were, in bubbles). */
    burst: { x: number; y: number; colour: number }[];
    /** Bubbles that fall. */
    fall: { x: number; y: number; colour: number }[];
    setInteractive: boolean;
    setOver: boolean;
}

export interface BubbleFieldOutput {
    /** The finger let go: a shot at this angle (radians from straight up). */
    shoot: number;
    /** A tap on the cannon: swap the two bubbles. */
    swap: void;
    /** A shot's flight is over. */
    landed: void;
}

const DEFAULTS: BubbleFieldConfig = {
    cols: 11,
    rows: 12,
    unit: 32,
    padding: 6,
    cannon: [5.5, 11.6],
    maxAngle: (78 * Math.PI) / 180,
    speed: 26,
    assets: {
        bubblesOrbImage: null,
        back: 0x0b1424,
        edge: 0xc9a24b,
        line: 0xd9534f,
        aim: 0xffffff,
        cannon: 0xc9a24b,
        colours: [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0x8e24aa, 0x00acc1, 0xfb8c00, 0xf06292],
    },
};

const ROW_HEIGHT = Math.sqrt(3) / 2;

/**
 * The field of a bubble shooter (Балончета): bubbles packed like a honeycomb, the line they must not reach, the
 * cannon with the bubble in it and the next one. A finger on the field aims (a dotted line that bounces off a
 * wall) and letting go shoots; a tap on the cannon swaps. Shots fly along the path the game gives; popped bubbles
 * burst, loose ones fall. Origin = top-left.
 */
export class BubbleField extends Component<BubbleFieldConfig, BubbleFieldCommands, BubbleFieldOutput> {
    private readonly back = new Graphics();
    private readonly bubbles = new Graphics();
    private readonly aimLine = new Graphics();
    private readonly cannonLayer = new Graphics();
    private readonly fx = new Container({ label: 'effects' });
    private readonly flying = new Graphics();
    private readonly shade = new Graphics();
    private board: number[] = [];
    private parity = 0;
    private loaded = { current: -1, next: -1 };
    private aiming = false;
    private tapsOn = true;
    private over = false;
    private down: { x: number; y: number } | null = null;

    constructor(settings?: Settings<BubbleFieldConfig>, context?: ComponentContext) {
        super('BubbleField', DEFAULTS, settings, context);
        this.addChild(this.back, this.bubbles, this.aimLine, this.cannonLayer, this.fx, this.flying, this.shade);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', () => this.cancelAim());
        this.onCommand('setBoard', ({ board, parity }) => {
            this.board = [...board];
            this.parity = parity;
            this.drawBubbles();
        });
        this.onCommand('setLoaded', (loaded) => {
            this.loaded = { ...loaded };
            this.drawCannon();
        });
        this.onCommand('fire', ({ path, colour }) => this.fire(path, colour));
        this.onCommand('burst', (list) => list.forEach((b, i) => this.burst(b, i)));
        this.onCommand('fall', (list) => list.forEach((b, i) => this.fall(b, i)));
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.cancelAim();
        });
        this.onCommand('setOver', (over) => {
            this.over = over;
            this.drawShade();
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.cols * this.config.unit + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return (this.config.cannon[1] + 1.1) * this.config.unit + this.config.padding;
    }

    /** Px of a point in bubbles. */
    private px(x: number, y: number): { x: number; y: number } {
        const { unit, padding } = this.config;
        return { x: padding + x * unit, y: padding + y * unit };
    }

    private colour(k: number): number {
        const list = this.config.assets.colours;
        return list[((k % list.length) + list.length) % list.length] ?? 0xffffff;
    }

    protected render(): void {
        const { rows, unit, assets } = this.config;
        const g = this.back.clear().roundRect(0, 0, this.layoutWidth, this.layoutHeight, 10).fill({ color: assets.back, alpha: 0.92 }).stroke({ color: assets.edge, width: 2 });
        // the line the bubbles must not reach (the top of the last row)
        const lineY = this.px(0, (rows - 1) * ROW_HEIGHT).y;
        for (let x = this.config.padding; x < this.layoutWidth - this.config.padding; x += 12) g.moveTo(x, lineY).lineTo(Math.min(x + 6, this.layoutWidth - this.config.padding), lineY);
        g.stroke({ color: assets.line, width: 1.5, alpha: 0.6 });
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        void unit;
        this.drawBubbles();
        this.drawCannon();
        this.drawShade();
    }

    /** One bubble: the colour, a light on the upper left, a darker rim. */
    private bubble(g: Graphics, x: number, y: number, colour: number, scale = 1, alpha = 1): void {
        const r = this.config.unit * 0.47 * scale;
        g.circle(x, y, r).fill({ color: colour, alpha }).stroke({ color: 0x000000, width: 1.2, alpha: 0.35 * alpha });
        const orb = this.loadedTexture(this.config.assets.bubblesOrbImage);
        if (orb && alpha === 1) {
            g.texture(orb, colour, x - r, y - r, r * 2, r * 2);
            return;
        }
        g.circle(x - r * 0.32, y - r * 0.34, r * 0.28).fill({ color: 0xffffff, alpha: 0.45 * alpha });
    }

    private drawBubbles(): void {
        const { cols } = this.config;
        const g = this.bubbles.clear();
        this.board.forEach((v, k) => {
            if (v < 0) return;
            const row = Math.floor(k / cols);
            const col = k % cols;
            const shift = (row + this.parity) % 2 === 1 ? 0.5 : 0;
            const p = this.px(col + 0.5 + shift, row * ROW_HEIGHT + 0.5);
            this.bubble(g, p.x, p.y, this.colour(v));
        });
    }

    private drawCannon(): void {
        const { cannon, unit, assets } = this.config;
        const g = this.cannonLayer.clear();
        const c = this.px(cannon[0], cannon[1]);
        g.circle(c.x, c.y, unit * 0.62).fill({ color: 0x000000, alpha: 0.35 }).stroke({ color: assets.cannon, width: 2.5 });
        if (this.loaded.current >= 0) this.bubble(g, c.x, c.y, this.colour(this.loaded.current));
        const n = this.px(cannon[0] - 2, cannon[1] + 0.2);
        g.circle(n.x, n.y, unit * 0.36).stroke({ color: assets.cannon, width: 1.5, alpha: 0.7 });
        if (this.loaded.next >= 0) this.bubble(g, n.x, n.y, this.colour(this.loaded.next), 0.62);
        // a small swap arrow between them
        g.moveTo(n.x + unit * 0.45, n.y - unit * 0.25).quadraticCurveTo((n.x + c.x) / 2, n.y - unit * 0.75, c.x - unit * 0.7, c.y - unit * 0.25).stroke({ color: assets.cannon, width: 1.5, alpha: 0.7 });
    }

    private drawShade(): void {
        this.shade.clear();
        if (this.over) this.shade.roundRect(0, 0, this.layoutWidth, this.layoutHeight, 10).fill({ color: 0x000000, alpha: 0.45 });
    }

    /** The aim from the cannon towards a point (px), clamped. */
    private angleTo(x: number, y: number): number {
        const c = this.px(this.config.cannon[0], this.config.cannon[1]);
        const a = Math.atan2(x - c.x, c.y - y);
        return Math.max(-this.config.maxAngle, Math.min(this.config.maxAngle, a));
    }

    /** A dotted guide: straight, one bounce off a side wall, up to the ceiling or the first bubble. */
    private drawAim(angle: number): void {
        const { cols, assets, cannon } = this.config;
        const g = this.aimLine.clear();
        let x = cannon[0];
        let y = cannon[1];
        let dx = Math.sin(angle);
        const dy = -Math.cos(angle);
        let bounces = 0;
        const centres = this.board.flatMap((v, k) => {
            if (v < 0) return [];
            const row = Math.floor(k / cols);
            return [[(k % cols) + 0.5 + ((row + this.parity) % 2 === 1 ? 0.5 : 0), row * ROW_HEIGHT + 0.5]];
        });
        for (let s = 0; s < 160 && y > 0.5; s++) {
            x += dx * 0.18;
            y += dy * 0.18;
            if (x < 0.5 || x > cols - 0.5) {
                if (bounces++ >= 1) break;
                x = x < 0.5 ? 1 - x : 2 * (cols - 0.5) - x;
                dx = -dx;
            }
            // the guide ends at the first bubble in the way
            if (centres.some(([bx, by]) => (bx - x) ** 2 + (by - y) ** 2 < 0.8 ** 2)) break;
            if (s % 3 === 0) {
                const p = this.px(x, y);
                g.circle(p.x, p.y, 2.2).fill({ color: assets.aim, alpha: 0.75 - s * 0.003 });
            }
        }
    }

    private nearCannon(x: number, y: number): boolean {
        const c = this.px(this.config.cannon[0], this.config.cannon[1]);
        const n = this.px(this.config.cannon[0] - 2, this.config.cannon[1] + 0.2);
        const r = this.config.unit * 0.8;
        return Math.hypot(x - c.x, y - c.y) < r || Math.hypot(x - n.x, y - n.y) < r;
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        this.down = { x: p.x, y: p.y };
        if (this.nearCannon(p.x, p.y)) return;
        this.aiming = true;
        this.drawAim(this.angleTo(p.x, p.y));
    }

    private onMove(e: FederatedPointerEvent): void {
        if (!this.down || !this.tapsOn) return;
        const p = this.toLocal(e.global);
        if (!this.aiming && Math.hypot(p.x - this.down.x, p.y - this.down.y) > 12) this.aiming = true;
        if (this.aiming) this.drawAim(this.angleTo(p.x, p.y));
    }

    private onUp(e: FederatedPointerEvent): void {
        const down = this.down;
        const aiming = this.aiming;
        this.cancelAim();
        if (!down || !this.tapsOn) return;
        const p = this.toLocal(e.global);
        if (!aiming && this.nearCannon(p.x, p.y)) {
            this.notify('swap');
            return;
        }
        const c = this.px(this.config.cannon[0], this.config.cannon[1]);
        if (p.y > c.y - this.config.unit * 0.3) return;
        this.notify('shoot', this.angleTo(p.x, p.y));
    }

    private cancelAim(): void {
        this.down = null;
        this.aiming = false;
        this.aimLine.clear();
    }

    /** The bubble flies along the path at a steady speed; then `landed`. */
    private fire(path: [number, number][], colour: number): void {
        const pts = path.map(([x, y]) => this.px(x, y));
        const lengths = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
        const total = lengths.reduce((a, b) => a + b, 0);
        const progress = { t: 0 };
        const draw = () => {
            let d = progress.t * total;
            let k = 0;
            while (k < lengths.length - 1 && d > lengths[k]) d -= lengths[k++];
            const a = pts[k];
            const b = pts[k + 1] ?? a;
            const f = lengths[k] ? Math.min(1, d / lengths[k]) : 1;
            this.flying.clear();
            this.bubble(this.flying, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, this.colour(colour));
        };
        this.loaded = { current: -1, next: this.loaded.next };
        this.drawCannon();
        draw();
        const ms = (total / this.config.unit / this.config.speed) * 1000;
        void tween(progress, { t: 1 }, ms, ease.linear, draw).done.then(() => {
            if (this.destroyed) return;
            this.flying.clear();
            this.notify('landed');
        });
    }

    private burst(b: { x: number; y: number; colour: number }, i: number): void {
        const p = this.px(b.x, b.y);
        const g = new Graphics();
        this.bubble(g, 0, 0, this.colour(b.colour));
        g.position.set(p.x, p.y);
        this.fx.addChild(g);
        const delay = i * 25;
        setTimeout(() => {
            if (g.destroyed) return;
            void tween(g.scale, { x: 1.5, y: 1.5 }, 160, ease.outQuad);
            void tween(g, { alpha: 0 }, 180, ease.outQuad).done.then(() => g.destroy());
        }, delay);
    }

    private fall(b: { x: number; y: number; colour: number }, i: number): void {
        const p = this.px(b.x, b.y);
        const g = new Graphics();
        this.bubble(g, 0, 0, this.colour(b.colour));
        g.position.set(p.x, p.y);
        this.fx.addChild(g);
        const drift = ((i % 5) - 2) * 6;
        void tween(g, { y: this.layoutHeight + 20, x: p.x + drift }, 520 + (i % 4) * 40, ease.inQuad);
        void tween(g, { alpha: 0.2 }, 600, ease.inQuad).done.then(() => g.destroy());
    }
}
