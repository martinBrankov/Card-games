import { Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent, type Texture } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface JigsawTableConfig {
    /** The table's width, px (the frame is centred in it, the tray below spans it). */
    width: number;
    /** The square frame's side, px. */
    boardSize: number;
    trayHeight: number;
    gap: number;
    /** A piece snaps to a slot whose corner is this close (a share of the piece's side). */
    snap: number;
    /** Loose pieces lying in the tray are at most this big (smaller when many must fit). */
    looseScale: number;
    assets: {
        frame: number;
        frameEdge: number;
        grid: number;
        tray: number;
        trayEdge: number;
        outline: number;
        /** Colours of the pieces when there is no picture. */
        fallback: number[];
    };
}

export interface JigsawTableCommands {
    /** A new puzzle: the picture (asset alias; null = coloured pieces), the cut, each piece's edges, where the loose pieces lie. */
    setPuzzle: { picture: string | null; cols: number; rows: number; edges: number[][]; seed: number };
    /** Which pieces are in place (newly placed ones glide to their slot). */
    setPlaced: boolean[];
    /** Lays the loose pieces out again (a new seed). */
    scatter: number;
    /** The faint picture in the frame. */
    setGhost: boolean;
    setInteractive: boolean;
}

export interface JigsawTableOutput {
    /** A piece was let go near `slot` (−1 = near none). */
    drop: { piece: number; slot: number };
}

const DEFAULTS: JigsawTableConfig = {
    width: 376,
    boardSize: 300,
    trayHeight: 200,
    gap: 12,
    snap: 0.3,
    looseScale: 0.85,
    assets: {
        frame: 0x0f1a14,
        frameEdge: 0xc9a24b,
        grid: 0x3b4a40,
        tray: 0x1a120c,
        trayEdge: 0x8a6a3a,
        outline: 0x000000,
        fallback: [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xf06292],
    },
};

/** Room left round the frame for the tabs of its border pieces, px. */
const MARGIN = 8;
/** How far a tab sticks out, as a share of the side. */
const TAB = 0.26;

interface PieceView {
    root: Container;
    shadow: Graphics;
    outline: Graphics;
}

/**
 * A jigsaw table (Пъзел с парчета): the square frame with its slots and a tray below where the loose pieces lie,
 * slightly smaller. Pieces are cut from the picture with tabs and blanks; a dragged piece grows to full size, and
 * when it is let go the table reports the slot it lies near – the game decides; placed pieces glide into their
 * slot. Origin = top-left.
 */
export class JigsawTable extends Component<JigsawTableConfig, JigsawTableCommands, JigsawTableOutput> {
    private readonly back = new Graphics();
    private readonly ghost = new Container({ label: 'ghost' });
    private readonly placedLayer = new Container({ label: 'placed' });
    private readonly looseLayer = new Container({ label: 'loose' });
    private pieces: PieceView[] = [];
    private puzzle: JigsawTableCommands['setPuzzle'] = { picture: null, cols: 3, rows: 3, edges: [], seed: 1 };
    private placed: boolean[] = [];
    private dragging: { piece: number; dx: number; dy: number } | null = null;
    /** The size of the pieces lying in the tray (as many as fit, up to `looseScale`). */
    private restScale = 0.8;
    private tapsOn = true;

