import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent, type Texture } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { pieceSprite } from './base/boardPicture';

/**
 * Where the places are in the board picture (measured on it). x and widths are parts of the picture's
 * width, y and heights parts of its height.
 */
export interface MancalaArt {
    /** Width of the board when it is the picture, px (its height follows the picture). */
    width: number;
    /** Centres of the pit columns, left to right. */
    columns: number[];
    /** Centres of the top and the bottom row of pits. */
    rows: [number, number];
    /** Diameter of a pit (part of the width). */
    pit: number;
    /** Centres of the left and the right store. */
    stores: [number, number];
    /** Size of a store: width (part of the width) and height (part of the height). */
    storeWidth: number;
    storeHeight: number;
}

export interface MancalaBoardConfig {
    /** Pits on each side. */
    vertical: boolean;
    pits: number;
    /** Size of a pit, px (width; a pit is `pitHeight` tall). */
    pitWidth: number;
    pitHeight: number;
    gap: number;
    padding: number;
    /** Ms between two seeds when sowing is played. */
    stepMs: number;
    /** The places in `assets.boardImage` (used only with the picture). */
    art: MancalaArt;
    assets: {
        wood: number;
        woodLight: number;
        pit: number;
        pitEdge: number;
        seeds: number[];
        text: number;
        playable: number;
        /** Pictures (asset aliases; missing ones are drawn): the board with its pits, and seeds in several colours. */
        boardImage: string | null;
        seedImages: string[];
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
    vertical: false,
    pits: 6,
    pitWidth: 44,
    pitHeight: 62,
    gap: 6,
    padding: 10,
    stepMs: 110,
    art: { width: 390, columns: [], rows: [0.3, 0.7], pit: 0.09, stores: [0.1, 0.9], storeWidth: 0.12, storeHeight: 0.77 },
    assets: {
        wood: 0x7a4a22,
        woodLight: 0xa8703a,
        pit: 0x3f2410,
        pitEdge: 0x2a170a,
        seeds: [0xe8d9a8, 0xc9a24b, 0x9fc7a8, 0xd9a0a0, 0xa8b8e0],
        text: 0xf3e6c4,
        playable: 0xf0c96e,
        boardImage: null,
        seedImages: [],
    },
};

/**
 * The wooden board of „Манкала“ (Kalah): two rows of pits with a store at each end. Every place
 * shows its seeds as pebbles (and its count); sowing is played state by state, so the seeds hop from
 * pit to pit. The pits the player may take from glow. Taps come out as the pit's number. With pictures the
 * board is the picture (its round pits measured in `art`, the counts written on the wood beside them)
 * and the seeds are glass pictures. Origin = top-left.
 */
export class MancalaBoard extends Component<MancalaBoardConfig, MancalaBoardCommands, MancalaBoardOutput> {
    // Seed animation and hit testing share the original board coordinates.
    private readonly surface = new Container();
    private readonly board = new Sprite();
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
        this.addChild(this.surface);
        this.surface.addChild(this.back, this.board, this.lit, this.seedLayer);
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
        return this.config.vertical ? this.artHeight : this.artWidth;
    }

    get layoutHeight(): number {
        return this.config.vertical ? this.artWidth : this.artHeight;
    }

    private get artWidth(): number {
        if (this.picture) return this.config.art.width;
        const { pits, pitWidth, gap, padding } = this.config;
        return padding * 2 + (pits + 2) * pitWidth + (pits + 1) * gap;
    }

    private get artHeight(): number {
        const picture = this.picture;
        if (picture) return (this.config.art.width * picture.height) / picture.width;
        const { pitHeight, gap, padding } = this.config;
        return padding * 2 + pitHeight * 2 + gap;
    }

    private get picture(): Texture | null {
        return this.loadedTexture(this.config.assets.boardImage);
    }

    /** The rectangle of a place. */
    private place(i: number): { x: number; y: number; w: number; h: number } {
        if (this.picture) return this.placeInPicture(i);
        const { pits, pitWidth: w, pitHeight: h, gap, padding } = this.config;
        const column = (c: number) => padding + c * (w + gap);
        if (i === pits) return { x: column(pits + 1), y: padding, w, h: h * 2 + gap };
        if (i === pits * 2 + 1) return { x: column(0), y: padding, w, h: h * 2 + gap };
        if (i < pits) return { x: column(i + 1), y: padding + h + gap, w, h };
        return { x: column(pits * 2 + 1 - i), y: padding, w, h };
    }

