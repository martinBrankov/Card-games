import { Container, Graphics, Polygon, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface TangramBoardConfig {
    /** The board in units (the lattice the pieces lie on). */
    cols: number;
    rows: number;
    /** Px a unit. */
    unit: number;
    padding: number;
    /** A finger that moved less than this, px, tapped. */
    tapSlop: number;
    assets: {
        wordSearchPaperImage: string | null;
        board: number;
        boardEdge: number;
        figure: number;
        figureEdge: number;
        lines: number;
        /** The pieces' colours, in order. */
        colours: number[];
        won: number;
    };
}

export interface TangramBoardCommands {
    /** The figure to cover: its pieces' polygons (flat x, y lists in units); `lines` = draw them faintly. */
    setFigure: { polygons: number[][]; lines: boolean };
    /** The pieces' polygons (flat x, y lists in units), in order; a piece only moved glides there. */
    setPieces: number[][];
    /** A gold edge on every piece (solved). */
    setWon: boolean;
    setInteractive: boolean;
}

export interface TangramBoardOutput {
    /** A piece was dragged by (dx, dy) units. */
    move: { piece: number; dx: number; dy: number };
    /** A piece was tapped. */
    tap: number;
}

const DEFAULTS: TangramBoardConfig = {
    cols: 12,
    rows: 14,
    unit: 30,
    padding: 8,
    tapSlop: 6,
    assets: {
        wordSearchPaperImage: null,
        board: 0x10161c,
        boardEdge: 0xc9a24b,
        figure: 0x05080b,
        figureEdge: 0x3a4652,
        lines: 0x55636f,
        colours: [0xd9534f, 0x2f7fd0, 0x43a047, 0xf2b632, 0x8e44ad, 0xe67e22, 0x16a5a5],
        won: 0xf5d77a,
    },
};

interface PieceView {
    root: Container;
    body: Graphics;
    /** The polygon relative to its first corner (to tell a move from a turn). */
    shape: string;
}

/**
 * A tangram board (Танграм): the dark figure to cover at the top, the seven coloured pieces drawn from polygons on
 * a lattice. A piece can be dragged (reported as a move in units – the game lands it on the lattice) or tapped (to
 * turn it). A piece that only moved glides to its new place. Origin = top-left.
 */
export class TangramBoard extends Component<TangramBoardConfig, TangramBoardCommands, TangramBoardOutput> {
    private readonly back = new Graphics();
    private readonly figure = new Graphics();
    private readonly piecesLayer = new Container({ label: 'pieces' });
    private polygons: number[][] = [];
    private figurePolygons: TangramBoardCommands['setFigure'] = { polygons: [], lines: false };
    private views: PieceView[] = [];
    private won = false;
    private tapsOn = true;
    private drag: { piece: number; x: number; y: number; startX: number; startY: number } | null = null;

    constructor(settings?: Settings<TangramBoardConfig>, context?: ComponentContext) {
        super('TangramBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.figure, this.piecesLayer);
        this.eventMode = 'static';
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.onUp(e));
        this.onCommand('setFigure', (figure) => {
            this.figurePolygons = { polygons: figure.polygons.map((p) => [...p]), lines: figure.lines };
            this.drawFigure();
        });
        this.onCommand('setPieces', (polygons) => this.showPieces(polygons));
        this.onCommand('setWon', (won) => {
            this.won = won;
            this.views.forEach((_, i) => this.drawPiece(i));
        });
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.drag = null;
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.cols * this.config.unit + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.config.rows * this.config.unit + this.config.padding * 2;
    }

    /** Px of a point in units. */
    private px(x: number, y: number): { x: number; y: number } {
        const { unit, padding } = this.config;
        return { x: padding + x * unit, y: padding + y * unit };
    }

    protected render(): void {
        const { assets } = this.config;
        this.back.clear().roundRect(0, 0, this.layoutWidth, this.layoutHeight, 12).fill({ color: assets.board, alpha: 0.85 }).stroke({ color: assets.boardEdge, width: 2 });
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        this.drawFigure();
        for (const child of this.piecesLayer.removeChildren()) child.destroy({ children: true });
        this.views = [];
        this.showPieces(this.polygons);
    }

    private trace(g: Graphics, flat: number[], dx = 0, dy = 0): Graphics {
        const { unit } = this.config;
        g.moveTo(flat[0] * unit - dx, flat[1] * unit - dy);
        for (let k = 2; k < flat.length; k += 2) g.lineTo(flat[k] * unit - dx, flat[k + 1] * unit - dy);
        return g.closePath();
    }

    private drawFigure(): void {
        const { assets, padding } = this.config;
        const g = this.figure.clear();
        g.position.set(padding, padding);
        // the same colour round each part hides the seams between them
        for (const p of this.figurePolygons.polygons) this.trace(g, p).fill(assets.figure).stroke({ color: assets.figure, width: 1.5, join: 'round' });
        if (this.figurePolygons.lines) for (const p of this.figurePolygons.polygons) this.trace(g, p).stroke({ color: assets.lines, width: 1.2, alpha: 0.8, join: 'round' });
    }

    private shapeKey(flat: number[]): string {
        return flat.map((v, k) => v - flat[k % 2]).join(',');
    }

    private showPieces(polygons: number[][]): void {
        this.polygons = polygons.map((p) => [...p]);
        polygons.forEach((flat, i) => {
            let view = this.views[i];
            if (!view) {
                view = this.makePiece(i);
                this.views[i] = view;
            }
            const shape = this.shapeKey(flat) + ':' + this.figurePolygons.polygons[i]?.join(',');
            const at = this.px(flat[0], flat[1]);
            if (shape === view.shape && this.drag?.piece !== i) {
                if (Math.abs(view.root.x - at.x) > 0.5 || Math.abs(view.root.y - at.y) > 0.5) void tween(view.root, { x: at.x, y: at.y }, 140, ease.outQuad);
                return;
            }
            view.shape = shape;
            view.root.position.set(at.x, at.y);
            this.drawPiece(i);
        });
    }

    private makePiece(i: number): PieceView {
        const root = new Container({ label: `piece ${i}` });
        const body = new Graphics();
        root.addChild(body);
        root.eventMode = 'static';
        root.cursor = 'grab';
        root.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(i, e));
        this.piecesLayer.addChild(root);
        return { root, body, shape: '' };
    }

    private drawPiece(i: number): void {
        const view = this.views[i];
        const flat = this.polygons[i];
        if (!view || !flat) return;
        const { assets, unit } = this.config;
        const colour = assets.colours[i % assets.colours.length] ?? 0xffffff;
        const dx = flat[0] * unit;
        const dy = flat[1] * unit;
        const g = view.body.clear();
        const paper = this.loadedTexture(assets.wordSearchPaperImage);
        this.trace(g, flat, dx, dy).fill(paper ? { texture: paper, textureSpace: 'local', color: colour } : colour).stroke({ color: this.won ? assets.won : 0xffffff, width: this.won ? 2.5 : 1.5, alpha: this.won ? 1 : 0.55, join: 'round' });
        const points = [];
        for (let k = 0; k < flat.length; k++) points.push(flat[k] * unit - (k % 2 ? dy : dx));
        view.root.hitArea = new Polygon(points);
        for (const child of g.removeChildren()) child.destroy();
        const target = this.figurePolygons.polygons[i];
        if (!target) return;
        // Transfer one continuous rosette from the solution into each piece's local basis.
        const clip = this.trace(new Graphics(), flat, dx, dy).fill(0xffffff);
        const art = new Graphics();
        g.addChild(art, clip);
        art.mask = clip;
        const cross = (p: number[]) => (p[2] - p[0]) * (p[5] - p[1]) - (p[4] - p[0]) * (p[3] - p[1]);
        const angle = (p: number[]) => Math.atan2(p[3] - p[1], p[2] - p[0]);
        const sign = Math.sign(cross(target) * cross(flat));
        art.scale.y = sign;
        art.rotation = angle(flat) - sign * angle(target);
        const all = this.figurePolygons.polygons.flat();
        const mid = (axis: number) => {
            const values = all.filter((_, k) => k % 2 === axis);
            return (Math.min(...values) + Math.max(...values)) / 2;
        };
        art.pivot.set((target[0] - mid(0)) * unit, (target[1] - mid(1)) * unit);
        for (let ring = 1; ring <= 9; ring++) {
            for (let k = 0; k <= 240; k++) {
                const a = k * Math.PI / 120;
                const r = unit * (ring * 0.55 + 0.18 * Math.sin(7 * a + ring * 0.35));
                const x = r * Math.cos(a), y = r * Math.sin(a);
                if (k) art.lineTo(x, y);
                else art.moveTo(x, y);
            }
            art.stroke({ color: ring % 2 ? 0xfff2b5 : 0x502e20, width: ring % 2 ? 2 : 1.4, alpha: 0.86 });
        }
    }

    private onDown(i: number, e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const view = this.views[i];
        const p = this.toLocal(e.global);
        this.piecesLayer.addChild(view.root);
        view.root.cursor = 'grabbing';
        this.drag = { piece: i, x: p.x, y: p.y, startX: view.root.x, startY: view.root.y };
    }

    private onMove(e: FederatedPointerEvent): void {
        if (!this.drag) return;
        const p = this.toLocal(e.global);
        const root = this.views[this.drag.piece].root;
        root.position.set(this.drag.startX + p.x - this.drag.x, this.drag.startY + p.y - this.drag.y);
    }

    private onUp(e: FederatedPointerEvent): void {
        const drag = this.drag;
        if (!drag) return;
        this.drag = null;
        const p = this.toLocal(e.global);
        const dx = p.x - drag.x;
        const dy = p.y - drag.y;
        this.views[drag.piece].root.cursor = 'grab';
        if (Math.hypot(dx, dy) < this.config.tapSlop) {
            this.views[drag.piece].root.position.set(drag.startX, drag.startY);
            this.notify('tap', drag.piece);
            return;
        }
        this.notify('move', { piece: drag.piece, dx: dx / this.config.unit, dy: dy / this.config.unit });
    }
}
