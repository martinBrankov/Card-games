import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { pieceSprite } from './base/boardPicture';

/** A round piece on a point: `id` follows it while it moves, `side` 1 or 2 colours it, `label` is written on it. */
export interface PointPiece {
    id: string;
    at: number;
    side: 1 | 2;
    label: string;
    /** Its picture (asset alias); missing → a drawn disc with the label. */
    image?: string | null;
    /** Turned round (the far side's pieces in Шоги). */
    flip?: boolean;
    /** The label in the accent colour (a promoted piece). */
    accent?: boolean;
}

export interface PointBoardConfig {
    /** `points`: pieces on the line crossings (Китайски шах); `cells`: in the squares (Шоги). */
    mode: 'points' | 'cells';
    /** Points (or cells) across and down. */
    columns: number;
    rows: number;
    /** Distance between points, px. */
    cell: number;
    padding: number;
    /** A river after this row: the inner files break there (null = none). */
    river: number | null;
    /** Rectangles of points (from `col`, `row`, `cols` × `rows` cells) drawn with their two diagonals. */
    palaces: { col: number; row: number; cols: number; rows: number }[];
    /** Points marked with small corner ticks (the starting points of soldiers and cannons). */
    marks: number[];
    /** Line crossings (line across, line down) marked with a dot (the four dots of a Шоги board). */
    stars: [number, number][];
    /** How a drawn piece looks: a disc, or a pentagon pointing at the far side. */
    shape: 'disc' | 'pentagon';
    texts: { river: string[] };
    assets: {
        board: number;
        boardEdge: number;
        line: number;
        riverText: number;
        face: number;
        /** Rim and text colour of side 1 and 2. */
        sides: [number, number];
        /** Text colour of an `accent` piece. */
        accent: number;
        selected: number;
        target: number;
        last: number;
        check: number;
        /** The board without lines (they are drawn); missing → drawn wood. */
        boardImage: string | null;
    };
}

export interface PointBoardCommands {
    /** Every piece; known ids slide to their new points, new ones appear, gone ones fade (captured). */
    setPieces: PointPiece[];
    setSelected: number | null;
    /** Points a chosen piece may go to; [] = none. */
    setTargets: number[];
    /** The last move (both points marked), or none. */
    setLast: { from: number; to: number } | null;
    /** A point in danger (a general in check) – a red glow; null = none. */
    setCheck: number | null;
    setInteractive: boolean;
}

export interface PointBoardOutput {
    /** The nearest point to a tap. */
    tap: number;
}

const DEFAULTS: PointBoardConfig = {
    mode: 'points',
    columns: 9,
    rows: 10,
    cell: 38,
    padding: 26,
    river: null,
    palaces: [],
    marks: [],
    stars: [],
    shape: 'disc',
    texts: { river: [] },
    assets: {
        board: 0xd9b26a,
        boardEdge: 0x7a5228,
        line: 0x3b2a18,
        riverText: 0x6b4a26,
        face: 0xf3e6c4,
        sides: [0xb8262e, 0x1b1b1b],
        accent: 0xc0392b,
        selected: 0x2e8b57,
        target: 0x2e8b57,
        last: 0x1f6fd0,
        check: 0xe0302f,
        boardImage: null,
    },
};

const MOVE_MS = 240;

/**
 * A board of points (Китайски шах): files and ranks of lines, an optional river that breaks the inner files,
 * palaces with diagonals, small marks; round pieces with a written label stand on the points and slide when
 * they move. The chosen piece is ringed, its targets dotted, the last move marked, a general in check glows.
 * Origin = top-left.
 */
