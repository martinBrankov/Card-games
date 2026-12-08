import { Container, Graphics, Sprite } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A drawn ball: its text (one or two lines: „Б\n12“) and the colour of the text. */
export interface TrayBall {
    text: string;
    color?: number;
}

export interface BallTrayConfig {
    width: number;
    /** The newest ball, px; the earlier ones are `small` px. */
    size: number;
    small: number;
    gap: number;
    assets: {
        ball: string | null;
        /** Drawn ball and text. */
        color: number;
        text: number;
        /** Behind the row, and its edge. */
        back: number | null;
        edge: number | null;
    };
}

export interface BallTrayCommands {
    /** A new ball rolls in (the newest, big, at the left; the earlier ones move right). */
    add: TrayBall;
    /** These balls at once (the newest first). */
    setBalls: TrayBall[];
    clear: void;
}

export type BallTrayOutput = object;

const DEFAULTS: BallTrayConfig = {
    width: 360,
    size: 56,
    small: 34,
    gap: 4,
    assets: { ball: null, color: 0xf4efe2, text: 0x2b1a0a, back: null, edge: null },
};

const ROLL_MS = 260;

/**
 * The balls drawn so far (Кено, Бинго): the newest big at the left, the earlier ones smaller in a row
 * to its right, as many as fit; a new one rolls in and pushes the row along. Origin = top-left.
 */
export class BallTray extends Component<BallTrayConfig, BallTrayCommands, BallTrayOutput> {
    private readonly back = new Graphics();
    private readonly row = new Container({ label: 'balls' });
    private balls: TrayBall[] = [];

    constructor(settings?: Settings<BallTrayConfig>, context?: ComponentContext) {
        super('BallTray', DEFAULTS, settings, context);
        this.addChild(this.back, this.row);
        this.onCommand('add', (ball) => this.add(ball));
        this.onCommand('setBalls', (balls) => {
            this.balls = [...balls];
            this.draw(false);
        });
        this.onCommand('clear', () => {
            this.balls = [];
            this.draw(false);
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    protected render(): void {
        const { width, size, assets } = this.config;
        this.back.clear();
        if (assets.back !== null) this.back.roundRect(0, 0, width, size, size / 2).fill({ color: assets.back, alpha: 0.6 });
        if (assets.edge !== null) this.back.roundRect(0.5, 0.5, width - 1, size - 1, size / 2).stroke({ color: assets.edge, width: 1.5, alpha: 0.8 });
        this.draw(false);
    }

    /** How many fit: the big one and the small ones after it. */
    private get fits(): number {
        const { width, size, small, gap } = this.config;
        return 1 + Math.max(0, Math.floor((width - size - gap * 2) / (small + gap)));
    }

    private add(ball: TrayBall): void {
        this.balls = [ball, ...this.balls].slice(0, this.fits + 1);
        this.draw(true);
    }

    private draw(animate: boolean): void {
        for (const child of this.row.removeChildren()) child.destroy({ children: true });
        const { size, small, gap } = this.config;
        this.balls.slice(0, this.fits).forEach((ball, i) => {
            const d = i === 0 ? size : small;
            const view = this.ballView(ball, d);
            const x = i === 0 ? size / 2 : size + gap * 2 + (i - 1) * (small + gap) + small / 2;
            view.position.set(x, size / 2);
            this.row.addChild(view);
            if (!animate) return;
            if (i === 0) {
                // rolls in from the left edge, turning
                view.x = -size / 2;
                view.rotation = -Math.PI;
                tween(view, { x, rotation: 0 }, ROLL_MS, ease.outBack);
            } else {
                const from = i === 1 ? size / 2 : x - (small + gap);
                view.x = from;
                tween(view, { x }, ROLL_MS, ease.outQuad);
            }
        });
    }

    private ballView(ball: TrayBall, d: number): Container {
        const { assets } = this.config;
        const view = new Container();
        const texture = this.loadedTexture(assets.ball);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.width = d;
            sprite.height = d;
            view.addChild(sprite);
        } else {
            view.addChild(new Graphics().circle(0, 0, d / 2).fill(assets.color).stroke({ color: 0x8a6a2a, width: 1.5 }));
            view.addChild(new Graphics().ellipse(-d * 0.16, -d * 0.2, d * 0.2, d * 0.12).fill({ color: 0xffffff, alpha: 0.6 }));
        }
        const lines = ball.text.split('\n');
        const size = lines.length > 1 ? d * 0.26 : d * (ball.text.length > 2 ? 0.32 : 0.4);
        const label = this.make(Label, { texts: { text: ball.text }, size, weight: '800', font: 'serif', color: ball.color ?? assets.text, anchorX: 0.5, anchorY: 0.5, align: 'center' });
        view.addChild(label);
        return view;
    }
}