    /** A place in the board picture: the player's pits in the bottom row, the other's in the top row (right to left), the stores at the ends. */
    private placeInPicture(i: number): { x: number; y: number; w: number; h: number } {
        const { pits, art } = this.config;
        const W = this.artWidth;
        const H = this.artHeight;
        const box = (cx: number, cy: number, w: number, h: number) => ({ x: cx - w / 2, y: cy - h / 2, w, h });
        if (i === pits || i === pits * 2 + 1) return box(art.stores[i === pits ? 1 : 0] * W, H / 2, art.storeWidth * W, art.storeHeight * H);
        const column = i < pits ? i : pits * 2 - i;
        return box((art.columns[column] ?? 0) * W, (i < pits ? art.rows[1] : art.rows[0]) * H, art.pit * W, art.pit * W);
    }

    protected render(): void {
        const { pits, assets } = this.config;
        const W = this.artWidth;
        const H = this.artHeight;
        const g = this.back.clear();
        const picture = this.picture;
        this.board.visible = Boolean(picture);
        if (picture) {
            this.board.texture = picture;
            this.board.setSize(W, H);
            g.roundRect(3, 7, W - 6, H - 6, H * 0.2).fill({ color: 0x000000, alpha: 0.4 });
        } else {
            g.roundRect(0, 5, W, H, H * 0.28).fill({ color: 0x000000, alpha: 0.4 });
            g.roundRect(0, 0, W, H, H * 0.28).fill(assets.wood).stroke({ color: assets.woodLight, width: 2 });
            g.roundRect(4, 4, W - 8, H * 0.35, H * 0.2).fill({ color: assets.woodLight, alpha: 0.25 });
        }
        for (const label of this.labels) label.destroy();
        this.labels.length = 0;
        for (let i = 0; i < pits * 2 + 2; i++) {
            const r = this.place(i);
            if (!picture) {
                g.roundRect(r.x, r.y, r.w, r.h, r.w / 2).fill(assets.pit).stroke({ color: assets.pitEdge, width: 2 });
                g.roundRect(r.x + 3, r.y + r.h * 0.55, r.w - 6, r.h * 0.4, r.w / 2.5).fill({ color: 0xffffff, alpha: 0.04 });
            }
            const label = this.make(Label, { texts: { text: '' }, size: picture ? 11 : 13, weight: '700', color: assets.text, font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            const store = i === pits || i === pits * 2 + 1;
            // drawn: the count inside the pit; on the picture: on the wood beside the round pit
            const beside = picture ? 7.5 : -10;
            label.position.set(r.x + r.w / 2, store ? r.y + r.h - 12 : i < pits ? r.y + r.h + beside : r.y - beside);
            this.labels.push(label);
            label.rotation = this.config.vertical ? -Math.PI / 2 : 0;
            this.surface.addChild(label);
        }
        this.surface.rotation = this.config.vertical ? Math.PI / 2 : 0;
        this.surface.x = this.config.vertical ? H : 0;
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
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
        for (const child of this.seedLayer.removeChildren()) child.destroy({ children: true });
        const pictures = assets.seedImages.map((alias) => this.loadedTexture(alias)).filter((t): t is Texture => t !== null);
        const onPicture = Boolean(this.picture);
        counts.forEach((count, i) => {
            const r = this.place(i);
            const g = new Container();
            const dots = new Graphics();
            g.addChild(dots);
            const shown = Math.min(count, r.h > r.w * 1.6 ? 24 : 14);
            // round pits of the picture: seeds a quarter of the pit, scattered over its middle
            const seed = onPicture ? Math.max(6, Math.min(10, Math.min(r.w, r.h) * 0.25)) : 8.4;
            const spread = onPicture ? 0.27 : 0.3;
            for (let k = 0; k < shown; k++) {
                const a = k * 2.399963 + i;
                const d = Math.sqrt(k + 0.5) / Math.sqrt(shown + 0.5);
                const cx = r.x + r.w / 2 + Math.cos(a) * d * (r.w * spread);
                const cy = r.y + r.h / 2 + Math.sin(a) * d * (r.h * spread) - (onPicture ? 0 : 4);
                const picture = pictures.length ? pictures[(k + i) % pictures.length] : null;
                if (picture) {
                    dots.circle(cx + 0.6, cy + 1.2, seed / 2).fill({ color: 0x000000, alpha: 0.35 });
                    const sprite = pieceSprite(picture, seed);
                    sprite.position.set(cx, cy);
                    g.addChild(sprite);
                    continue;
                }
                dots.circle(cx, cy, 4.2).fill(assets.seeds[(k + i) % assets.seeds.length]).stroke({ color: 0x000000, width: 0.8, alpha: 0.4 });
                dots.circle(cx - 1.2, cy - 1.4, 1.3).fill({ color: 0xffffff, alpha: 0.6 });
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
        const p = this.surface.toLocal(e.global);
        const { pits } = this.config;
        for (let i = 0; i < pits * 2 + 2; i++) {
            const r = this.place(i);
            if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return this.notify('tap', i);
        }
    }
}
