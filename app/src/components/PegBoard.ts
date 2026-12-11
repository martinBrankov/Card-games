import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { pieceSprite } from './base/boardPicture';

/** A point in board units (1 = the distance between neighbouring holes). */
export interface PegPoint {
    x: number;
    y: number;
}

export interface PegBoardConfig {
    /** Every hole, in units. */
    holes: PegPoint[];
    /** Px per unit. */
    unit: number;
    padding: number;
    /** Polygons (in units) drawn as the board's plate; [] = a rounded box round the holes. */
    outline: PegPoint[][];
    /** Holes ringed in a colour (the players' home points). */
    zones: { holes: number[]; color: number }[];
    /** Ms per hop of a moving marble. */
    hopMs: number;
    assets: {
        board: number;
        boardEdge: number;
        hole: number;
        /** Colour of player 1, 2, … marbles. */
        marbles: number[];
        /** Where the chosen marble may go; the chosen marble's ring. */
        target: number;
        selected: number;
        /** The path of the last move. */
        trace: number;
        /** Pictures (asset aliases): the board (fills the component), each player's marble; missing → drawn. */
        boardImage: string | null;
        marbleImages: (string | null)[];
    };
}

export interface PegBoardCommands {
    /** Every hole: 0 = empty, n = a marble of player n. */
    setMarbles: number[];
    /** A marble hops along a path (from, …, to) – send it before the new `setMarbles`. */
    move: { path: number[] };
    /** Holes to mark as possible destinations; [] = none. */
    setTargets: number[];
    setSelected: number | null;
    /** The path of the last move, drawn faintly; [] = none. */
    setTrace: number[];
    setInteractive: boolean;
}

export interface PegBoardOutput {
    /** A hole was tapped (the nearest within reach). */
    tap: number;
}

const DEFAULTS: PegBoardConfig = {
    holes: [],
    unit: 28,
    padding: 20,
    outline: [],
    zones: [],
    hopMs: 150,
    assets: {
        board: 0x5a3b20,
        boardEdge: 0xc9a24b,
        hole: 0x1c120a,
        marbles: [0xe0b046, 0x2f6fd0],
        target: 0xf0c96e,
        selected: 0xfff2c4,
        trace: 0xf0c96e,
        boardImage: null,
        marbleImages: [],
    },
};

/**
 * A board of holes and marbles (Китайска дама): the game gives the holes' places, the plate's outline and
 * the home points; marbles hop along a path when they move. The chosen marble is ringed, its destinations
 * marked, the last move traced. Taps come out as the nearest hole. Origin = top-left.
 */
export class PegBoard extends Component<PegBoardConfig, PegBoardCommands, PegBoardOutput> {
    private readonly picture = new Sprite();
    private readonly plate = new Graphics();
    private readonly traceLayer = new Graphics();
    private readonly marks = new Graphics();
    private readonly layer = new Container({ label: 'marbles' });
    private views = new Map<number, { view: Container; player: number }>();
    private marbles: number[] = [];
    private targets: number[] = [];
    private selected: number | null = null;
    private trace: number[] = [];
    private tapsOn = true;

