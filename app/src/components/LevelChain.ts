import { Container, Graphics, Sprite } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { fitInside } from './base/boardPicture';

export interface LevelChainConfig {
    /** How many levels (pieces) the chain shows. */
    levels: number;
    /** Width of the row, px; the pieces share it. */
    width: number;
    /** Space between pieces, px. */
    gap: number;
    /** Opacity of a level not made yet. */
    dim: number;
    assets: {
        /** The thread behind the pieces and the ring round the goal. */
        thread: number;
        ring: number;
        text: number;
        /** Colour of each level, for drawn pieces. */
        colors: number[];
        /** Each level's picture (index 0 = level 1); missing ones are drawn. */
        pieces: (string | null)[];
    };
}

export interface LevelChainCommands {
    /** The largest level made so far (0 = none): it and the smaller ones are bright. */
    setReached: number;
    /** The level to make (a gold ring round it; 0 = none). */
    setGoal: number;
}

/** Dark text on a light piece (the pearl, silver, the diamond), else `light`. */
function textOn(color: number, light: number): number {
    const luma = (0.299 * ((color >> 16) & 255) + 0.587 * ((color >> 8) & 255) + 0.114 * (color & 255)) / 255;
    return luma > 0.62 ? 0x2a1a0c : light;
}

const DEFAULTS: LevelChainConfig = {
    levels: 11,
    width: 340,
    gap: 3,
    dim: 0.28,
    assets: {
        thread: 0xc9a24b,
        ring: 0xf0c96e,
        text: 0xfff4d6,
        colors: [0xb87333, 0xc4c6ce, 0xe2b85a, 0xf2ece0, 0xe08a1e, 0x3f9a6a, 0xb2223a, 0x2a4fa8, 0x1f8a4a, 0xd9a43a, 0xdff4ff],
        pieces: [],
    },
};

/**
 * The ladder of a merge game: every level's piece in a row on a thread, smallest first. Levels made
 * so far are bright, the rest dim; the goal has a gold ring; a newly made level hops. Origin = top-left.
 */
export class LevelChain extends Component<LevelChainConfig, LevelChainCommands> {
    private readonly thread = new Graphics();
    private readonly ring = new Graphics();
    private readonly row = new Container({ label: 'levels' });
    private reached = 0;
    private goal = 0;

    constructor(settings?: Settings<LevelChainConfig>, context?: ComponentContext) {
        super('LevelChain', DEFAULTS, settings, context);
        this.addChild(this.thread, this.row, this.ring);
        this.onCommand('setReached', (level) => this.reach(level));
        this.onCommand('setGoal', (level) => {
            this.goal = level;
            this.drawRing();
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.piece + 6;
    }

    /** Size of one piece, px. */
    private get piece(): number {
        const { levels, width, gap } = this.config;
        return (width - (levels - 1) * gap) / levels;
    }

    private centreX(level: number): number {
        return (level - 1) * (this.piece + this.config.gap) + this.piece / 2;
    }

    protected render(): void {
        const { levels, width, assets } = this.config;
        const d = this.piece;
        const y = d / 2 + 3;
        this.thread.clear().moveTo(d / 2, y).lineTo(width - d / 2, y).stroke({ color: assets.thread, width: 2, alpha: 0.6 });
        this.row.removeChildren().forEach((c) => c.destroy({ children: true }));
        for (let level = 1; level <= levels; level++) {
            const view = new Container({ label: `level-${level}` });
            view.position.set(this.centreX(level), y);
            const picture = this.loadedTexture(assets.pieces[level - 1]);
            if (picture) {
                const s = new Sprite(picture);
                s.anchor.set(0.5);
                fitInside(s, d * 0.92, d * 0.92);
                view.addChild(s);
            } else {
                const color = assets.colors[(level - 1) % assets.colors.length] ?? 0xc9a24b;
                view.addChild(new Graphics().circle(0, 0, d * 0.44).fill(color).stroke({ color: 0x000000, alpha: 0.4, width: 1.5 }));
                view.addChild(this.make(Label, { texts: { text: String(level) }, size: Math.round(d * 0.42), weight: '800', color: textOn(color, assets.text), font: 'serif', anchorX: 0.5, anchorY: 0.5 }));
            }
            this.row.addChild(view);
        }
        this.paint();
        this.drawRing();
    }

    private paint(): void {
        this.row.children.forEach((view, k) => (view.alpha = k + 1 <= this.reached ? 1 : this.config.dim));
    }

    private reach(level: number): void {
        const before = this.reached;
        this.reached = level;
        this.paint();
        if (level <= before || level < 1) return;
        const view = this.row.children[level - 1];
        if (!view) return;
        const y = view.y;
        void tween(view, { y: y - this.piece * 0.35 }, 140, ease.outQuad).done.then(() => !view.destroyed && tween(view, { y }, 180, ease.inQuad));
    }

    private drawRing(): void {
        this.ring.clear();
        if (this.goal < 1 || this.goal > this.config.levels) return;
        const d = this.piece;
        this.ring.circle(this.centreX(this.goal), d / 2 + 3, d * 0.54).stroke({ color: this.config.assets.ring, width: 2.5 });
    }
}
