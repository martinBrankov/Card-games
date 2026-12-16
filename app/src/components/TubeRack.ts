import { Container, Graphics, Rectangle } from 'pixi.js';
import { ease, tween, type Settings, type TweenHandle } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { pieceSprite } from './base/boardPicture';

export interface TubeRackConfig {
    /** The box the tubes are fitted and centred into, px. */
    maxWidth: number;
    maxHeight: number;
    /** Layers a tube holds. */
    capacity: number;
    /** The most tubes in one row (more go to a second row). */
    perRow: number;
    /** How far a picked tube rises, px. */
    lift: number;
    /** Ms a pour takes. */
    pourMs: number;
    assets: {
        glass: number;
        glassEdge: number;
        cork: number;
        shelf: number;
        shelfEdge: number;
        /** The liquid of each colour index. */
        colours: number[];
        /** A picture of the shelf under each row (asset alias); missing = drawn. */
        shelfImage: string | null;
    };
}

export interface TubeRackCommands {
    /** The tubes' layers (bottom → top); `pour` = this change is a pour from one tube to another (animated). */
    setTubes: { tubes: number[][]; pour?: { from: number; to: number } };
    /** The picked tube (raised), or −1. */
    setSelected: number;
    setInteractive: boolean;
}

export interface TubeRackOutput {
    /** A tube was tapped. */
    tap: number;
}

const DEFAULTS: TubeRackConfig = {
    maxWidth: 376,
    maxHeight: 420,
    capacity: 4,
    perRow: 7,
    lift: 16,
    pourMs: 860,
    assets: {
        glass: 0xbfe3ff,
        glassEdge: 0xe8f4ff,
        cork: 0xa0703c,
        shelf: 0x4a2f1a,
        shelfEdge: 0xc9a24b,
        colours: [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xf06292, 0x8d6e63, 0xc0ca33, 0x3949ab, 0xeceff1],
        shelfImage: null,
    },
};

interface TubeView {
    root: Container;
    liquid: Graphics;
}

interface Geometry {
    rows: number;
    /** Tubes in the first row. */
    first: number;
    slot: number;
    width: number;
    layer: number;
    height: number;
    rowHeight: number;
    top: number;
}

const SHELF = 12;

/**
 * Glass tubes of coloured layers on shelves (Сортирай течностите), fitted into a fixed box in one or two rows.
 * A picked tube rises; a pour shows a stream from the raised tube while one level sinks and the other rises; a
 * full tube of one colour gets a cork. Taps give the tube. Origin = top-left.
 */
