import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent, type Texture } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { fitInside } from './base/boardPicture';

/** The shapes it knows how to draw (pictures can be anything, by the same names). */
export type ShapeKind = 'circle' | 'square' | 'triangle' | 'star' | 'heart' | 'hexagon';

/** A hole on the board: where it is (0…1 of the board's width and height) and which shape fits. */
export interface SortSlot {
    id: number;
    kind: string;
    x: number;
    y: number;
}

export interface SortPiece {
    id: number;
    kind: string;
}

export interface ShapeSorterConfig {
    width: number;
    /** The board with the holes, and the tray under it with the pieces, px. */
    boardHeight: number;
    trayHeight: number;
    /** Size of a piece (and its hole), px. */
    piece: number;
    /** Pieces per row in the tray. */
    perRow: number;
    assets: {
        board: number;
        boardEdge: number;
        tray: number;
        /** Each shape's colour (drawn pieces, and the hint in the holes) and picture (asset alias or null). */
        kinds: Record<string, { color: number; image: string | null }>;
        boardImage: string | null;
    };
}

export interface ShapeSorterCommands {
    /** A new board: the holes, the pieces in the tray; `hint` = holes in their shape's colour. */
    setRound: { slots: SortSlot[]; pieces: SortPiece[]; hint: boolean };
    /** A piece goes into a hole (it slides in and stays). */
    place: { piece: number; slot: number };
    /** A piece that does not fit: it shakes its head and goes back to the tray. */
    reject: number;
    /** All in: every piece hops. */
    celebrate: void;
    setInteractive: boolean;
}

export interface ShapeSorterOutput {
    /** A piece was picked up. */
    grab: number;
    /** A piece was let go over a hole (or over none: null). */
    drop: { piece: number; slot: number | null };
}

const DEFAULTS: ShapeSorterConfig = {
    width: 360,
    boardHeight: 250,
    trayHeight: 200,
    piece: 84,
    perRow: 3,
    assets: {
        board: 0xd9a066,
        boardEdge: 0x8a5a2b,
        tray: 0x5a3a20,
        kinds: {
            circle: { color: 0xe53935, image: null },
            square: { color: 0x1e88e5, image: null },
            triangle: { color: 0x43a047, image: null },
            star: { color: 0xfdd835, image: null },
            heart: { color: 0xec407a, image: null },
            hexagon: { color: 0xfb8c00, image: null },
        },
        boardImage: null,
    },
};

/** How close (part of a piece) a dropped piece's middle must be to a hole's middle. */
const REACH = 0.7;
/** A dragged piece sits this far above the finger (so the finger does not hide it), px. */
const LIFT = 26;

interface PieceView {
    id: number;
    kind: string;
    view: Container;
    home: { x: number; y: number };
    placed: boolean;
}

/** Draws a shape centred on (0, 0) in a `size` box. */
function drawShape(g: Graphics, kind: string, size: number, color: number, alpha = 1): Graphics {
    const r = size / 2;
    const fill = { color, alpha };
    if (kind === 'circle') return g.circle(0, 0, r * 0.92).fill(fill);
    if (kind === 'square') return g.roundRect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64, r * 0.16).fill(fill);
    if (kind === 'triangle') return g.poly([0, -r * 0.92, r * 0.95, r * 0.75, -r * 0.95, r * 0.75]).fill(fill);
    if (kind === 'star') return g.star(0, r * 0.06, 5, r * 0.98, r * 0.45).fill(fill);
    if (kind === 'hexagon') return g.regularPoly(0, 0, r * 0.92, 6).fill(fill);
    if (kind === 'heart') {
        return g
            .moveTo(0, r * 0.85)
            .bezierCurveTo(-r * 1.2, r * 0.05, -r * 0.75, -r * 1.05, 0, -r * 0.45)
            .bezierCurveTo(r * 0.75, -r * 1.05, r * 1.2, r * 0.05, 0, r * 0.85)
            .fill(fill);
    }
    return g.circle(0, 0, r * 0.9).fill(fill);
}

/**
 * A shape sorter for small children: a board with holes and a tray of pieces under it. A piece is
 * dragged with a finger and let go over a hole (`drop`); the game says whether it fits (`place`: it
 * slides in) or not (`reject`: it shakes and goes back). Holes are the piece's own silhouette (dark,
 * or in its colour as a hint). Pieces are pictures per kind or drawn shapes. Origin = top-left.
 */
