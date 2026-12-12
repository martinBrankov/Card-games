import { Container, Graphics, Rectangle, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** An area of a colouring picture (in the picture's own box): a circle, an ellipse (turned), a rectangle or a polygon. */
export type ColouringShape =
    | { kind: 'circle'; x: number; y: number; r: number }
    | { kind: 'ellipse'; x: number; y: number; rx: number; ry: number; turn?: number }
    | { kind: 'rect'; x: number; y: number; w: number; h: number; round?: number }
    | { kind: 'poly'; points: number[] };

export interface ColouringPicture {
    /** The picture's box is size × size. */
    size: number;
    areas: ColouringShape[];
    /** Details over the areas: lines (x, y pairs) and dots [x, y, r]. */
    lines: number[][];
    dots: number[][];
    /** The sample's paint for each area (palette indices), shown small in the corner; null = no sample. */
    sample: number[] | null;
}

export interface ColouringBoardConfig {
    width: number;
    /** The paper with the picture, and the paint box under it, px. */
    paperHeight: number;
    paintsHeight: number;
    /** The paints, in order; two rows when there are more than six. */
    palette: number[];
    assets: {
        paper: number;
        paperEdge: number;
        outline: number;
        /** An area not painted yet. */
        blank: number;
        box: number;
        /** A picture under the paper (optional). */
        colouringPaperImage: string | null;
    };
}

export interface ColouringBoardCommands {
    setPicture: ColouringPicture;
    /** An area takes a paint (an index in the palette) or goes blank (null). */
    paint: { area: number; colour: number | null };
    /** The paint in the brush. */
    select: number;
    /** A coloured picture: confetti. */
    celebrate: void;
    setInteractive: boolean;
}

export interface ColouringBoardOutput {
    /** A paint was tapped (its index). */
    pick: number;
    /** An area was tapped (its index). */
    tap: number;
}

const DEFAULTS: ColouringBoardConfig = {
    width: 360,
    paperHeight: 340,
    paintsHeight: 130,
    palette: [0xe53935, 0xfb8c00, 0xfdd835, 0x9ccc65, 0x43a047, 0x4fc3f7, 0x1e88e5, 0x8e24aa, 0xf06292, 0x8d6e63],
    assets: { paper: 0xfffaf0, paperEdge: 0xc9a24b, outline: 0x3b2a20, blank: 0xffffff, box: 0x2f4a6e, colouringPaperImage: null },
};

/** Margin round the picture; the sample's size and margin; a paint pot's radius. */
const MARGIN = 10;
const SAMPLE = 84;
const POT = 23;
const CONFETTI_MS = 1500;

/**
 * A colouring book page for small children: a line picture of areas on cream paper with a gold edge and a box of
 * round paint pots under it (the chosen one lifted, with a gold ring). A tap on a pot is `pick`, a tap on the
 * picture `tap` with the topmost area under the finger; the game answers with `paint` (the area fills, a splash of
 * the paint where the finger was). With a sample, a small copy in its colours sits in the paper's corner and the
 * picture moves aside. `celebrate` throws confetti. Origin = top-left.
 */
export class ColouringBoard extends Component<ColouringBoardConfig, ColouringBoardCommands, ColouringBoardOutput> {
    private readonly paper = new Graphics();
    private readonly art = new Container({ label: 'picture' });
    private readonly details = new Graphics();
    private readonly sampleView = new Container({ label: 'sample' });
    private readonly pots = new Container({ label: 'paints' });
    private readonly fx = new Container({ label: 'fx' });
    private areas: Graphics[] = [];
    private picture: ColouringPicture | null = null;
    private colours: (number | null)[] = [];
    private selected = 0;
    private lastTap: { x: number; y: number } | null = null;
    private touchOn = true;

    constructor(settings?: Settings<ColouringBoardConfig>, context?: ComponentContext) {
        super('ColouringBoard', DEFAULTS, settings, context);
        this.addChild(this.paper, this.art, this.sampleView, this.pots, this.fx);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.down(e));
        this.onCommand('setPicture', (p) => this.setPicture(p));
        this.onCommand('paint', ({ area, colour }) => this.paintArea(area, colour));
        this.onCommand('select', (k) => {
            this.selected = k;
            this.drawPots();
        });
        this.onCommand('celebrate', () => this.confetti());
        this.onCommand('setInteractive', (on) => (this.touchOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.paperHeight + this.config.paintsHeight;
    }

    protected render(): void {
        const { width, paperHeight, paintsHeight, assets } = this.config;
        const g = this.paper.clear();
        g.roundRect(0, 0, width, paperHeight, 16).fill(assets.paper).stroke({ color: assets.paperEdge, width: 3 });
        const picture = this.loadedTexture(assets.colouringPaperImage);
        if (picture) g.texture(picture, 0xffffff, 3, 3, width - 6, paperHeight - 6);
        g.roundRect(0, paperHeight + 8, width, paintsHeight - 8, 16).fill(assets.box).stroke({ color: assets.paperEdge, width: 2 });
        this.hitArea = new Rectangle(0, 0, width, paperHeight + paintsHeight);
        this.drawPots();
        if (this.picture) this.setPicture(this.picture);
    }

    /** Where the picture sits and how big: the whole paper, or beside the sample. */
    private placing(): { x: number; y: number; scale: number } {
        const { width, paperHeight } = this.config;
        const size = this.picture?.size ?? 300;
        if (this.picture?.sample) {
            const side = Math.min(width - SAMPLE * 0.55 - MARGIN * 2, paperHeight - SAMPLE * 0.55 - MARGIN * 2);
            return { x: width - MARGIN - side, y: paperHeight - MARGIN - side, scale: side / size };
        }
        const side = Math.min(width, paperHeight) - MARGIN * 2;
        return { x: (width - side) / 2, y: (paperHeight - side) / 2, scale: side / size };
    }

    private setPicture(p: ColouringPicture): void {
        this.picture = p;
        this.colours = p.areas.map(() => null);
        // the details layer is kept; the old areas go
        this.art.removeChild(this.details);
        this.art.removeChildren().forEach((c) => c.destroy());
        this.details.clear();
        const place = this.placing();
        this.art.position.set(place.x, place.y);
        this.art.scale.set(place.scale);
        this.areas = p.areas.map(() => {
            const g = new Graphics();
            this.art.addChild(g);
            return g;
        });
        this.art.addChild(this.details);
        this.areas.forEach((_, k) => this.drawArea(k));
        this.drawDetails(this.details, p, 3 / place.scale);
        this.drawSample();
    }

    private drawArea(k: number): void {
        const p = this.picture;
        if (!p) return;
        const { assets, palette } = this.config;
        const colour = this.colours[k];
        const g = this.areas[k].clear();
        shapeOf(g, p.areas[k]).fill(colour === null ? assets.blank : palette[colour]).stroke({ color: assets.outline, width: 3 / this.art.scale.x, join: 'round' });
    }

    private drawDetails(g: Graphics, p: ColouringPicture, width: number): void {
        const { outline } = this.config.assets;
        for (const line of p.lines) {
            g.moveTo(line[0], line[1]);
            for (let i = 2; i < line.length; i += 2) g.lineTo(line[i], line[i + 1]);
            g.stroke({ color: outline, width, cap: 'round', join: 'round' });
        }
        for (const [x, y, r] of p.dots) g.circle(x, y, r).fill(outline);
    }

    /** The small sample in the corner, in its colours, framed. */
    private drawSample(): void {
        this.sampleView.removeChildren().forEach((c) => c.destroy());
        const p = this.picture;
        if (!p?.sample) return;
        const { assets, palette } = this.config;
        const frame = new Graphics().roundRect(-4, -4, SAMPLE + 8, SAMPLE + 8, 10).fill(assets.paper).stroke({ color: assets.paperEdge, width: 2.5 });
        const art = new Graphics();
        const scale = SAMPLE / p.size;
        art.scale.set(scale);
        p.areas.forEach((shape, k) => shapeOf(art, shape).fill(palette[p.sample![k]] ?? assets.blank).stroke({ color: assets.outline, width: 2 / scale, join: 'round' }));
        this.drawDetails(art, p, 2 / scale);
        this.sampleView.addChild(frame, art);
        this.sampleView.position.set(MARGIN, MARGIN);
    }

    private paintArea(area: number, colour: number | null): void {
        if (!this.picture || area < 0 || area >= this.areas.length) return;
        this.colours[area] = colour;
        this.drawArea(area);
        const at = this.lastTap;
        this.lastTap = null;
        if (!at || colour === null) return;
        // a splash of the paint where the finger was
        const splash = new Graphics().circle(0, 0, 30).fill({ color: this.config.palette[colour], alpha: 0.45 });
        splash.position.set(at.x, at.y);
        splash.scale.set(0.2);
        this.fx.addChild(splash);
        void tween(splash.scale, { x: 1.2, y: 1.2 }, 260, ease.outQuad).done.then(() => splash.destroy());
        void tween(splash, { alpha: 0 }, 260, ease.inQuad);
    }

    /** The paint pots in one or two rows; the chosen one lifted with a gold ring. */
    private drawPots(): void {
        this.pots.removeChildren().forEach((c) => c.destroy());
        const { width, paperHeight, paintsHeight, palette, assets } = this.config;
        const rows = palette.length > 6 ? 2 : 1;
        const perRow = Math.ceil(palette.length / rows);
        const step = Math.min(66, (width - 20) / perRow);
        palette.forEach((colour, k) => {
            const row = Math.floor(k / perRow);
            const col = k % perRow;
            const inRow = row === rows - 1 ? palette.length - perRow * (rows - 1) : perRow;
            const x = width / 2 + (col - (inRow - 1) / 2) * step;
            const y = paperHeight + 8 + (paintsHeight - 8) * (rows === 1 ? 0.5 : row === 0 ? 0.27 : 0.73);
            const chosen = k === this.selected;
            const g = new Graphics();
            if (chosen) g.circle(0, 0, POT + 5).fill({ color: assets.paperEdge, alpha: 0.35 }).circle(0, 0, POT + 5).stroke({ color: assets.paperEdge, width: 3 });
            g.circle(0, 0, POT).fill(colour).stroke({ color: 0x000000, width: 2, alpha: 0.35 });
            g.ellipse(-POT * 0.35, -POT * 0.4, POT * 0.3, POT * 0.18).fill({ color: 0xffffff, alpha: 0.55 });
            g.position.set(x, y - (chosen ? 4 : 0));
            g.scale.set(chosen ? 1.1 : 1);
            this.pots.addChild(g);
        });
    }

    private potAt(x: number, y: number): number | null {
        let best: { k: number; d: number } | null = null;
        this.pots.children.forEach((pot, k) => {
            const d = Math.hypot(pot.x - x, pot.y - y);
            if (d < POT + 10 && (!best || d < best.d)) best = { k, d };
        });
        return best ? (best as { k: number }).k : null;
    }

    private down(e: FederatedPointerEvent): void {
        if (!this.touchOn) return;
        const local = this.toLocal(e.global);
        if (local.y > this.config.paperHeight) {
            const pot = this.potAt(local.x, local.y);
            if (pot !== null) this.notify('pick', pot);
            return;
        }
        const p = this.picture;
        if (!p) return;
        const px = (local.x - this.art.x) / this.art.scale.x;
        const py = (local.y - this.art.y) / this.art.scale.y;
        for (let k = p.areas.length - 1; k >= 0; k--) {
            if (!insideShape(p.areas[k], px, py)) continue;
            this.lastTap = { x: local.x, y: local.y };
            this.notify('tap', k);
            return;
        }
    }

    /** Confetti in the paints' colours falls over the paper. */
    private confetti(): void {
        const { width, paperHeight, palette } = this.config;
        const bits: { g: Graphics; vx: number; vy: number; spin: number }[] = [];
        for (let k = 0; k < 36; k++) {
            const g = new Graphics().rect(-4, -2.5, 8, 5).fill(palette[k % palette.length]);
            g.position.set(20 + ((k * 97) % (width - 40)), -10 - ((k * 53) % 60));
            g.rotation = k;
            this.fx.addChild(g);
            bits.push({ g, vx: ((k % 7) - 3) * 12, vy: 160 + ((k * 31) % 120), spin: ((k % 5) - 2) * 3 });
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
                b.g.alpha = Math.max(0, 1 - Math.max(0, age - CONFETTI_MS * 0.6) / (CONFETTI_MS * 0.4));
                if (b.g.y > paperHeight) b.g.alpha = 0;
            }
            if (age >= CONFETTI_MS || this.destroyed) {
                Ticker.shared.remove(step);
                for (const b of bits) if (!b.g.destroyed) b.g.destroy();
            }
        };
        Ticker.shared.add(step);
    }
}

/** Draws a shape's outline path on a Graphics (fill and stroke follow). */
function shapeOf(g: Graphics, s: ColouringShape): Graphics {
    if (s.kind === 'circle') return g.circle(s.x, s.y, s.r);
    if (s.kind === 'ellipse') {
        if (!s.turn) return g.ellipse(s.x, s.y, s.rx, s.ry);
        const pts: number[] = [];
        for (let k = 0; k < 40; k++) {
            const a = (k / 40) * Math.PI * 2;
            const u = Math.cos(a) * s.rx;
            const v = Math.sin(a) * s.ry;
            pts.push(s.x + u * Math.cos(s.turn) - v * Math.sin(s.turn), s.y + u * Math.sin(s.turn) + v * Math.cos(s.turn));
        }
        return g.poly(pts);
    }
    if (s.kind === 'rect') return s.round ? g.roundRect(s.x, s.y, s.w, s.h, s.round) : g.rect(s.x, s.y, s.w, s.h);
    return g.poly(s.points);
}

/** Whether a point (in the picture's box) is inside a shape. */
function insideShape(s: ColouringShape, x: number, y: number): boolean {
    if (s.kind === 'circle') return (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r ** 2;
    if (s.kind === 'ellipse') {
        const turn = -(s.turn ?? 0);
        const dx = x - s.x;
        const dy = y - s.y;
        const u = dx * Math.cos(turn) - dy * Math.sin(turn);
        const v = dx * Math.sin(turn) + dy * Math.cos(turn);
        return (u / s.rx) ** 2 + (v / s.ry) ** 2 <= 1;
    }
    if (s.kind === 'rect') return x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
    const p = s.points;
    let hit = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit;
    }
    return hit;
}