export class TubeRack extends Component<TubeRackConfig, TubeRackCommands, TubeRackOutput> {
    private readonly shelves = new Container({ label: 'shelves' });
    private readonly rack = new Container({ label: 'tubes' });
    private readonly stream = new Graphics();
    private views: TubeView[] = [];
    private tubes: number[][] = [];
    private selected = -1;
    private pouringFrom = -1;
    private pouring: TweenHandle | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<TubeRackConfig>, context?: ComponentContext) {
        super('TubeRack', DEFAULTS, settings, context);
        this.addChild(this.shelves, this.rack, this.stream);
        this.onCommand('setTubes', ({ tubes, pour }) => this.show(tubes, pour));
        this.onCommand('setSelected', (tube) => {
            this.selected = tube;
            this.raise();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.maxWidth;
    }

    get layoutHeight(): number {
        return this.config.maxHeight;
    }

    private get geometry(): Geometry {
        const { maxWidth, maxHeight, capacity, perRow, lift } = this.config;
        const n = Math.max(1, this.tubes.length);
        const rows = n > perRow ? 2 : 1;
        const first = Math.ceil(n / rows);
        const slot = maxWidth / Math.max(first, 5);
        const rowHeight = maxHeight / rows;
        const width = Math.min(46, slot * 0.66);
        const layer = Math.min(width * 1.1, (rowHeight - lift - SHELF - 14) / (capacity + 0.6));
        const height = layer * (capacity + 0.5) + 2;
        const top = (maxHeight - rows * rowHeight) / 2 + (rowHeight - height - lift - SHELF) / 2 + lift;
        return { rows, first, slot, width, layer, height, rowHeight, top };
    }

    /** Where tube i stands (its mouth's centre, not raised). */
    private home(i: number): { x: number; y: number } {
        const g = this.geometry;
        const row = i < g.first ? 0 : 1;
        const inRow = row === 0 ? Math.min(g.first, this.tubes.length) : this.tubes.length - g.first;
        const k = row === 0 ? i : i - g.first;
        return { x: (this.config.maxWidth - inRow * g.slot) / 2 + g.slot * (k + 0.5), y: g.top + row * g.rowHeight };
    }

    private colour(k: number): number {
        const list = this.config.assets.colours;
        return list[k % list.length] ?? 0xffffff;
    }

    /** The tube's outline (mouth at 0, 0), inset by `inset` px – the glass and the liquid's mask. */
    private outline(g: Graphics, inset: number): Graphics {
        const { width, height } = this.geometry;
        const r = width / 2 - inset;
        return g
            .moveTo(-r, inset)
            .lineTo(-r, height - inset - r)
            .arc(0, height - inset - r, r, Math.PI, 0, true)
            .lineTo(r, inset)
            .closePath();
    }

    protected render(): void {
        this.pouring?.stop();
        this.pouring = null;
        this.pouringFrom = -1;
        this.stream.clear();
        for (const child of this.rack.removeChildren()) child.destroy({ children: true });
        for (const child of this.shelves.removeChildren()) child.destroy({ children: true });
        this.views = this.tubes.map((_, i) => this.makeTube(i));
        this.drawShelves();
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        this.views.forEach((_, i) => this.fill(i, this.tubes[i], [], [], 0));
        this.raise(true);
    }

    private makeTube(i: number): TubeView {
        const { assets, lift } = this.config;
        const g = this.geometry;
        const root = new Container({ label: `tube ${i}` });
        const back = this.outline(new Graphics(), 0).fill({ color: assets.glass, alpha: 0.12 });
        const liquid = new Graphics();
        const mask = this.outline(new Graphics(), 2.5).fill(0xffffff);
        liquid.mask = mask;
        const glass = this.outline(new Graphics(), 0).stroke({ color: assets.glassEdge, width: 2, alpha: 0.75 });
        glass.roundRect(-g.width / 2 - 3, -3, g.width + 6, 6, 3).fill({ color: assets.glassEdge, alpha: 0.85 });
        glass.roundRect(-g.width / 2 + 5, 8, 3.5, g.height - g.width / 2 - 8, 2).fill({ color: 0xffffff, alpha: 0.28 });
        root.addChild(back, liquid, mask, glass);
        const { x, y } = this.home(i);
        root.position.set(x, y);
        root.eventMode = 'static';
        root.cursor = 'pointer';
        root.hitArea = new Rectangle(-g.slot / 2, -lift - 6, g.slot, g.height + lift + SHELF + 8);
        root.on('pointertap', () => !this.pouring && this.tapsOn && this.notify('tap', i));
        this.rack.addChild(root);
        return { root, liquid };
    }

    private drawShelves(): void {
        const { assets, maxWidth } = this.config;
        const g = this.geometry;
        for (let row = 0; row < g.rows; row++) {
            const inRow = row === 0 ? Math.min(g.first, this.tubes.length) : this.tubes.length - g.first;
            if (inRow <= 0) continue;
            const w = Math.min(maxWidth, inRow * g.slot + 10);
            const x = (maxWidth - w) / 2;
            const y = g.top + row * g.rowHeight + g.height - 4;
            const picture = this.loadedTexture(assets.shelfImage);
            if (picture) {
                const s = pieceSprite(picture, w, SHELF + 6);
                s.width = w;
                s.position.set(x + w / 2, y + (SHELF + 6) / 2);
                this.shelves.addChild(s);
                continue;
            }
            this.shelves.addChild(
                new Graphics()
                    .roundRect(x, y + 3, w, SHELF, 4)
                    .fill({ color: 0x000000, alpha: 0.35 })
                    .roundRect(x, y, w, SHELF, 4)
                    .fill(assets.shelf)
                    .stroke({ color: assets.shelfEdge, width: 1.5 }),
            );
        }
    }

    /** Draws a tube's liquid: `kept` layers, `going` shrinking to nothing and `coming` growing as t goes 0 → 1. */
    private fill(i: number, kept: number[], going: number[], coming: number[], t: number): void {
        const view = this.views[i];
        if (!view) return;
        const { capacity, assets } = this.config;
        const g = this.geometry;
        const bottom = g.height - 2.5;
        const l = view.liquid.clear();
        let level = 0;
        const layer = (colour: number, amount: number) => {
            if (amount <= 0.001) return;
            l.rect(-g.width / 2, bottom - (level + amount) * g.layer, g.width, amount * g.layer + 0.6).fill(this.colour(colour));
            level += amount;
        };
        for (const c of kept) layer(c, 1);
        for (const c of going) layer(c, 1 - t);
        for (const c of coming) layer(c, t);
        if (level > 0) l.rect(-g.width / 2, bottom - level * g.layer, g.width, 2.5).fill({ color: 0xffffff, alpha: 0.22 });
        const done = !going.length && !coming.length && kept.length === capacity && kept.every((c) => c === kept[0]);
        const cork = view.root.getChildByLabel('cork');
        if (done && !cork) {
            const corkView = new Graphics({ label: 'cork' })
                .roundRect(-g.width / 2 + 3, -9, g.width - 6, 13, 3)
                .fill(assets.cork)
                .stroke({ color: 0x3a2412, width: 1.2 });
            view.root.addChild(corkView);
        } else if (!done && cork) cork.destroy();
    }

    private show(tubes: number[][], pour?: { from: number; to: number }): void {
        const before = this.tubes;
        this.tubes = tubes.map((t) => [...t]);
        if (before.length !== tubes.length || !this.views.length) {
            this.render();
            return;
        }
        this.pouring?.stop();
        this.pouring = null;
        this.pouringFrom = -1;
        this.stream.clear();
        this.views.forEach(({ root }, i) => {
            root.rotation = 0;
            root.position.copyFrom(this.home(i));
        });
        if (!pour || !before[pour.from] || !before[pour.to]) {
            this.views.forEach((_, i) => this.fill(i, this.tubes[i], [], [], 0));
            return;
        }
        this.animatePour(before, pour.from, pour.to);
    }

    /** One level sinks, the other rises, a stream joins the raised tube's mouth to the other's. */
    private animatePour(before: number[][], from: number, to: number): void {
        const keep = (a: number[], b: number[]) => {
            let k = 0;
            while (k < a.length && k < b.length && a[k] === b[k]) k++;
            return k;
        };
        const kf = keep(before[from], this.tubes[from]);
        const kt = keep(before[to], this.tubes[to]);
        const colour = this.colour(before[from][before[from].length - 1] ?? 0);
        const progress = { t: 0 };
        this.views.forEach((_, i) => i !== from && i !== to && this.fill(i, this.tubes[i], [], [], 0));
        this.pouringFrom = from;
        const root = this.views[from].root;
        this.rack.addChild(root);
        const a = this.home(from), b = this.home(to);
        const dir = b.x > this.layoutWidth / 2 ? 1 : -1;
        const draw = () => {
            const travel = ease.inOutQuad(Math.min(1, progress.t * 3.5, (1 - progress.t) * 3.5));
            const pour = Math.max(0, Math.min(1, (progress.t - 0.29) / 0.42));
            root.position.set(a.x + (b.x - a.x) * travel, a.y + (b.y - 30 - a.y) * travel - 20 * Math.sin(Math.PI * travel));
            root.rotation = dir * travel * 1.48;
            this.fill(from, before[from].slice(0, kf), before[from].slice(kf), this.tubes[from].slice(kf), pour);
            this.fill(to, before[to].slice(0, kt), before[to].slice(kt), this.tubes[to].slice(kt), pour);
            this.drawStream(from, to, colour, pour);
        };
        draw();
        const handle = tween(progress, { t: 1 }, this.config.pourMs, t => t, draw);
        this.pouring = handle;
        void handle.done.then(() => {
            if (this.pouring !== handle || this.destroyed) return;
            this.pouring = null;
            this.pouringFrom = -1;
            this.stream.clear();
            this.fill(from, this.tubes[from], [], [], 0);
            this.fill(to, this.tubes[to], [], [], 0);
            this.raise();
        });
    }

    private drawStream(from: number, to: number, colour: number, t: number): void {
        const g = this.geometry;
        const s = this.stream.clear();
        if (t <= 0.04 || t >= 0.96) return;
        const a = this.views[from].root.position;
        const b = this.home(to);
        const surface = b.y + g.height - 2.5 - this.tubes[to].length * g.layer * t;
        s.moveTo(a.x, a.y).lineTo(b.x, b.y).lineTo(b.x, Math.max(b.y, surface));
        s.stroke({ color: colour, width: 5, cap: 'round', join: 'round', alpha: 0.95 });
    }

    /** Raises the picked (or pouring) tube, lowers the rest. */
    private raise(now = false): void {
        this.views.forEach((view, i) => {
            if (i === this.pouringFrom) return;
            const home = this.home(i);
            const y = home.y - (i === this.selected || i === this.pouringFrom ? this.config.lift : 0);
            if (now) view.root.y = y;
            else if (Math.abs(view.root.y - y) > 0.5) void tween(view.root, { y }, 110, ease.outQuad);
        });
    }
}
