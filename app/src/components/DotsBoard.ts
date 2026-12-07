import { Container, Graphics, NineSliceSprite, Rectangle, Sprite, type FederatedPointerEvent, type Texture } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { NO_INSET, aroundPlayArea, pieceSprite, type PictureInset } from './base/boardPicture';

export interface DotsBoardConfig {
    /** Boxes across and down. */
    cols: number;
    rows: number;
    /** Distance between dots, px. */
    cell: number;
    padding: number;
    /** Where the dots lie in `assets.boardImage` (it replaces `padding`). */
    inset: PictureInset;
    /** What a box of each player shows (1 = the player, 2 = the bot). */
    texts: { owners: [string, string] };
    assets: {
        board: number;
        boardEdge: number;
        dot: number;
        ghost: number;
        /** Colours of player 1 and 2. */
        players: [number, number];
        last: number;
        /** Colour of the owner's letter on a box picture. */
        boxText: number;
        /**
         * Pictures (asset aliases; missing ones are drawn): the board, a dot, each player's line (a bar
         * across, stretched with round ends) and box.
         */
        boardImage: string | null;
        dotImage: string | null;
        lineImages: [string | null, string | null];
        boxImages: [string | null, string | null];
    };
}

export interface DotsState {
    /** Owner of every line (0 = not drawn): first the across lines row by row ((rows + 1) × cols), then the down lines (rows × (cols + 1)). */
    lines: number[];
    /** Owner of every box (0 = open), reading order. */
    boxes: number[];
}

export interface DotsBoardCommands {
    setState: DotsState;
    /** The last line drawn (it pulses), or none. */
    setLast: number | null;
    setInteractive: boolean;
}

export interface DotsBoardOutput {
    /** A line between two neighbouring dots was tapped (its number, see `DotsState.lines`). */
    tap: number;
}

const DEFAULTS: DotsBoardConfig = {
    cols: 5,
    rows: 5,
    cell: 64,
    padding: 22,
    inset: NO_INSET,
    texts: { owners: ['Т', 'Г'] },
    assets: {
        board: 0x10241a,
        boardEdge: 0xc9a24b,
        dot: 0xf0c96e,
        ghost: 0x3f5a48,
        players: [0xd9534f, 0x4a90d9],
        last: 0xffffff,
        boxText: 0xf3e6c4,
        boardImage: null,
        dotImage: null,
        lineImages: [null, null],
        boxImages: [null, null],
    },
};

/** Thickness of a drawn line, px. */
const LINE_WIDTH = 6;
/** A line picture is this much thicker than a drawn line. */
const LINE_PICTURE_SCALE = 1.35;
/** Size of a dot picture, px. */
const DOT_SIZE = 13;

/**
 * The board of „Точки и квадратчета“: a grid of golden dots; lines between neighbours are drawn in the
 * colour of who drew them, and a closed box is filled with its owner's colour and letter. The game
 * gives the lines and boxes; a tap near the middle of a free line comes out as its number. With
 * pictures the board, the dots, the lines and the boxes are pictures (lines not drawn yet stay faint
 * drawn lines). Origin = top-left.
 */
