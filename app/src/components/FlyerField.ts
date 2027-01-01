import { SpriteLayer } from './base/SpriteLayer';
import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface FlyerFieldConfig {
    sceneBackdrop: boolean;
    width: number;
    height: number;
    /** The ground line. */
    ground: number;
    /** The bird's x and radius; the columns' width. */
    birdX: number;
    birdR: number;
    columnWidth: number;
    assets: {
        flappySkyImage: string | null;
        flappyColumnImage: string | null;
        flappyBirdImage: string | null;
        flappyCoinImage: string | null;
        sky: number;
        skyLow: number;
        hills: number;
        hillsNear: number;
        ground: number;
        groundLine: number;
        stone: number;
        stoneDark: number;
        cap: number;
        coin: number;
        bird: number;
        belly: number;
        beak: number;
    };
}

export interface FlyerFieldState {
    y: number;
    vy: number;
    /** Columns: left edge, the gap's middle and size, whether a coin waits in it. */
    columns: { x: number; middle: number; gap: number; coin: boolean }[];
    /** Seconds (the scenery's drift, the wings). */
    time: number;
    over: boolean;
}

export interface FlyerFieldCommands {
    setState: FlyerFieldState;
    setInteractive: boolean;
}

export interface FlyerFieldOutput {
    /** A tap anywhere. */
    tap: void;
}

const DEFAULTS: FlyerFieldConfig = {
    sceneBackdrop: false,
    width: 360,
    height: 520,
    ground: 480,
    birdX: 100,
    birdR: 12,
    columnWidth: 54,
    assets: {
        flappySkyImage: null,
        flappyColumnImage: null,
        flappyBirdImage: null,
        flappyCoinImage: null,
        sky: 0x5b8fd6,
        skyLow: 0xf3c98b,
        hills: 0x6b7f9e,
        hillsNear: 0x4f6b4a,
        ground: 0x7a5a36,
        groundLine: 0xc9a24b,
        stone: 0x9e9384,
        stoneDark: 0x6f665a,
        cap: 0xc9a24b,
        coin: 0xffd54f,
        bird: 0x263a5e,
        belly: 0xf5f0e6,
        beak: 0x3a2a1a,
    },
};

/**
 * The flyer's sky (Летящо птиче): a dusk sky, far and near hills drifting at their own speeds, the old fortress's
 * stone columns with gold caps, coins in their gaps, a swallow that beats its wings and tilts with its speed. The
 * game sends the state every frame; a tap anywhere is reported. Origin = top-left.
 */
export class FlyerField extends Component<FlyerFieldConfig, FlyerFieldCommands, FlyerFieldOutput> {
    private readonly back = new Graphics();
    private readonly scenery = new Graphics();
    private readonly sprites = new SpriteLayer();
    private readonly things = new Graphics();
    /** Everything drawn is cut at the field's edges (columns come in from beyond the right edge). */
    private readonly view = new Container({ label: 'view' });
    private readonly clip = new Graphics();
    private tapsOn = true;