export class PointBoard extends Component<PointBoardConfig, PointBoardCommands, PointBoardOutput> {
    private readonly picture = new Sprite();
    private readonly lines = new Graphics();
    private readonly marksLayer = new Graphics();
    private readonly layer = new Container({ label: 'pieces' });
    private readonly over = new Graphics();
    private readonly riverLabels = new Container();
    private views = new Map<string, { view: Container; key: string }>();
    private pieces: PointPiece[] = [];
    private selected: number | null = null;
    private targets: number[] = [];
    private last: { from: number; to: number } | null = null;
    private check: number | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<PointBoardConfig>, context?: ComponentContext) {
        super('PointBoard', DEFAULTS, settings, context);
        this.addChild(this.picture, this.lines, this.riverLabels, this.marksLayer, this.layer, this.over);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setPieces', (pieces) => this.show(pieces, true));
        this.onCommand('setSelected', (s) => {
            this.selected = s;
            this.drawMarks();
        });
        this.onCommand('setTargets', (t) => {
            this.targets = [...t];
            this.drawMarks();
        });
        this.onCommand('setLast', (m) => {
            this.last = m;
            this.drawMarks();
        });
        this.onCommand('setCheck', (c) => {
            this.check = c;
            this.drawMarks();
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    /** Cells between the outer lines, across and down. */
    private get span(): { across: number; down: number } {
        const { mode, columns, rows } = this.config;
        return mode === 'cells' ? { across: columns, down: rows } : { across: columns - 1, down: rows - 1 };
    }

    get layoutWidth(): number {
        return this.span.across * this.config.cell + this.config.padding * 2;
    }

    get layoutHeight(): number {
        return this.span.down * this.config.cell + this.config.padding * 2;
    }

    private spot(index: number): { x: number; y: number } {
        const { mode, columns, cell, padding } = this.config;
        const shift = mode === 'cells' ? cell / 2 : 0;
        return { x: padding + shift + (index % columns) * cell, y: padding + shift + Math.floor(index / columns) * cell };
    }

    protected render(): void {
        const { mode, cell, padding, palaces, marks, stars, texts, assets } = this.config;
        const river = mode === 'points' ? this.config.river : null;
        const lineCols = this.span.across + 1;
        const lineRows = this.span.down + 1;
        const w = this.layoutWidth;
        const h = this.layoutHeight;
        const g = this.lines.clear();
        const picture = this.loadedTexture(assets.boardImage);
        this.picture.visible = Boolean(picture);
        if (picture) {
            this.picture.texture = picture;
            this.picture.setSize(w, h);
        } else g.roundRect(0, 0, w, h, 12).fill(assets.board).stroke({ color: assets.boardEdge, width: 4 });
        const x0 = padding;
        const y0 = padding;
        const x1 = padding + this.span.across * cell;
        const y1 = padding + this.span.down * cell;
        for (let r = 0; r < lineRows; r++) g.moveTo(x0, y0 + r * cell).lineTo(x1, y0 + r * cell);
        for (let c = 0; c < lineCols; c++) {
            const x = x0 + c * cell;
            const edge = c === 0 || c === lineCols - 1;
            if (river === null || edge) g.moveTo(x, y0).lineTo(x, y1);
            else {
                g.moveTo(x, y0).lineTo(x, y0 + river * cell);
                g.moveTo(x, y0 + (river + 1) * cell).lineTo(x, y1);
            }
        }
        for (const p of palaces) {
            const ax = x0 + p.col * cell;
            const ay = y0 + p.row * cell;
            const bx = ax + p.cols * cell;
            const by = ay + p.rows * cell;
            g.moveTo(ax, ay).lineTo(bx, by).moveTo(bx, ay).lineTo(ax, by);
        }
        g.stroke({ color: assets.line, width: 1.4 });
        g.rect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8).stroke({ color: assets.line, width: 2 });
        // the small ticks round the marked points
        const t = cell * 0.12;
        const gap = cell * 0.08;
        for (const m of marks) {
            const { x, y } = this.spot(m);
            for (const sx of [-1, 1]) {
                const cx = x + sx * gap;
                if (cx - x0 < -1 || cx > x1 + 1 || (sx === -1 && x === x0) || (sx === 1 && x === x1)) continue;
                for (const sy of [-1, 1]) g.moveTo(cx + sx * t, y + sy * gap).lineTo(cx, y + sy * gap).lineTo(cx, y + sy * (gap + t));
            }
        }
        g.stroke({ color: assets.line, width: 1.2 });
        for (const [c, r] of stars) g.circle(x0 + c * cell, y0 + r * cell, Math.max(2, cell * 0.06)).fill(assets.line);
        for (const child of this.riverLabels.removeChildren()) child.destroy();
        if (river !== null) {
            const y = y0 + (river + 0.5) * cell;
            texts.river.forEach((text, i) => {
                const label = this.make(Label, { texts: { text }, size: cell * 0.5, weight: '700', font: 'serif', color: assets.riverText, anchorX: 0.5, anchorY: 0.5, align: 'center' });
                label.position.set(x0 + ((i + 0.5) / Math.max(1, texts.river.length)) * (x1 - x0), y);
                this.riverLabels.addChild(label);
            });
        }
        this.hitArea = new Rectangle(0, 0, w, h);
        for (const { view } of this.views.values()) view.destroy({ children: true });
        this.views.clear();
        const pieces = this.pieces;
        this.pieces = [];
        this.show(pieces, false);
        this.drawMarks();
    }

    /**
     * A drawn piece: an ivory disc with a coloured rim, or a wooden pentagon pointing at the far side, with its
     * label; or its picture. A flipped piece is turned round.
     */
    private drawPiece(view: Container, piece: PointPiece): void {
        const { cell, assets, shape } = this.config;
        const r = cell * 0.45;
        for (const child of view.removeChildren()) child.destroy();
        view.rotation = piece.flip ? Math.PI : 0;
        const shadow = piece.flip ? -1 : 1;
        const picture = this.loadedTexture(piece.image ?? null);
        const color = piece.accent ? assets.accent : assets.sides[piece.side - 1];
        if (shape === 'pentagon') {
            const w = cell * 0.4;
            const h = cell * 0.46;
            const pts = [0, -h, w * 0.78, -h * 0.55, w, h, -w, h, -w * 0.78, -h * 0.55];
            view.addChild(new Graphics().poly(pts.map((v, i) => v + (i % 2 ? 2.5 : 1) * shadow)).fill({ color: 0x000000, alpha: 0.3 }));
            if (picture) {
                view.addChild(pieceSprite(picture, w * 2, h * 2));
                return;
            }
            view.addChild(new Graphics().poly(pts).fill(assets.face).stroke({ color: 0x8a6a3a, width: 1.2, join: 'round' }));
            const label = this.make(Label, { texts: { text: piece.label }, size: cell * 0.46, weight: '800', font: 'serif', color, anchorX: 0.5, anchorY: 0.5, align: 'center' });
            label.position.set(0, h * 0.12);
            view.addChild(label);
            return;
        }
        view.addChild(new Graphics().circle(shadow, 2.5 * shadow, r).fill({ color: 0x000000, alpha: 0.35 }));
        if (picture) {
            view.addChild(pieceSprite(picture, r * 2));
            return;
        }
        view.addChild(new Graphics().circle(0, 0, r).fill(assets.face).stroke({ color: 0x8a7350, width: 1 }).circle(0, 0, r * 0.82).stroke({ color, width: 1.6 }));
        view.addChild(this.make(Label, { texts: { text: piece.label }, size: r * 1.05, weight: '800', font: 'serif', color, anchorX: 0.5, anchorY: 0.5, align: 'center' }));
    }

    private show(pieces: PointPiece[], animate: boolean): void {
        this.pieces = pieces.map((p) => ({ ...p }));
        const keep = new Set(this.pieces.map((p) => p.id));
        for (const [id, { view }] of this.views) {
            if (keep.has(id)) continue;
            this.views.delete(id);
            if (animate) void tween(view, { alpha: 0 }, 200).done.then(() => view.destroy({ children: true }));
            else view.destroy({ children: true });
        }
        for (const piece of this.pieces) {
            const { x, y } = this.spot(piece.at);
            const key = `${piece.side}${piece.label}${piece.image ?? ''}${piece.flip ? 1 : 0}${piece.accent ? 1 : 0}`;
            const known = this.views.get(piece.id);
            if (!known) {
                const view = new Container();
                this.drawPiece(view, piece);
                view.position.set(x, y);
                this.layer.addChild(view);
                this.views.set(piece.id, { view, key });
                continue;
            }
            if (known.key !== key) {
                this.drawPiece(known.view, piece);
                known.key = key;
            }
            if (known.view.x === x && known.view.y === y) continue;
            // the moving piece goes over the others
            this.layer.addChild(known.view);
            if (animate) void tween(known.view, { x, y }, MOVE_MS, ease.inOutQuad).done;
            else known.view.position.set(x, y);
        }
    }

    private drawMarks(): void {
        const { cell, assets } = this.config;
        const m = this.marksLayer.clear();
        const o = this.over.clear();
        const r = cell * 0.45;
        if (this.last) {
            for (const p of [this.last.from, this.last.to]) {
                const { x, y } = this.spot(p);
                const s = r + 3;
                for (const [sx, sy] of [
                    [-1, -1],
                    [1, -1],
                    [-1, 1],
                    [1, 1],
                ])
                    m.moveTo(x + sx * s, y + sy * (s - 6)).lineTo(x + sx * s, y + sy * s).lineTo(x + sx * (s - 6), y + sy * s);
            }
            m.stroke({ color: assets.last, width: 2 });
        }
        if (this.check !== null) {
            const { x, y } = this.spot(this.check);
            m.circle(x, y, r + 6).fill({ color: assets.check, alpha: 0.45 });
        }
        if (this.selected !== null) {
            const { x, y } = this.spot(this.selected);
            o.circle(x, y, r + 2).stroke({ color: assets.selected, width: 3 });
        }
        for (const t of this.targets) {
            const { x, y } = this.spot(t);
            const occupied = this.pieces.some((p) => p.at === t);
            if (occupied) o.circle(x, y, r + 1).stroke({ color: assets.target, width: 3, alpha: 0.9 });
            else o.circle(x, y, cell * 0.14).fill({ color: assets.target, alpha: 0.85 });
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const { mode, columns, rows, cell, padding } = this.config;
        const p = this.toLocal(e.global);
        const near = mode === 'cells' ? Math.floor : Math.round;
        const c = near((p.x - padding) / cell);
        const r = near((p.y - padding) / cell);
        if (c < 0 || c >= columns || r < 0 || r >= rows) return;
        this.notify('tap', r * columns + c);
    }
}