export class DotsBoard extends Component<DotsBoardConfig, DotsBoardCommands, DotsBoardOutput> {
    private readonly back = new Graphics();
    private readonly boardPicture = new Sprite();
    private readonly fills = new Graphics();
    private readonly boxLayer = new Container({ label: 'boxes' });
    private readonly linesG = new Graphics();
    private readonly lineLayer = new Container({ label: 'lines' });
    private readonly lastG = new Graphics();
    private readonly dots = new Graphics();
    private readonly dotLayer = new Container({ label: 'dots' });
    private readonly letters = new Container({ label: 'letters' });
    private state: DotsState = { lines: [], boxes: [] };
    private last: number | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<DotsBoardConfig>, context?: ComponentContext) {
        super('DotsBoard', DEFAULTS, settings, context);
        this.addChild(this.back, this.boardPicture, this.fills, this.boxLayer, this.letters, this.linesG, this.lineLayer, this.lastG, this.dots, this.dotLayer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setState', (state) => {
            const before = this.state.boxes;
            this.state = { lines: [...state.lines], boxes: [...state.boxes] };
            this.draw(before);
        });
        this.onCommand('setLast', (last) => {
            this.last = last;
            this.draw(this.state.boxes);
        });
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.box.width;
    }

    get layoutHeight(): number {
        return this.box.height;
    }

    /** The board's size and where the first dot is: inside the picture's frame, or after `padding`. */
    private get box(): { width: number; height: number; x: number; y: number } {
        const { cols, rows, cell, padding, inset, assets } = this.config;
        if (this.loadedTexture(assets.boardImage)) return aroundPlayArea(cols * cell, rows * cell, inset);
        return { width: cols * cell + padding * 2, height: rows * cell + padding * 2, x: padding, y: padding };
    }

    private get across(): number {
        return (this.config.rows + 1) * this.config.cols;
    }

    private dot(r: number, c: number): { x: number; y: number } {
        const { x, y } = this.box;
        return { x: x + c * this.config.cell, y: y + r * this.config.cell };
    }

    /** The two ends of a line. */
    private ends(line: number): [{ x: number; y: number }, { x: number; y: number }] {
        const { cols } = this.config;
        if (line < this.across) {
            const r = Math.floor(line / cols);
            const c = line % cols;
            return [this.dot(r, c), this.dot(r, c + 1)];
        }
        const k = line - this.across;
        const r = Math.floor(k / (cols + 1));
        const c = k % (cols + 1);
        return [this.dot(r, c), this.dot(r + 1, c)];
    }

    protected render(): void {
        const { rows, cols, assets } = this.config;
        const { width: W, height: H } = this.box;
        const picture = this.loadedTexture(assets.boardImage);
        this.boardPicture.visible = Boolean(picture);
        this.back.clear().roundRect(picture ? 2 : 0, picture ? 6 : 4, picture ? W - 4 : W, picture ? H - 4 : H, 14).fill({ color: 0x000000, alpha: 0.35 });
        if (picture) {
            this.boardPicture.texture = picture;
            this.boardPicture.setSize(W, H);
        } else this.back.roundRect(0, 0, W, H, 14).fill(assets.board).stroke({ color: assets.boardEdge, width: 2 });
        const d = this.dots.clear();
        for (const child of this.dotLayer.removeChildren()) child.destroy();
        const dotPicture = this.loadedTexture(assets.dotImage);
        for (let r = 0; r <= rows; r++)
            for (let c = 0; c <= cols; c++) {
                const { x, y } = this.dot(r, c);
                if (!dotPicture) {
                    d.circle(x, y, 5).fill(assets.dot);
                    continue;
                }
                const sprite = pieceSprite(dotPicture, DOT_SIZE);
                sprite.position.set(x, y);
                this.dotLayer.addChild(sprite);
            }
        this.hitArea = new Rectangle(0, 0, W, H);
        this.draw(this.state.boxes);
    }

    private draw(before: number[]): void {
        const { cols, cell, assets, texts } = this.config;
        const total = this.across + this.config.rows * (cols + 1);
        const g = this.linesG.clear();
        const last = this.lastG.clear();
        for (const child of this.lineLayer.removeChildren()) child.destroy();
        const lines = assets.lineImages.map((alias) => this.loadedTexture(alias));
        for (let line = 0; line < total; line++) {
            const owner = this.state.lines[line] ?? 0;
            const [a, b] = this.ends(line);
            if (!owner) {
                g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: assets.ghost, width: 2, alpha: 0.6 });
                continue;
            }
            const picture = lines[owner - 1];
            if (picture) this.lineLayer.addChild(this.linePicture(picture, a, b));
            else g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: assets.players[owner - 1], width: LINE_WIDTH, cap: 'round' });
            if (line === this.last) last.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: assets.last, width: 2, cap: 'round', alpha: 0.8 });
        }
        const f = this.fills.clear();
        for (const child of this.boxLayer.removeChildren()) child.destroy();
        for (const child of this.letters.removeChildren()) child.destroy();
        const boxes = assets.boxImages.map((alias) => this.loadedTexture(alias));
        this.state.boxes.forEach((owner, i) => {
            if (!owner) return;
            const { x, y } = this.dot(Math.floor(i / cols), i % cols);
            const picture = boxes[owner - 1];
            if (picture) {
                const tile = new Sprite(picture);
                tile.position.set(x + 4, y + 4);
                tile.setSize(cell - 8, cell - 8);
                this.boxLayer.addChild(tile);
            } else f.roundRect(x + 4, y + 4, cell - 8, cell - 8, 6).fill({ color: assets.players[owner - 1], alpha: 0.35 });
            const color = picture ? assets.boxText : assets.players[owner - 1];
            const label = this.make(Label, { texts: { text: texts.owners[owner - 1] }, size: Math.round(cell * 0.42), weight: '700', color, font: 'serif', anchorX: 0.5, anchorY: 0.5 });
            label.position.set(x + cell / 2, y + cell / 2);
            this.letters.addChild(label);
            if (!before[i]) {
                label.scale.set(0.2);
                void tween(label.scale, { x: 1, y: 1 }, 260, ease.outBack).done;
            }
        });
    }

    /**
     * A line picture from `a` to `b`: the bar stretched as a nine-slice (its round ends keep their
     * shape), as thick as the picture is tall at `thickness`, reaching a little past both dots.
     */
    private linePicture(picture: Texture, a: { x: number; y: number }, b: { x: number; y: number }): NineSliceSprite {
        const thickness = LINE_WIDTH * LINE_PICTURE_SCALE;
        const cap = picture.height / 2;
        const scale = thickness / picture.height;
        const length = Math.hypot(b.x - a.x, b.y - a.y) + thickness;
        const bar = new NineSliceSprite({ texture: picture, leftWidth: cap, rightWidth: cap, topHeight: 0, bottomHeight: 0 });
        bar.width = length / scale;
        bar.height = picture.height;
        bar.scale.set(scale);
        bar.pivot.set(length / scale / 2, picture.height / 2);
        bar.position.set((a.x + b.x) / 2, (a.y + b.y) / 2);
        bar.rotation = Math.atan2(b.y - a.y, b.x - a.x);
        return bar;
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        const total = this.across + this.config.rows * (this.config.cols + 1);
        let best = -1;
        let bestDistance = this.config.cell * 0.42;
        for (let line = 0; line < total; line++) {
            if (this.state.lines[line]) continue;
            const [a, b] = this.ends(line);
            const d = Math.hypot(p.x - (a.x + b.x) / 2, p.y - (a.y + b.y) / 2);
            if (d < bestDistance) {
                best = line;
                bestDistance = d;
            }
        }
        if (best >= 0) this.notify('tap', best);
    }
}