    constructor(settings?: Settings<FlyerFieldConfig>, context?: ComponentContext) {
        super('FlyerField', DEFAULTS, settings, context);
        this.view.addChild(this.back, this.scenery, this.sprites, this.things);
        this.addChild(this.view, this.clip);
        this.view.mask = this.clip;
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            void e;
            if (this.tapsOn) this.notify('tap');
        });
        this.onCommand('setState', (s) => this.draw(s));
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, assets } = this.config;
        const g = this.back.clear();
        g.visible = !this.config.sceneBackdrop;
        const bands = 10;
        for (let k = 0; k < bands; k++) {
            const mix = k / (bands - 1);
            const mixc = (a: number, b: number, sh: number) => Math.round(((a >> sh) & 255) * (1 - mix) + ((b >> sh) & 255) * mix);
            g.rect(0, (height / bands) * k, width, height / bands + 1).fill((mixc(assets.sky, assets.skyLow, 16) << 16) | (mixc(assets.sky, assets.skyLow, 8) << 8) | mixc(assets.sky, assets.skyLow, 0));
        }
        const sky = this.loadedTexture(assets.flappySkyImage);
        if (sky) g.texture(sky, 0xffffff, 0, 0, width, height);
        this.clip.clear().roundRect(0, 0, width, height, 10).fill(0xffffff);
        this.hitArea = new Rectangle(0, 0, width, height);
        this.draw({ y: this.config.ground / 2, vy: 0, columns: [], time: 0, over: false });
    }

    private draw(s: FlyerFieldState): void {
        const { width, height, ground, birdX, birdR, columnWidth, assets } = this.config;
        const sc = this.scenery.clear();
        // far hills and near hills drifting at their own speeds
        const hill = (offset: number, base: number, amp: number, colour: number, every: number) => {
            sc.moveTo(0, ground);
            for (let x = 0; x <= width + every; x += 12) {
                const wx = x + offset;
                sc.lineTo(x, base - Math.abs(Math.sin(wx / every)) * amp - Math.sin(wx / (every * 0.37)) * amp * 0.2);
            }
            sc.lineTo(width, ground).closePath().fill({ color: colour, alpha: this.loadedTexture(assets.flappySkyImage) ? 0.12 : 1 });
        };
        if (!this.config.sceneBackdrop) hill(s.time * 12, ground - 60, 70, assets.hills, 90);
        if (!this.config.sceneBackdrop) hill(s.time * 30, ground - 20, 40, assets.hillsNear, 60);
        if (!this.config.sceneBackdrop) sc.rect(0, ground, width, height - ground).fill(assets.ground);
        sc.rect(0, ground, width, 3).fill(assets.groundLine);
        for (let x = -((s.time * 140) % 28); x < width; x += 28) sc.rect(x, ground + 10, 14, 3).fill({ color: 0x000000, alpha: 0.18 });
        this.sprites.beginFrame();
        const g = this.things.clear();
        const coin = this.loadedTexture(assets.flappyCoinImage);
        for (const c of s.columns) {
            const top = c.middle - c.gap / 2;
            const bottom = c.middle + c.gap / 2;
            this.column(g, c.x, 0, top, columnWidth, true);
            this.column(g, c.x, bottom, ground - bottom, columnWidth, false);
            if (c.coin) {
                const cx = c.x + columnWidth / 2;
                const squeeze = Math.abs(Math.cos(s.time * 4));
                if (coin) this.sprites.place(coin, cx, c.middle, 10 + 12 * squeeze, 22);
                else g.ellipse(cx, c.middle, 8 * squeeze + 1, 8).fill(assets.coin).stroke({ color: 0xb8860b, width: 1.5 });
            }
        }
        // the swallow: tilted by its speed, wings beating
        const tilt = Math.max(-0.5, Math.min(1.1, s.vy / 500));
        const wing = s.over ? 0 : Math.sin(s.time * 22) * 0.9;
        const bird = this.loadedTexture(assets.flappyBirdImage);
        if (bird) {
            const span = birdR * (2.6 + wing * 0.25);
            this.sprites.place(bird, birdX, s.y, birdR * 3.4, span, 0.56, 0.63).rotation = tilt;
            return;
        }
        const cos = Math.cos(tilt);
        const sin = Math.sin(tilt);
        const at = (dx: number, dy: number) => [birdX + dx * cos - dy * sin, s.y + dx * sin + dy * cos];
        const poly = (pts: number[][]) => pts.flatMap((p) => at(p[0], p[1]));
        g.poly(poly([[-birdR * 1.1, 0], [-birdR * 2, -birdR * 0.5], [-birdR * 1.5, 0], [-birdR * 2, birdR * 0.5]])).fill(assets.bird);
        g.ellipse(birdX, s.y, birdR * 1.15, birdR * 0.75).fill(assets.bird);
        g.poly(poly([[-birdR * 0.2, birdR * 0.1], [birdR * 0.9, birdR * 0.2], [birdR * 0.1, birdR * 0.65]])).fill(assets.belly);
        g.poly(poly([[-birdR * 0.3, -birdR * 0.2], [birdR * 0.5, -birdR * 0.2], [-birdR * 0.6, -birdR * (0.2 + 1.3 * wing)]])).fill(0x1b2a46);
        g.poly(poly([[birdR * 1.05, -birdR * 0.1], [birdR * 1.55, birdR * 0.05], [birdR * 1.05, birdR * 0.2]])).fill(assets.beak);
        const [ex, ey] = at(birdR * 0.6, -birdR * 0.22);
        g.circle(ex, ey, 1.8).fill(0xffffff);
    }

    /** A column of stone blocks with a gold cap at its open end. */
    private column(g: Graphics, x: number, y: number, h: number, w: number, fromTop: boolean): void {
        if (h <= 0) return;
        const { assets } = this.config;
        const column = this.loadedTexture(assets.flappyColumnImage);
        if (column) {
            this.sprites.place(column, x + w / 2, fromTop ? y + h : y, w + 8, fromTop ? -h : h, 0.5, 0);
            return;
        }
        g.rect(x, y, w, h).fill(assets.stone).stroke({ color: assets.stoneDark, width: 1.5 });
        for (let by = y + 18; by < y + h; by += 18) g.moveTo(x, by).lineTo(x + w, by);
        g.stroke({ color: assets.stoneDark, width: 1, alpha: 0.6 });
        const capY = fromTop ? y + h - 12 : y;
        g.rect(x - 4, capY, w + 8, 12).fill(assets.cap).stroke({ color: 0x7a5a1a, width: 1.2 });
    }
}
