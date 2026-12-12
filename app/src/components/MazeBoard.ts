import { Container, Graphics, Rectangle, Sprite, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface MazeLayout {
    cols: number;
    rows: number;
    /** Each cell's wall bits: 1 north, 2 east, 4 south, 8 west. */
    walls: number[];
    goal: number;
    /** The animal (asset alias) and the goal (asset alias); without pictures a ball and a star are drawn. */
    hero: string | null;
    goalImage: string | null;
}

export interface MazeBoardConfig {
    width: number;
    height: number;
    assets: {
        hedge: number;
        hedgeDark: number;
        path: number;
        trail: number;
        hero: number;
        star: number;
    };
}

export interface MazeBoardCommands {
    setMaze: MazeLayout;
    /** The way walked (the last cell is where the animal is). */
    setTrail: number[];
    /** A hedge in the way: the animal shakes. */
    bump: void;
    celebrate: void;
    setInteractive: boolean;
}

export interface MazeBoardOutput {
    /** The cell under the finger (on press and whenever it changes while dragging). */
    reach: number;
}

const DEFAULTS: MazeBoardConfig = {
    width: 360,
    height: 420,
    assets: { hedge: 0x5fa64b, hedgeDark: 0x3f7a33, path: 0xf4e2b8, trail: 0xe0a82e, hero: 0xf5a623, star: 0xfdd835 },
};

/** Hedges are this part of a cell; a step's glide, ms; how long the confetti falls. */
const HEDGE = 0.24;
const STEP_MS = 90;
const CONFETTI_MS = 1500;

/**
 * A garden maze for small children: green hedges with leafy dots, sandy paths, a gold trail of the way walked, the
 * animal (a picture) and the gold star at the goal. The finger's cell is `reach` – on press and while dragging; the
 * game answers with the trail (the animal glides along it) or a `bump` (it shakes). `celebrate` throws confetti and
 * the animal hops. The maze is centred, its cells square. Origin = top-left.
 */
export class MazeBoard extends Component<MazeBoardConfig, MazeBoardCommands, MazeBoardOutput> {
    private readonly ground = new Graphics();
    private readonly trailLine = new Graphics();
    private readonly goalView = new Container({ label: 'goal' });
    private readonly heroView = new Container({ label: 'hero' });
    private readonly fx = new Container({ label: 'fx' });
    private layout: MazeLayout | null = null;
    private cell = 40;
    private corner = { x: 0, y: 0 };
    private trail: number[] = [0];
    private fingerId: number | null = null;
    private lastReach = -1;
    private touchOn = true;
    private pulse: ((t: Ticker) => void) | null = null;
    /** Counts the glides: an older glide stops when a newer one starts. */
    private glide = 0;

    constructor(settings?: Settings<MazeBoardConfig>, context?: ComponentContext) {
        super('MazeBoard', DEFAULTS, settings, context);
        this.addChild(this.ground, this.trailLine, this.goalView, this.heroView, this.fx);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            if (!this.touchOn) return;
            this.fingerId = e.pointerId;
            this.lastReach = -1;
            this.reach(e);
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => e.pointerId === this.fingerId && this.reach(e));
        this.on('pointerup', () => (this.fingerId = null));
        this.on('pointerupoutside', () => (this.fingerId = null));
        this.onCommand('setMaze', (m) => this.setMaze(m));
        this.onCommand('setTrail', (t) => this.setTrail(t));
        this.onCommand('bump', () => this.bump());
        this.onCommand('celebrate', () => this.celebrate());
        this.onCommand('setInteractive', (on) => {
            this.touchOn = on;
            if (!on) this.fingerId = null;
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        if (this.pulse) Ticker.shared.remove(this.pulse);
        super.destroy(options);
    }

    protected render(): void {
        this.hitArea = new Rectangle(0, 0, this.config.width, this.config.height);
        if (this.layout) this.setMaze(this.layout);
    }

    private centre(cell: number): { x: number; y: number } {
        const cols = this.layout?.cols ?? 1;
        return { x: this.corner.x + ((cell % cols) + 0.5) * this.cell, y: this.corner.y + (Math.floor(cell / cols) + 0.5) * this.cell };
    }

    private reach(e: FederatedPointerEvent): void {
        const m = this.layout;
        if (!m) return;
        const p = this.toLocal(e.global);
        const c = Math.floor((p.x - this.corner.x) / this.cell);
        const r = Math.floor((p.y - this.corner.y) / this.cell);
        if (c < 0 || c >= m.cols || r < 0 || r >= m.rows) return;
        const cell = r * m.cols + c;
        if (cell === this.lastReach) return;
        this.lastReach = cell;
        this.notify('reach', cell);
    }

    /** A picture fitted in `size`, or the drawn stand-in. */
    private picture(image: string | null, size: number, draw: (g: Graphics) => Graphics): Container {
        const texture = this.loadedTexture(image);
        if (!texture) return draw(new Graphics());
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.scale.set(Math.min(size / texture.width, size / texture.height));
        return sprite;
    }

    private setMaze(m: MazeLayout): void {
        this.layout = m;
        const { width, height, assets } = this.config;
        this.cell = Math.floor(Math.min((width - 16) / m.cols, (height - 16) / m.rows));
        this.corner = { x: (width - this.cell * m.cols) / 2, y: (height - this.cell * m.rows) / 2 };
        const s = this.cell;
        const t = s * HEDGE;
        const g = this.ground.clear();
        const W = s * m.cols;
        const H = s * m.rows;
        g.roundRect(this.corner.x - t / 2, this.corner.y - t / 2, W + t, H + t, t).fill(assets.hedge).stroke({ color: assets.hedgeDark, width: 3 });
        // the paths: each cell's floor and the openings to its east and south neighbours
        for (let cell = 0; cell < m.walls.length; cell++) {
            const x = this.corner.x + (cell % m.cols) * s;
            const y = this.corner.y + Math.floor(cell / m.cols) * s;
            g.roundRect(x + t / 2, y + t / 2, s - t, s - t, t * 0.6).fill(assets.path);
            if (!(m.walls[cell] & 2)) g.rect(x + s - t / 2 - 1, y + t / 2, t + 2, s - t).fill(assets.path);
            if (!(m.walls[cell] & 4)) g.rect(x + t / 2, y + s - t / 2 - 1, s - t, t + 2).fill(assets.path);
        }
        // leafy dots on the hedges
        for (let k = 0; k < m.cols * m.rows * 2; k++) {
            const cell = (k * 37) % (m.cols * m.rows);
            const x = this.corner.x + (cell % m.cols) * s;
            const y = this.corner.y + Math.floor(cell / m.cols) * s;
            if (m.walls[cell] & 2) g.circle(x + s, y + ((k * 13) % 10) / 10 * s, t * 0.18).fill({ color: assets.hedgeDark, alpha: 0.5 });
            if (m.walls[cell] & 4) g.circle(x + ((k * 7) % 10) / 10 * s, y + s, t * 0.18).fill({ color: assets.hedgeDark, alpha: 0.5 });
        }
        // the goal: the star (it breathes)
        this.goalView.removeChildren().forEach((c) => c.destroy());
        this.goalView.addChild(this.picture(m.goalImage, s * 0.78, (gr) => gr.star(0, 0, 5, s * 0.36, s * 0.16).fill(assets.star).stroke({ color: 0xb8860b, width: 2 })));
        const gp = this.centre(m.goal);
        this.goalView.position.set(gp.x, gp.y);
        if (!this.pulse) {
            let age = 0;
            this.pulse = (ticker: Ticker) => {
                age += ticker.deltaMS / 1000;
                const k = 1 + Math.sin(age * 4) * 0.08;
                this.goalView.scale.set(k);
            };
            Ticker.shared.add(this.pulse);
        }
        // the animal
        this.heroView.removeChildren().forEach((c) => c.destroy());
        this.heroView.addChild(this.picture(m.hero, s * 0.82, (gr) => gr.circle(0, 0, s * 0.32).fill(assets.hero).stroke({ color: 0x7a4a10, width: 2 })));
        this.trail = [0];
        const hp = this.centre(0);
        this.heroView.position.set(hp.x, hp.y);
        this.drawTrail();
    }

    private drawTrail(): void {
        const g = this.trailLine.clear();
        if (this.trail.length < 2) return;
        const first = this.centre(this.trail[0]);
        g.moveTo(first.x, first.y);
        for (const cell of this.trail.slice(1)) {
            const p = this.centre(cell);
            g.lineTo(p.x, p.y);
        }
        g.stroke({ color: this.config.assets.trail, width: this.cell * 0.16, alpha: 0.75, cap: 'round', join: 'round' });
    }

    /** The animal glides to the trail's end, cell by cell. */
    private setTrail(trail: number[]): void {
        const before = this.trail;
        this.trail = trail.slice();
        this.drawTrail();
        // the cells to glide through: forward along the new trail, or back along the old one
        const prefix = (a: number[], b: number[]) => a.every((c, i) => b[i] === c);
        const cells =
            trail.length > before.length && prefix(before, trail)
                ? trail.slice(before.length)
                : trail.length < before.length && prefix(trail, before)
                  ? before.slice(trail.length - 1, before.length - 1).reverse()
                  : [trail[trail.length - 1]];
        const glide = ++this.glide;
        void (async () => {
            for (const cell of cells) {
                if (this.heroView.destroyed || glide !== this.glide) return;
                const p = this.centre(cell);
                await tween(this.heroView, { x: p.x, y: p.y }, STEP_MS, ease.linear).done;
            }
        })();
    }

    /** A hedge in the way: the animal shakes its head. */
    private bump(): void {
        const v = this.heroView;
        const end = this.centre(this.trail[this.trail.length - 1]);
        void (async () => {
            for (const dx of [-5, 5, -3, 0]) {
                if (v.destroyed) return;
                await tween(v, { x: end.x + dx }, 50, ease.outQuad).done;
            }
        })();
    }

    /** The animal hops on the star; confetti falls. */
    private celebrate(): void {
        const v = this.heroView;
        const y = v.y;
        void tween(v, { y: y - this.cell * 0.4 }, 160, ease.outQuad).done.then(() => !v.destroyed && tween(v, { y }, 220, ease.outBack));
        const { width, height } = this.config;
        const colours = [0xe53935, 0xfdd835, 0x1e88e5, 0x43a047, 0xec407a, 0xfb8c00];
        const bits: { g: Graphics; vx: number; vy: number; spin: number }[] = [];
        for (let k = 0; k < 36; k++) {
            const g = new Graphics().rect(-4, -2.5, 8, 5).fill(colours[k % colours.length]);
            g.position.set(20 + ((k * 97) % (width - 40)), -10 - ((k * 53) % 60));
            g.rotation = k;
            this.fx.addChild(g);
            bits.push({ g, vx: ((k % 7) - 3) * 12, vy: 190 + ((k * 31) % 120), spin: ((k % 5) - 2) * 3 });
        }
        let age = 0;
        const step = (ticker: Ticker) => {
            const dt = ticker.deltaMS / 1000;
            age += ticker.deltaMS;
            for (const b of bits) {
                if (b.g.destroyed) continue;
                b.g.x += b.vx * dt;
                b.g.y += b.vy * dt;
                b.g.rotation += b.spin * dt;
                b.g.alpha = b.g.y > height ? 0 : Math.max(0, 1 - Math.max(0, age - CONFETTI_MS * 0.6) / (CONFETTI_MS * 0.4));
            }
            if (age >= CONFETTI_MS || this.destroyed) {
                Ticker.shared.remove(step);
                for (const b of bits) if (!b.g.destroyed) b.g.destroy();
            }
        };
        Ticker.shared.add(step);
    }
}
