import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface GallowsConfig {
    width: number;
    height: number;
    /** How many wrong guesses end the game (the parts of the figure). */
    parts: number;
    /** Corner radius of the picture, px. */
    radius: number;
    assets: {
        wood: number;
        woodLight: number;
        rope: number;
        figure: number;
        ground: number;
        /** Edge round the picture. */
        frame: number;
        /**
         * Pictures (asset aliases) of the same scene: one per number of wrong guesses (0 … `parts`, the
         * last one = lost) and the freed figure (won). Missing ones → everything is drawn.
         */
        stageImages: string[];
        wonImage: string | null;
    };
}

export interface GallowsCommands {
    /** Wrong guesses so far: that many parts are drawn (a new part appears with a little drop). */
    setStage: number;
    /** End of the game: `lost` draws the face crossed out, `won` frees the figure (it stands below). */
    setOutcome: 'won' | 'lost' | null;
}

export type GallowsOutput = object;

const DEFAULTS: GallowsConfig = {
    width: 200,
    height: 220,
    parts: 7,
    radius: 14,
    assets: { wood: 0x6b4423, woodLight: 0x9a6a3c, rope: 0xd8c28a, figure: 0xf3e6c4, ground: 0x3b2a18, frame: 0xc9a24b, stageImages: [], wonImage: null },
};

/** Ms of the cross-fade from one picture of the scene to the next. */
const FADE_MS = 280;

/**
 * The picture of „Бесеница“: a wooden gallows and a figure drawn part by part with every wrong
 * guess – head, body, arms, legs and at the end the face. When the word is guessed the figure is
 * freed and stands on the ground. With pictures every stage is its own painting of the same scene
 * (they fade into each other); without them it is drawn. Origin = top-left.
 */
export class Gallows extends Component<GallowsConfig, GallowsCommands, GallowsOutput> {
    private readonly frame = new Graphics();
    private readonly figure = new Graphics();
    private readonly scene = new Sprite();
    private readonly fading = new Sprite();
    private readonly pictures = new Container({ label: 'scene' });
    private readonly clip = new Graphics();
    private readonly edge = new Graphics();
    /** Whether the scene is shown as a picture now (null = not decided yet). */
    private pictured: boolean | null = null;
    private stage = 0;
    private outcome: 'won' | 'lost' | null = null;

