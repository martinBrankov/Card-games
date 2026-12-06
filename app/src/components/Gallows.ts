import { Graphics, type Container } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface GallowsConfig {
    width: number;
    height: number;
    /** How many wrong guesses end the game (the parts of the figure). */
    parts: number;
    assets: {
        wood: number;
        woodLight: number;
        rope: number;
        figure: number;
        ground: number;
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
    assets: { wood: 0x6b4423, woodLight: 0x9a6a3c, rope: 0xd8c28a, figure: 0xf3e6c4, ground: 0x3b2a18 },
};

/**
 * The picture of „Бесеница“: a wooden gallows and a figure drawn part by part with every wrong
 * guess – head, body, arms, legs and at the end the face. When the word is guessed the figure is
 * freed and stands on the ground. Drawn, no pictures. Origin = top-left.
 */
export class Gallows extends Component<GallowsConfig, GallowsCommands, GallowsOutput> {
    private readonly frame = new Graphics();
    private readonly figure = new Graphics();
    private stage = 0;
    private outcome: 'won' | 'lost' | null = null;

    constructor(settings?: Settings<GallowsConfig>, context?: ComponentContext) {
        super('Gallows', DEFAULTS, settings, context);
        this.addChild(this.frame, this.figure);
        this.onCommand('setStage', (stage) => {
            const grew = stage > this.stage;
            this.stage = Math.max(0, Math.min(this.config.parts, stage));
            this.drawFigure();
            if (grew) this.nudge(this.figure);
        });
        this.onCommand('setOutcome', (outcome) => {
            this.outcome = outcome;
            this.drawFigure();
            if (outcome) this.nudge(this.figure);
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width: w, height: h, assets } = this.config;
        const t = Math.max(6, w * 0.05);
        const g = this.frame.clear();
        g.roundRect(w * 0.05, h - t * 1.4, w * 0.9, t * 1.4, t * 0.4).fill(assets.ground);
        g.rect(w * 0.18, h * 0.06, t, h * 0.88).fill(assets.wood);
        g.rect(w * 0.18, h * 0.06, w * 0.52, t).fill(assets.wood);
        g.rect(w * 0.18 + t * 0.2, h * 0.06 + t * 0.2, t * 0.3, h * 0.86).fill({ color: assets.woodLight, alpha: 0.6 });
        g.moveTo(w * 0.18 + t, h * 0.06 + t + h * 0.14).lineTo(w * 0.18 + t + h * 0.14, h * 0.06 + t).stroke({ color: assets.wood, width: t * 0.8 });
        this.drawFigure();
    }

    /** The figure's parts in the order they appear. */
    private drawFigure(): void {
        const { width: w, height: h, assets, parts } = this.config;
        const g = this.figure.clear();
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
