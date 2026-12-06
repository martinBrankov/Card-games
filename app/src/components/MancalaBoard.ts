import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface MancalaBoardConfig {
    /** Pits on each side. */
    pits: number;
    /** Size of a pit, px (width; a pit is `pitHeight` tall). */
    pitWidth: number;
    pitHeight: number;
    gap: number;
    padding: number;
    /** Ms between two seeds when sowing is played. */
    stepMs: number;
    assets: {
        wood: number;
        woodLight: number;
        pit: number;
        pitEdge: number;
        seeds: number[];
        text: number;
        playable: number;
    };
}

export interface MancalaBoardCommands {
    /**
     * Seeds in every place: the player's pits 0…n−1 (bottom, left to right), the player's store n
     * (right), the other pits n+1…2n (top, right to left) and the other store 2n+1 (left).
     */
    setPits: number[];
    /** Shows one state after another (a sowing, seed by seed), then reports `played`. */
    play: number[][];
    /** Pits that may be chosen (lit). */
    setPlayable: number[];
    setInteractive: boolean;
}

export interface MancalaBoardOutput {
    /** A pit was tapped. */
    tap: number;
    /** `play` finished. */
    played: void;
}

const DEFAULTS: MancalaBoardConfig = {
    pits: 6,
    pitWidth: 44,
    pitHeight: 62,
    gap: 6,
    padding: 10,
    stepMs: 110,
    assets: {
        wood: 0x7a4a22,
        woodLight: 0xa8703a,
        pit: 0x3f2410,
        pitEdge: 0x2a170a,
        seeds: [0xe8d9a8, 0xc9a24b, 0x9fc7a8, 0xd9a0a0, 0xa8b8e0],
        text: 0xf3e6c4,
        playable: 0xf0c96e,
    },
};

/**
 * The wooden board of „Манкала“ (Kalah): two rows of pits with a store at each end. Every place
 * shows its seeds as pebbles (and its count); sowing is played state by state, so the seeds hop from
 * pit to pit. The pits the player may take from glow. Taps come out as the pit's number. Origin = top-left.
 */
export class MancalaBoard extends Component<MancalaBoardConfig, MancalaBoardCommands, MancalaBoardOutput> {
    private readonly back = new Graphics();
    private readonly lit = new Graphics();
    private readonly seedLayer = new Container({ label: 'seeds' });
    private readonly labels: Label[] = [];
    private counts: number[] = [];
    private playable: number[] = [];
    private tapsOn = true;
    private queue: Promise<void> = Promise.resolve();

    constructor(settings?: Settings<MancalaBoardConfig>, context?: ComponentContext) {
        super('MancalaBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.lit, this.seedLayer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setPits', (counts) => this.show(counts));
        this.onCommand('play', (frames) => {
            this.queue = this.queue.then(() => this.playFrames(frames));
        });
        this.onCommand('setPlayable', (pits) => {
            this.playable = [...pits];
            this.drawLit();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        const { pits, pitWidth, gap, padding } = this.config;
        return padding * 2 + (pits + 2) * pitWidth + (pits + 1) * gap;
    }

    get layoutHeight(): number {
        const { pitHeight, gap, padding } = this.config;
        return padding * 2 + pitHeight * 2 + gap;
    }

    /** The rectangle of a place. */
    private place(i: number): { x: number; y: number; w: number; h: number } {
        const { pits, pitWidth: w, pitHeight: h, gap, padding } = this.config;
        const column = (c: number) => padding + c * (w + gap);
        if (i === pits) return { x: column(pits + 1), y: padding, w, h: h * 2 + gap };
        if (i === pits * 2 + 1) return { x: column(0), y: padding, w, h: h * 2 + gap };
        if (i < pits) return { x: column(i + 1), y: padding + h + gap, w, h };
        return { x: column(pits * 2 + 1 - i), y: padding, w, h };
    }

    protected render(): void {
        const { pits, assets } = this.config;
        const W = this.layoutWidth;
        const H = this.layoutHeight;
        const g = this.back.clear();
        g.roundRect(0, 5, W, H, H * 0.28).fill({ color: 0x000000, alpha: 0.4 });
        g.roundRect(0, 0, W, H, H * 0.28).fill(assets.wood).stroke({ color: assets.woodLight, width: 2 });
        g.roundRect(4, 4, W - 8, H * 0.35, H * 0.2).fill({ color: assets.woodLight, alpha: 0.25 });
        for (const label of this.labels) label.destroy();
        this.labels.length = 0;
        for (let i = 0; i < pits * 2 + 2; i++) {
            const r = this.place(i);
            g.roundRect(r.x, r.y, r.w, r.h, r.w / 2).fill(assets.pit).stroke({ color: assets.pitEdge, width: 2 });
            g.roundRect(r.x + 3, r.y + r.h * 0.55, r.w - 6, r.h * 0.4, r.w / 2.5).fill({ color: 0xffffff, alpha: 0.04 });
            const label = this.make(Label, { texts: { text: '' }, size: 13, weight: '700', color: assets.text, font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            const store = i === pits || i === pits * 2 + 1;
            label.position.set(r.x + r.w / 2, store ? r.y + r.h - 12 : i < pits ? r.y + r.h - 10 : r.y + 10);
            this.labels.push(label);
            this.addChild(label);
        }
        this.hitArea = new Rectangle(0, 0, W, H);
        const counts = this.counts;
        this.counts = [];
        if (counts.length) this.show(counts);
        this.drawLit();
    }

    private drawLit(): void {
        const g = this.lit.clear();
        for (const i of this.playable) {
            const r = this.place(i);
            g.roundRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, r.w / 2 + 2).stroke({ color: this.config.assets.playable, width: 3, alpha: 0.9 });
        }
    }

    /** Seeds as pebbles: a fixed scatter per place, so a place with the same count looks the same. */
    private show(counts: number[]): void {
        const { assets } = this.config;
        const changed = counts.map((c, i) => c !== this.counts[i]);
        this.counts = [...counts];
        for (const child of this.seedLayer.removeChildren()) child.destroy();
        counts.forEach((count, i) => {
            const r = this.place(i);
            const g = new Graphics();
            const shown = Math.min(count, r.h > r.w * 1.6 ? 24 : 14);
            for (let k = 0; k < shown; k++) {
                const a = k * 2.399963 + i;
                const d = Math.sqrt(k + 0.5) / Math.sqrt(shown + 0.5);
                const cx = r.x + r.w / 2 + Math.cos(a) * d * (r.w * 0.3);
                const cy = r.y + r.h / 2 + Math.sin(a) * d * (r.h * 0.3) - 4;
                g.circle(cx, cy, 4.2).fill(assets.seeds[(k + i) % assets.seeds.length]).stroke({ color: 0x000000, width: 0.8, alpha: 0.4 });
                g.circle(cx - 1.2, cy - 1.4, 1.3).fill({ color: 0xffffff, alpha: 0.6 });
            }
            this.seedLayer.addChild(g);
            this.tell(this.labels[i], 'setText', String(count));
            if (changed[i] && count > 0) {
                g.alpha = 0.4;
                void tween(g, { alpha: 1 }, 160, ease.outQuad).done;
            }
        });
    }

    private async playFrames(frames: number[][]): Promise<void> {
        for (const frame of frames) {
            if (this.destroyed) return;
            this.show(frame);
            await new Promise((done) => setTimeout(done, this.config.stepMs));
        }
        if (!this.destroyed) this.notify('played');
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        const { pits } = this.config;
        for (let i = 0; i < pits * 2 + 2; i++) {
            const r = this.place(i);
            if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return this.notify('tap', i);
        }
    }
}