    constructor(settings?: Settings<PegBoardConfig>, context?: ComponentContext) {
        super('PegBoard', DEFAULTS, settings, context);
        this.addChild(this.picture, this.plate, this.traceLayer, this.marks, this.layer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setMarbles', (marbles) => this.show(marbles, true));
        this.onCommand('move', ({ path }) => this.hop(path));
        this.onCommand('setTargets', (targets) => {
            this.targets = [...targets];
            this.drawMarks();
        });
        this.onCommand('setSelected', (selected) => {
            this.selected = selected;
            this.drawMarks();
        });
        this.onCommand('setTrace', (trace) => {
            this.trace = [...trace];
            this.drawTrace();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    private get extent(): { minX: number; minY: number; maxX: number; maxY: number } {
        const { holes } = this.config;
        if (!holes.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
        return {
            minX: Math.min(...holes.map((h) => h.x)),
            minY: Math.min(...holes.map((h) => h.y)),
            maxX: Math.max(...holes.map((h) => h.x)),
            maxY: Math.max(...holes.map((h) => h.y)),
        };
    }

    get layoutWidth(): number {
        const b = this.extent;
        return (b.maxX - b.minX) * this.config.unit + this.config.padding * 2;
    }

    get layoutHeight(): number {
        const b = this.extent;
        return (b.maxY - b.minY) * this.config.unit + this.config.padding * 2;
    }

    /** A point in units → px. */
    private px(p: PegPoint): { x: number; y: number } {
        const b = this.extent;
        const { unit, padding } = this.config;
        return { x: padding + (p.x - b.minX) * unit, y: padding + (p.y - b.minY) * unit };
    }

    private spot(index: number): { x: number; y: number } {
        return this.px(this.config.holes[index] ?? { x: 0, y: 0 });
    }

    protected render(): void {
        const { holes, unit, outline, zones, assets } = this.config;
        const w = this.layoutWidth;
        const h = this.layoutHeight;
        const g = this.plate.clear();
        const picture = this.loadedTexture(assets.boardImage);
        this.picture.visible = Boolean(picture);
        if (picture) {
            this.picture.texture = picture;
            this.picture.setSize(w, h);
        } else if (outline.length) {
            const flat = (poly: PegPoint[]) => poly.flatMap((p) => {
                const q = this.px(p);
                return [q.x, q.y];
            });
            for (const poly of outline) g.poly(flat(poly)).fill(assets.board);
            for (const poly of outline) g.poly(flat(poly)).stroke({ color: assets.boardEdge, width: 2.5, join: 'round' });
        } else g.roundRect(0, 0, w, h, 18).fill(assets.board).stroke({ color: assets.boardEdge, width: 2.5 });
        const zoneOf = new Map<number, number>();
        for (const z of zones) for (const i of z.holes) zoneOf.set(i, z.color);
        const r = unit * 0.3;
        holes.forEach((_, i) => {
            const { x, y } = this.spot(i);
            const zone = zoneOf.get(i);
            if (zone !== undefined) g.circle(x, y, r + 3).fill({ color: zone, alpha: 0.45 });
            g.circle(x, y, r).fill(assets.hole);
            g.circle(x, y + 1, r).stroke({ color: 0xffffff, width: 1, alpha: 0.12 });
        });
        this.hitArea = new Rectangle(0, 0, w, h);
        for (const { view } of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        const marbles = this.marbles;
        this.marbles = [];
        this.show(marbles, false);
        this.drawTrace();
        this.drawMarks();
    }

    /** A marble of player `n`: its picture or a drawn glass ball. */
    private drawMarble(view: Container, n: number): void {
        const { unit, assets } = this.config;
        const r = unit * 0.4;
        for (const child of view.removeChildren()) child.destroy();
        const g = new Graphics().circle(1, 2, r).fill({ color: 0x000000, alpha: 0.35 });
        view.addChild(g);
        const picture = this.loadedTexture(assets.marbleImages[n - 1] ?? null);
        if (picture) {
            view.addChild(pieceSprite(picture, r * 2));
            return;
        }
        const color = assets.marbles[(n - 1) % Math.max(1, assets.marbles.length)] ?? 0xffffff;
        g.circle(0, 0, r).fill(color).stroke({ color: 0x000000, width: 1, alpha: 0.35 });
        g.circle(r * 0.18, r * 0.22, r * 0.62).fill({ color: 0x000000, alpha: 0.14 });
        g.circle(-r * 0.32, -r * 0.34, r * 0.3).fill({ color: 0xffffff, alpha: 0.55 });
    }

    private show(marbles: number[], animate: boolean): void {
        this.marbles = [...marbles];
        marbles.forEach((n, i) => {
            const known = this.views.get(i);
            if (!n) {
                if (known) {
                    this.views.delete(i);
                    if (animate) void tween(known.view, { alpha: 0 }, 160).done.then(() => known.view.destroy({ children: true }));
                    else known.view.destroy({ children: true });
                }
                return;
            }
            if (known && known.player === n) return;
            if (known) {
                this.drawMarble(known.view, n);
                known.player = n;
                return;
            }
            const view = new Container();
            view.position.set(this.spot(i).x, this.spot(i).y);
            this.drawMarble(view, n);
            this.layer.addChild(view);
            this.views.set(i, { view, player: n });
        });
    }

    /** The marble at the path's start hops hole by hole to its end (it belongs to the end at once). */
    private hop(path: number[]): void {
        if (path.length < 2) return;
        const known = this.views.get(path[0]);
        if (!known) return;
        this.views.delete(path[0]);
        const end = path[path.length - 1];
        this.views.get(end)?.view.destroy({ children: true });
        this.views.set(end, known);
        const { view } = known;
        this.layer.addChild(view);
        const { hopMs } = this.config;
        let chain = Promise.resolve();
        for (const hole of path.slice(1)) {
            const { x, y } = this.spot(hole);
            chain = chain.then(async () => {
                if (view.destroyed) return;
                void tween(view.scale, { x: 1.18, y: 1.18 }, hopMs / 2, ease.outQuad).done.then(() => !view.destroyed && tween(view.scale, { x: 1, y: 1 }, hopMs / 2, ease.inQuad));
                await tween(view, { x, y }, hopMs, ease.inOutQuad).done;
            });
        }
    }

    private drawTrace(): void {
        const { unit, assets } = this.config;
        const g = this.traceLayer.clear();
        if (this.trace.length < 2) return;
        const pts = this.trace.map((i) => this.spot(i));
        g.moveTo(pts[0].x, pts[0].y);
        for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
        g.stroke({ color: assets.trace, width: 2.5, alpha: 0.5, cap: 'round', join: 'round' });
        g.circle(pts[0].x, pts[0].y, unit * 0.14).fill({ color: assets.trace, alpha: 0.5 });
    }

    private drawMarks(): void {
        const { unit, assets } = this.config;
        const g = this.marks.clear();
        for (const t of this.targets) {
            const { x, y } = this.spot(t);
            g.circle(x, y, unit * 0.16).fill({ color: assets.target, alpha: 0.9 });
            g.circle(x, y, unit * 0.32).stroke({ color: assets.target, width: 1.5, alpha: 0.7 });
        }
        if (this.selected !== null) {
            const { x, y } = this.spot(this.selected);
            g.circle(x, y, unit * 0.5).stroke({ color: assets.selected, width: 3 });
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        let best = -1;
        let bestD = this.config.unit * 0.6;
        this.config.holes.forEach((_, i) => {
            const s = this.spot(i);
            const d = Math.hypot(s.x - p.x, s.y - p.y);
            if (d < bestD) {
                bestD = d;
                best = i;
            }
        });
        if (best >= 0) this.notify('tap', best);
    }
}