    constructor(settings?: Settings<JigsawTableConfig>, context?: ComponentContext) {
        super('JigsawTable', DEFAULTS, settings, context);
        this.addChild(this.back, this.ghost, this.placedLayer, this.looseLayer);
        this.ghost.visible = false;
        this.eventMode = 'static';
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.onMove(e));
        this.on('pointerup', () => this.onUp());
        this.on('pointerupoutside', () => this.onUp());
        this.onCommand('setPuzzle', (puzzle) => {
            this.puzzle = { ...puzzle, edges: puzzle.edges.map((e) => [...e]) };
            this.placed = puzzle.edges.map(() => false);
            this.render();
        });
        this.onCommand('setPlaced', (placed) => this.showPlaced(placed));
        this.onCommand('scatter', (seed) => {
            this.puzzle.seed = seed;
            this.layLoose(true);
        });
        this.onCommand('setGhost', (on) => (this.ghost.visible = on));
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.dragging = null;
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.trayTop + this.config.trayHeight;
    }

    private get side(): number {
        return this.config.boardSize / this.puzzle.cols;
    }

    /** The frame's top-left. */
    private get board(): { x: number; y: number } {
        return { x: (this.config.width - this.config.boardSize) / 2, y: MARGIN };
    }

    private get trayTop(): number {
        return MARGIN + this.config.boardSize + MARGIN + this.config.gap;
    }

    /** Where piece i lies when placed (its cell's top-left). */
    private slotCorner(i: number): { x: number; y: number } {
        const b = this.board;
        return { x: b.x + (i % this.puzzle.cols) * this.side, y: b.y + Math.floor(i / this.puzzle.cols) * this.side };
    }

    protected render(): void {
        const { width, boardSize, trayHeight, assets } = this.config;
        const b = this.board;
        const s = this.side;
        const g = this.back.clear();
        g.roundRect(b.x - 4, b.y - 4, boardSize + 8, boardSize + 8, 6).fill(assets.frame).stroke({ color: assets.frameEdge, width: 2 });
        for (let k = 1; k < this.puzzle.cols; k++) g.moveTo(b.x + k * s, b.y).lineTo(b.x + k * s, b.y + boardSize);
        for (let k = 1; k < this.puzzle.rows; k++) g.moveTo(b.x, b.y + k * s).lineTo(b.x + boardSize, b.y + k * s);
        g.stroke({ color: assets.grid, width: 1, alpha: 0.7 });
        g.roundRect(2, this.trayTop, width - 4, trayHeight, 12).fill({ color: assets.tray, alpha: 0.75 }).stroke({ color: assets.trayEdge, width: 1.5, alpha: 0.8 });
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        this.drawGhost();
        for (const child of [...this.placedLayer.removeChildren(), ...this.looseLayer.removeChildren()]) child.destroy({ children: true });
        this.pieces = this.puzzle.edges.map((_, i) => this.makePiece(i));
        this.pieces.forEach((view, i) => (this.placed[i] ? this.placedLayer : this.looseLayer).addChild(view.root));
        this.pieces.forEach((_, i) => this.placed[i] && this.toSlot(i, false));
        this.layLoose(false);
    }

    private picture(): Texture | null {
        return this.loadedTexture(this.puzzle.picture);
    }

    /** The picture scaled to cover the frame, placed so that the frame's corner is at (x, y). */
    private pictureSprite(texture: Texture, x: number, y: number): Sprite {
        const size = this.config.boardSize;
        const k = Math.max(size / texture.width, size / texture.height);
        const sprite = new Sprite(texture);
        sprite.scale.set(k);
        sprite.position.set(x + (size - texture.width * k) / 2, y + (size - texture.height * k) / 2);
        return sprite;
    }

    private drawGhost(): void {
        for (const child of this.ghost.removeChildren()) child.destroy();
        const texture = this.picture();
        if (!texture) return;
        const b = this.board;
        const sprite = this.pictureSprite(texture, b.x, b.y);
        sprite.alpha = 0.28;
        const mask = new Graphics().rect(b.x, b.y, this.config.boardSize, this.config.boardSize).fill(0xffffff);
        sprite.mask = mask;
        this.ghost.addChild(sprite, mask);
    }

    /** The piece's outline in its own frame (cell 0…side), tabs and blanks included. */
    private shape(g: Graphics, edges: number[]): Graphics {
        const s = this.side;
        const corners = [
            { x: 0, y: 0 },
            { x: s, y: 0 },
            { x: s, y: s },
            { x: 0, y: s },
        ];
        const normals = [
            { x: 0, y: -1 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: -1, y: 0 },
        ];
        g.moveTo(0, 0);
        for (let k = 0; k < 4; k++) {
            const a = corners[k];
            const b = corners[(k + 1) % 4];
            const n = normals[k];
            const bump = edges[k] ?? 0;
            const at = (u: number, v: number) => ({ x: a.x + (b.x - a.x) * u + n.x * v * s * bump, y: a.y + (b.y - a.y) * u + n.y * v * s * bump });
            if (!bump) {
                g.lineTo(b.x, b.y);
                continue;
            }
            const curve = (c1: [number, number], c2: [number, number], to: [number, number]) => {
                const p1 = at(...c1);
                const p2 = at(...c2);
                const p = at(...to);
                g.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p.x, p.y);
            };
            const start = at(0.36, 0);
            g.lineTo(start.x, start.y);
            curve([0.42, 0], [0.45, 0.04], [0.41, 0.1]);
            curve([0.36, 0.2], [0.43, TAB], [0.5, TAB]);
            curve([0.57, TAB], [0.64, 0.2], [0.59, 0.1]);
            curve([0.55, 0.04], [0.58, 0], [0.64, 0]);
            g.lineTo(b.x, b.y);
        }
        return g.closePath();
    }

    private makePiece(i: number): PieceView {
        const { assets } = this.config;
        const edges = this.puzzle.edges[i] ?? [0, 0, 0, 0];
        const s = this.side;
        const root = new Container({ label: `piece ${i}` });
        const shadow = this.shape(new Graphics(), edges).fill({ color: 0x000000, alpha: 0.4 });
        shadow.position.set(2, 3);
        const mask = this.shape(new Graphics(), edges).fill(0xffffff);
        const texture = this.picture();
        const c = i % this.puzzle.cols;
        const r = Math.floor(i / this.puzzle.cols);
        let face: Container;
        if (texture) face = this.pictureSprite(texture, -c * s, -r * s);
        else {
            const colour = assets.fallback[i % assets.fallback.length] ?? 0x888888;
            face = new Container();
            face.addChild(new Graphics().rect(-s * TAB, -s * TAB, s * (1 + 2 * TAB), s * (1 + 2 * TAB)).fill(colour));
            const number = new Text({ text: String(i + 1), style: { fontFamily: 'Georgia, serif', fontSize: s * 0.38, fontWeight: 'bold', fill: 0xffffff } });
            number.anchor.set(0.5);
            number.position.set(s / 2, s / 2);
            face.addChild(number);
        }
        face.mask = mask;
        const outline = this.shape(new Graphics(), edges).stroke({ color: assets.outline, width: 1.2, alpha: 0.55 });
        root.addChild(shadow, face, mask, outline);
        root.eventMode = 'static';
        root.cursor = 'grab';
        root.hitArea = new Rectangle(-s * 0.1, -s * 0.1, s * 1.2, s * 1.2);
        root.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(i, e));
        return { root, shadow, outline };
    }

    /**
     * Lays the loose pieces out in the tray: a grid (the one that lets them be biggest, up to `looseScale`), the
     * pieces in a shuffled order (from the seed) and slightly off their cells.
     */
    private layLoose(animate: boolean): void {
        const { width, trayHeight, looseScale } = this.config;
        let s = this.puzzle.seed || 1;
        const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const loose = this.pieces.map((_, i) => i).filter((i) => !this.placed[i]);
        for (let i = loose.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [loose[i], loose[j]] = [loose[j], loose[i]];
        }
        const w = width - 12;
        const h = trayHeight - 8;
        let best = { cols: 1, rows: 1, scale: 0 };
        for (let cols = 1; cols <= Math.max(1, loose.length); cols++) {
            const rows = Math.ceil(loose.length / cols);
            const scale = Math.min(looseScale, w / cols / (this.side * 1.22), h / rows / (this.side * 1.22));
            if (scale > best.scale) best = { cols, rows, scale };
        }
        this.restScale = best.scale || looseScale;
        const cellW = w / best.cols;
        const cellH = h / best.rows;
        const size = this.side * this.restScale;
        loose.forEach((piece, k) => {
            const col = k % best.cols;
            const row = Math.floor(k / best.cols);
            const x = 6 + col * cellW + (cellW - size) / 2 + (random() - 0.5) * cellW * 0.16;
            const y = this.trayTop + 4 + row * cellH + (cellH - size) / 2 + (random() - 0.5) * cellH * 0.16;
            const root = this.pieces[piece].root;
            if (animate) {
                void tween(root, { x, y }, 260, ease.outQuad);
                void tween(root.scale, { x: this.restScale, y: this.restScale }, 260, ease.outQuad);
            } else {
                root.position.set(x, y);
                root.scale.set(this.restScale);
            }
        });
    }

    private showPlaced(placed: boolean[]): void {
        const fresh = placed.flatMap((p, i) => (p && !this.placed[i] ? [i] : []));
        this.placed = [...placed];
        for (const i of fresh) this.toSlot(i, true);
        const done = placed.length > 0 && placed.every(Boolean);
        for (const view of this.pieces) view.outline.alpha = done ? 0 : 1;
    }

    /** Moves a piece into its slot for good (gliding there when `animate`). */
    private toSlot(i: number, animate: boolean): void {
        const view = this.pieces[i];
        if (!view) return;
        if (this.dragging?.piece === i) this.dragging = null;
        view.root.eventMode = 'none';
        view.shadow.visible = false;
        this.placedLayer.addChild(view.root);
        const { x, y } = this.slotCorner(i);
        if (!animate) {
            view.root.position.set(x, y);
            view.root.scale.set(1);
            return;
        }
        void tween(view.root, { x, y }, 160, ease.outQuad);
        void tween(view.root.scale, { x: 1, y: 1 }, 160, ease.outQuad);
    }

    private onDown(i: number, e: FederatedPointerEvent): void {
        if (!this.tapsOn || this.placed[i]) return;
        const root = this.pieces[i].root;
        const p = this.toLocal(e.global);
        // grow to full size around the finger
        const lx = (p.x - root.x) / root.scale.x;
        const ly = (p.y - root.y) / root.scale.y;
        root.scale.set(1);
        root.position.set(p.x - lx, p.y - ly);
        root.cursor = 'grabbing';
        this.looseLayer.addChild(root);
        this.dragging = { piece: i, dx: lx, dy: ly };
    }

    private onMove(e: FederatedPointerEvent): void {
        if (!this.dragging) return;
        const p = this.toLocal(e.global);
        const root = this.pieces[this.dragging.piece].root;
        root.position.set(p.x - this.dragging.dx, p.y - this.dragging.dy);
    }

    private onUp(): void {
        const drag = this.dragging;
        if (!drag) return;
        this.dragging = null;
        const root = this.pieces[drag.piece].root;
        root.cursor = 'grab';
        const s = this.side;
        const b = this.board;
        const col = Math.round((root.x - b.x) / s);
        const row = Math.round((root.y - b.y) / s);
        const inside = col >= 0 && row >= 0 && col < this.puzzle.cols && row < this.puzzle.rows;
        const corner = inside ? this.slotCorner(row * this.puzzle.cols + col) : null;
        const near = corner && Math.hypot(root.x - corner.x, root.y - corner.y) <= this.config.snap * s;
        this.settle(root);
        this.notify('drop', { piece: drag.piece, slot: near ? row * this.puzzle.cols + col : -1 });
    }

    /** A loose piece let go: kept on the table; in the tray it shrinks back. */
    private settle(root: Container): void {
        const { width } = this.config;
        const s = this.side;
        const inTray = root.y + s / 2 > this.trayTop;
        const scale = inTray ? this.restScale : 1;
        const x = Math.min(width - s * scale, Math.max(0, root.x));
        const y = Math.min(this.layoutHeight - s * scale, Math.max(0, root.y));
        if (scale !== 1) void tween(root.scale, { x: scale, y: scale }, 120, ease.outQuad);
        if (x !== root.x || y !== root.y) void tween(root, { x, y }, 120, ease.outQuad);
    }
}