export class ShapeSorter extends Component<ShapeSorterConfig, ShapeSorterCommands, ShapeSorterOutput> {
    private readonly board = new Container({ label: 'board' });
    private readonly holes = new Container({ label: 'holes' });
    private readonly layer = new Container({ label: 'pieces' });
    private slots: SortSlot[] = [];
    private pieces: PieceView[] = [];
    private round: { slots: SortSlot[]; pieces: SortPiece[]; hint: boolean } = { slots: [], pieces: [], hint: false };
    private drag: { piece: PieceView; dx: number; dy: number } | null = null;
    private touchOn = true;

    constructor(settings?: Settings<ShapeSorterConfig>, context?: ComponentContext) {
        super('ShapeSorter', DEFAULTS, settings, context);
        this.addChild(this.board, this.holes, this.layer);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', () => this.onUp());
        this.on('pointerupoutside', () => this.onUp());
        this.onCommand('setRound', (round) => {
            this.round = round;
            this.build();
        });
        this.onCommand('place', ({ piece, slot }) => this.place(piece, slot));
        this.onCommand('reject', (piece) => this.reject(piece));
        this.onCommand('celebrate', () => this.celebrate());
        this.onCommand('setInteractive', (on) => (this.touchOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.boardHeight + 12 + this.config.trayHeight;
    }

    private get trayTop(): number {
        return this.config.boardHeight + 12;
    }

    protected render(): void {
        const { width, boardHeight, trayHeight, assets } = this.config;
        this.board.removeChildren().forEach((c) => c.destroy({ children: true }));
        const picture = this.loadedTexture(assets.boardImage);
        if (picture) {
            const s = new Sprite(picture);
            s.setSize(width, boardHeight);
            this.board.addChild(new Graphics().roundRect(2, 7, width - 4, boardHeight - 2, 22).fill({ color: 0x000000, alpha: 0.3 }), s);
        } else {
            this.board.addChild(new Graphics().roundRect(0, 0, width, boardHeight, 22).fill(assets.board).stroke({ color: assets.boardEdge, width: 4 }));
        }
        this.board.addChild(new Graphics().roundRect(0, this.trayTop, width, trayHeight, 22).fill({ color: assets.tray, alpha: 0.55 }));
        this.hitArea = new Rectangle(0, 0, width, this.layoutHeight);
        this.build();
    }

    private look(kind: string): { color: number; texture: Texture | null } {
        const k = this.config.assets.kinds[kind];
        return { color: k?.color ?? 0xc9a24b, texture: this.loadedTexture(k?.image) };
    }

    /** A piece's picture (or drawn shape) centred on (0, 0); `hole` = its silhouette. */
    private shape(kind: string, size: number, hole: 'dark' | 'hint' | null): Container {
        const { color, texture } = this.look(kind);
        const tone = hole === 'hint' ? darker(color, 0.55) : 0x000000;
        if (texture) {
            const s = new Sprite(texture);
            s.anchor.set(0.5);
            fitInside(s, size, size);
            if (hole) {
                s.tint = tone;
                s.alpha = hole === 'hint' ? 0.75 : 0.5;
            }
            return s;
        }
        if (hole) return drawShape(new Graphics(), kind, size, tone, hole === 'hint' ? 0.75 : 0.45);
        const g = drawShape(new Graphics(), kind, size, color);
        drawShape(g, kind, size * 0.6, 0xffffff, 0.18);
        return g;
    }

    /** Lays out the holes and the pieces of the round. */
    private build(): void {
        const { width, boardHeight, trayHeight, piece, perRow } = this.config;
        this.drag = null;
        this.holes.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.layer.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.slots = this.round.slots;
        for (const slot of this.slots) {
            const hole = this.shape(slot.kind, piece * 1.04, this.round.hint ? 'hint' : 'dark');
            hole.position.set(slot.x * width, slot.y * boardHeight);
            this.holes.addChild(hole);
        }
        const n = this.round.pieces.length;
        const rows = Math.max(1, Math.ceil(n / perRow));
        this.pieces = this.round.pieces.map((p, k) => {
            const row = Math.floor(k / perRow);
            const inRow = Math.min(perRow, n - row * perRow);
            const col = k % perRow;
            const home = { x: (width * (col + 0.5)) / inRow, y: this.trayTop + (trayHeight * (row + 0.5)) / rows };
            const view = new Container({ label: `piece-${p.kind}` });
            view.addChild(new Graphics().ellipse(0, piece * 0.42, piece * 0.36, piece * 0.08).fill({ color: 0x000000, alpha: 0.25 }), this.shape(p.kind, piece, null));
            view.position.set(home.x, home.y);
            this.layer.addChild(view);
            return { id: p.id, kind: p.kind, view, home, placed: false };
        });
    }

    private place(id: number, slotId: number): void {
        const p = this.pieces.find((x) => x.id === id);
        const slot = this.slots.find((s) => s.id === slotId);
        if (!p || !slot) return;
        p.placed = true;
        if (this.drag?.piece === p) this.drag = null;
        const view = p.view;
        const to = { x: slot.x * this.config.width, y: slot.y * this.config.boardHeight };
        void tween(view, to, 160, ease.outQuad).done.then(() => {
            if (view.destroyed) return;
            return tween(view.scale, { x: 1.15, y: 1.15 }, 110, ease.outQuad).done.then(() => !view.destroyed && tween(view.scale, { x: 1, y: 1 }, 180, ease.outBack));
        });
    }

    private reject(id: number): void {
        const p = this.pieces.find((x) => x.id === id);
        if (!p) return;
        if (this.drag?.piece === p) this.drag = null;
        const view = p.view;
        view.scale.set(1);
        const x = view.x;
        const steps: [Partial<{ x: number; y: number }>, number][] = [[{ x: x - 10 }, 60], [{ x: x + 10 }, 90], [{ x }, 60], [{ x: p.home.x, y: p.home.y }, 260]];
        void (async () => {
            for (const [to, ms] of steps) {
                if (view.destroyed) return;
                await tween(view, to, ms, ease.outQuad).done;
            }
        })();
    }

    private celebrate(): void {
        this.pieces.forEach((p, k) => {
            const view = p.view;
            setTimeout(() => {
                if (view.destroyed) return;
                const y = view.y;
                void tween(view, { y: y - 16 }, 150, ease.outQuad).done.then(() => !view.destroyed && tween(view, { y }, 220, ease.inQuad));
            }, 200 + k * 90);
        });
    }

    // ---------------------------------------------------------------- dragging

    private onDown(e: FederatedPointerEvent): void {
        if (!this.touchOn || this.drag) return;
        const pt = this.toLocal(e.global);
        const reach = this.config.piece * 0.6;
        const hit = [...this.pieces].reverse().find((p) => !p.placed && Math.hypot(p.view.x - pt.x, p.view.y - pt.y) < reach);
        if (!hit) return;
        this.layer.addChild(hit.view);
        this.drag = { piece: hit, dx: hit.view.x - pt.x, dy: hit.view.y - pt.y - LIFT };
        hit.view.y -= LIFT;
        hit.view.scale.set(1.12);
        this.notify('grab', hit.id);
    }

    private onMove(e: FederatedPointerEvent): void {
        if (!this.drag) return;
        const pt = this.toLocal(e.global);
        this.drag.piece.view.position.set(pt.x + this.drag.dx, pt.y + this.drag.dy);
    }

    private onUp(): void {
        const drag = this.drag;
        if (!drag) return;
        this.drag = null;
        const view = drag.piece.view;
        view.scale.set(1);
        const { width, boardHeight, piece } = this.config;
        const near = this.slots
            .map((s) => ({ s, d: Math.hypot(s.x * width - view.x, s.y * boardHeight - view.y) }))
            .filter((x) => x.d < piece * REACH)
            .sort((a, b) => a.d - b.d)[0];
        this.notify('drop', { piece: drag.piece.id, slot: near?.s.id ?? null });
    }
}

/** `color` with each channel times `k`. */
function darker(color: number, k: number): number {
    const r = Math.round(((color >> 16) & 255) * k);
    const g = Math.round(((color >> 8) & 255) * k);
    const b = Math.round((color & 255) * k);
    return (r << 16) | (g << 8) | b;
}