    constructor(settings?: Settings<GallowsConfig>, context?: ComponentContext) {
        super('Gallows', DEFAULTS, settings, context);
        this.pictures.addChild(this.scene, this.fading);
        this.addChild(this.frame, this.figure, this.clip, this.pictures, this.edge);
        this.pictures.mask = this.clip;
        this.onCommand('setStage', (stage) => {
            const grew = stage > this.stage;
            this.stage = Math.max(0, Math.min(this.config.parts, stage));
            this.drawFigure();
            if (grew && !this.pictureNow) this.nudge(this.figure);
        });
        this.onCommand('setOutcome', (outcome) => {
            this.outcome = outcome;
            this.drawFigure();
            if (outcome && !this.pictureNow) this.nudge(this.figure);
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    /** The picture of the scene as it is now, or null (drawn). */
    private get pictureNow(): Texture | null {
        const { stageImages, wonImage } = this.config.assets;
        if (this.outcome === 'won') return this.loadedTexture(wonImage);
        const stage = this.outcome === 'lost' ? this.config.parts : this.stage;
        return this.loadedTexture(stageImages[Math.min(stage, stageImages.length - 1)]);
    }

    protected render(): void {
        const { width: w, height: h, radius } = this.config;
        this.clip.clear().roundRect(0, 0, w, h, radius).fill(0xffffff);
        this.pictured = null;
        this.drawFigure();
    }

    /** What is under the figure: the drawn gallows, or a shadow and an edge round the picture. */
    private drawBack(pictured: boolean): void {
        const { width: w, height: h, radius, assets } = this.config;
        this.pictured = pictured;
        this.edge.clear();
        const g = this.frame.clear();
        if (pictured) {
            g.roundRect(1, 5, w - 2, h - 2, radius).fill({ color: 0x000000, alpha: 0.4 });
            this.edge.roundRect(0, 0, w, h, radius).stroke({ color: assets.frame, width: 2.5 });
            return;
        }
        const t = Math.max(6, w * 0.05);
        g.roundRect(w * 0.05, h - t * 1.4, w * 0.9, t * 1.4, t * 0.4).fill(assets.ground);
        g.rect(w * 0.18, h * 0.06, t, h * 0.88).fill(assets.wood);
        g.rect(w * 0.18, h * 0.06, w * 0.52, t).fill(assets.wood);
        g.rect(w * 0.18 + t * 0.2, h * 0.06 + t * 0.2, t * 0.3, h * 0.86).fill({ color: assets.woodLight, alpha: 0.6 });
        g.moveTo(w * 0.18 + t, h * 0.06 + t + h * 0.14).lineTo(w * 0.18 + t + h * 0.14, h * 0.06 + t).stroke({ color: assets.wood, width: t * 0.8 });
    }

    /** Shows the scene's picture for the stage now: the old one fades out over it. */
    private showPicture(picture: Texture): void {
        const { width: w, height: h } = this.config;
        this.scene.visible = true;
        if (this.scene.texture !== picture && this.scene.texture.width > 1) {
            this.fading.texture = this.scene.texture;
            this.fading.setSize(w, h);
            this.fading.visible = true;
            this.fading.alpha = 1;
            void tween(this.fading, { alpha: 0 }, FADE_MS, ease.inQuad).done.then(() => {
                if (!this.fading.destroyed) this.fading.visible = false;
            });
        }
        this.scene.texture = picture;
        this.scene.setSize(w, h);
    }

    /** The figure's parts in the order they appear. */
    private drawFigure(): void {
        const g = this.figure.clear();
        const picture = this.pictureNow;
        if (this.pictured !== Boolean(picture)) this.drawBack(Boolean(picture));
        this.scene.visible = Boolean(picture);
        if (picture) return this.showPicture(picture);
        this.fading.visible = false;
        const { width: w, height: h, assets, parts } = this.config;
        const cx = w * 0.66;
        const free = this.outcome === 'won';
        // freed, the figure stands lower, on the ground, and the rope hangs empty
        const top = free ? h * 0.32 : h * 0.24;
        const head = h * 0.075;
        const line = { color: assets.figure, width: Math.max(3, w * 0.022), cap: 'round' as const };
        g.moveTo(cx, h * 0.06 + w * 0.05).lineTo(cx, free ? h * 0.2 : top).stroke({ color: assets.rope, width: Math.max(2, w * 0.014) });
        const shown = free ? parts : this.stage;
        const neck = top + head * 2;
        const hip = neck + h * 0.2;
        if (shown >= 1) g.circle(cx, top + head, head).stroke(line);
        if (shown >= 2) g.moveTo(cx, neck).lineTo(cx, hip).stroke(line);
        const arm = free ? -0.6 : 0.55;
        if (shown >= 3) g.moveTo(cx, neck + h * 0.04).lineTo(cx - w * 0.12, neck + h * 0.04 + h * 0.1 * arm).stroke(line);
        if (shown >= 4) g.moveTo(cx, neck + h * 0.04).lineTo(cx + w * 0.12, neck + h * 0.04 + h * 0.1 * arm).stroke(line);
        if (shown >= 5) g.moveTo(cx, hip).lineTo(cx - w * 0.09, hip + h * 0.15).stroke(line);
        if (shown >= 6) g.moveTo(cx, hip).lineTo(cx + w * 0.09, hip + h * 0.15).stroke(line);
        if (shown >= 7 || this.outcome === 'lost') {
            const e = head * 0.28;
            const ey = top + head * 0.85;
            const thin = { ...line, width: Math.max(2, line.width * 0.6) };
            if (free) {
                g.circle(cx - head * 0.35, ey, e * 0.45).fill(assets.figure).circle(cx + head * 0.35, ey, e * 0.45).fill(assets.figure);
                g.arc(cx, top + head * 1.15, head * 0.4, 0.15 * Math.PI, 0.85 * Math.PI).stroke(thin);
            } else {
                for (const dx of [-head * 0.35, head * 0.35]) g.moveTo(cx + dx - e, ey - e).lineTo(cx + dx + e, ey + e).moveTo(cx + dx + e, ey - e).lineTo(cx + dx - e, ey + e);
                g.stroke(thin);
            }
        }
    }

    private nudge(target: Container): void {
        target.y = -6;
        void tween(target, { y: 0 }, 300, ease.outBack).done;
    }
}
