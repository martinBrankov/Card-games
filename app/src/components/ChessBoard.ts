import { Container, DOMAdapter, Graphics, Rectangle, Sprite, type FederatedPointerEvent, type Texture } from 'pixi.js';
import { ease, pictureReady, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** What stands on each of the 64 squares (a1 = 0 … h8 = 63): a piece code like „wK“ (or „wM“ for a draughts man), or null. */
export type BoardPieces = readonly (string | null)[];

/**
 * A move to show: the piece slides (through `via` first, for a chain of jumps in draughts);
 * a castling rook or an en-passant pawn moves / goes too; `captured` pieces go after the slide.
 */
export interface BoardMove {
    from: number;
    to: number;
    /** Piece code standing on `to` afterwards (a promoted pawn becomes the queen here). */
    piece: string;
    /** The rook's move when castling. */
    rook?: { from: number; to: number };
    /** A pawn taken en passant stands here. */
    removed?: number;
    /** Squares the piece lands on before `to` (draughts: every jump of a capture). */
    via?: number[];
    /** Pieces taken on these squares disappear after the slide (draughts). */
    captured?: number[];
}

export interface ChessBoardConfig {
    /** Size of the whole picture (frame included), px. */
    size: number;
    /** The 8 × 8 squares inside the picture: left / top and size as a part of `size` (0 … 1). */
    inner: { x: number; y: number; size: number };
    /** Where a painted board's squares are not even: its nine vertical and nine horizontal lines, as parts of `size`. */
    lines: { x: number[]; y: number[] } | null;
    /** White at the bottom (false: black at the bottom). */
    whiteBottom: boolean;
    /** A piece's picture as a part of a square. */
    pieceScale: number;
    assets: {
        /** The board picture (asset alias); null = drawn squares. */
        board: string | null;
        /** Piece code („wK“) → picture alias. A piece without a picture is not shown. */
        pieces: Record<string, string>;
        light: number;
        dark: number;
        /** Frame around the selected piece, dots / rings for its moves. */
        selection: number;
        target: number;
        /** The squares of the last move, the king in check. */
        lastMove: number;
        check: number;
    };
}

export interface ChessBoardCommands {
    /** Put the pieces (no animation). */
    setPosition: BoardPieces;
    /** Lift a piece, carry it and put it down (a castling rook too); what was on `to` disappears. */
    move: BoardMove;
    /** Frame around one square, or none. */
    setSelected: number | null;
    /** Where the selected piece may go: a dot (empty square) or a ring (capture). */
    setTargets: number[];
    setLastMove: { from: number; to: number } | null;
    /** Red glow under the king in check. */
    setCheck: number | null;
}

export interface ChessBoardOutput {
    /** A square was tapped. */
    tap: number;
}

const MOVE_MS = 220;
/** A piece is lifted, carried and put down: longer for a longer way. */
const CARRY_MS = 300;
const CARRY_MS_PER_SQUARE = 35;
const TAKEN_MS = 180;
/** How high it is lifted (squares) and how much larger it looks up there. */
const LIFT = 0.28;
const LIFT_SCALE = 0.16;
/** The shadow under a lifted piece: hardly seen, with no edge. */
const SHADOW_ALPHA = 0.22;
const SHADOW_LAYERS = 12;

const DEFAULTS: ChessBoardConfig = {
    size: 360,
    inner: { x: 0, y: 0, size: 1 },
    lines: null,
    whiteBottom: true,
    pieceScale: 0.92,
    assets: { board: null, pieces: {}, light: 0xeed8b4, dark: 0x8a4b22, selection: 0xf2c14e, target: 0x5aa05a, lastMove: 0xf2c14e, check: 0xd03a2f },
};

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];

/** Side of the small copy a figure is measured on, px. */
const MEASURE = 48;
const WHOLE = new Rectangle(0, 0, 1, 1);
const figures = new WeakMap<object, Rectangle>();

/** The part of a piece's picture its figure covers (0 … 1); the whole picture where its pixels cannot be read. */
function figureBox(texture: Texture): Rectangle {
    const image = texture.source?.resource as CanvasImageSource | undefined;
    if (!image) return WHOLE;
    const known = figures.get(texture.source);
    if (known) return known;
    let box = WHOLE;
    try {
        const canvas = DOMAdapter.get().createCanvas(MEASURE, MEASURE);
        const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
        ctx.drawImage(image, 0, 0, MEASURE, MEASURE);
        const { data } = ctx.getImageData(0, 0, MEASURE, MEASURE);
        let [left, top, right, bottom] = [MEASURE, MEASURE, 0, 0];
        for (let i = 0; i < MEASURE * MEASURE; i++) {
            if (data[i * 4 + 3] < 90) continue;
            const x = i % MEASURE;
            const y = Math.floor(i / MEASURE);
            left = Math.min(left, x);
            right = Math.max(right, x + 1);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y + 1);
        }
        if (right > left) box = new Rectangle(left / MEASURE, top / MEASURE, (right - left) / MEASURE, (bottom - top) / MEASURE);
    } catch {
        // no canvas to read: the ring goes round the whole picture
    }
    figures.set(texture.source, box);
    return box;
}

/**
 * A chess board: the board picture, the pieces as pictures, the selected square, the moves of
 * the selected piece, the last move and a king in check. Taps come out as square numbers; the
 * game decides what they mean. Origin = top-left of the picture.
 */
export class ChessBoard extends Component<ChessBoardConfig, ChessBoardCommands, ChessBoardOutput> {
    private readonly boardSprite = new Sprite();
    private readonly squaresG = new Graphics();
    private readonly marksUnder = new Graphics();
    private readonly piecesLayer = new Container({ label: 'pieces' });
    private readonly marksOver = new Graphics();
    private readonly sprites = new Map<number, Sprite>();
    private selected: number | null = null;
    private targets: number[] = [];
    private lastMove: { from: number; to: number } | null = null;
    private check: number | null = null;

    constructor(settings?: Settings<ChessBoardConfig>, context?: ComponentContext) {
        super('ChessBoard', DEFAULTS, settings, context);
        this.addChild(this.squaresG, this.boardSprite, this.marksUnder, this.piecesLayer, this.marksOver);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setPosition', (pieces) => this.setPosition(pieces));
        this.onCommand('move', (move) => void this.slide(move));
        this.onCommand('setSelected', (square) => this.mark(() => (this.selected = square)));
        this.onCommand('setTargets', (squares) => this.mark(() => (this.targets = [...squares])));
        this.onCommand('setLastMove', (move) => this.mark(() => (this.lastMove = move)));
        this.onCommand('setCheck', (square) => this.mark(() => (this.check = square)));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    /** Size of one square (of an uneven board: on average), px. */
    get squareSize(): number {
        return (this.config.size * this.config.inner.size) / 8;
    }

    /** A line of the grid, 0 … 8 from the left / top. */
    private line(axis: 'x' | 'y', index: number): number {
        const { size, inner, lines } = this.config;
        return lines ? size * lines[axis][index] : size * inner[axis] + index * this.squareSize;
    }

    /** A square in the board's coordinates. */
    private squareRect(square: number): Rectangle {
        const { whiteBottom } = this.config;
        const file = square % 8;
        const rank = Math.floor(square / 8);
        const col = whiteBottom ? file : 7 - file;
        const row = whiteBottom ? 7 - rank : rank;
        const x = this.line('x', col);
        const y = this.line('y', row);
        return new Rectangle(x, y, this.line('x', col + 1) - x, this.line('y', row + 1) - y);
    }

    /** Center of a square. */
    squareCenter(square: number): { x: number; y: number } {
        const o = this.squareRect(square);
        return { x: o.x + o.width / 2, y: o.y + o.height / 2 };
    }

    // ---------------------------------------------------------------- pieces

    private setPosition(pieces: BoardPieces): void {
        for (const sprite of this.sprites.values()) sprite.destroy();
        this.sprites.clear();
        pieces.forEach((piece, square) => {
            if (piece) this.sprites.set(square, this.makePiece(piece, square));
        });
    }

    private makePiece(piece: string, square: number): Sprite {
        const alias = this.config.assets.pieces[piece];
        const sprite = new Sprite((alias ? this.context.assets.texture(alias) : null) ?? undefined);
        this.centre(sprite);
        const side = this.squareSize * this.config.pieceScale;
        sprite.setSize(side, side);
        const c = this.squareCenter(square);
        sprite.position.set(c.x, c.y);
        this.piecesLayer.addChild(sprite);
        return sprite;
    }

    /** The drawn figure, not its picture, stands in the middle of the square – and so of the frame and the ring round it. */
    private centre(sprite: Sprite): void {
        const { texture } = sprite;
        const box = figureBox(texture);
        sprite.anchor.set(box.x + box.width / 2, box.y + box.height / 2);
        if (box !== WHOLE) return;
        // the picture may still be on its way
        void pictureReady(texture).then(() => {
            if (!sprite.destroyed && sprite.texture === texture && figureBox(texture) !== WHOLE) this.centre(sprite);
        }, () => {});
    }

    /** A soft shadow: thin ellipses over each other, darkest in the middle. */
    private softShadow(): Graphics {
        const s = this.squareSize;
        const shadow = new Graphics();
        for (let i = 1; i <= SHADOW_LAYERS; i++) {
            const part = i / SHADOW_LAYERS;
            shadow.ellipse(0, 0, s * 0.42 * part, s * 0.2 * part).fill({ color: 0x000000, alpha: SHADOW_ALPHA / SHADOW_LAYERS });
        }
        return shadow;
    }

    /**
     * Lifts a piece off its square, carries it to `square` with its shadow on the board and puts it down.
     * `hop`: a flat draughts man over a taken one, or a knight, goes higher.
     */
    private async carry(sprite: Sprite, square: number, hop = 1): Promise<void> {
        const from = { x: sprite.x, y: sprite.y };
        const to = this.squareCenter(square);
        const s = this.squareSize;
        const scale = (s * this.config.pieceScale) / Math.max(1, sprite.texture.width);
        const squares = Math.hypot(to.x - from.x, to.y - from.y) / s;
        const shadow = this.softShadow();
        this.piecesLayer.addChildAt(shadow, 0);
        this.piecesLayer.addChild(sprite); // over the others while it is in the air
        const way = { t: 0 };
        await tween(way, { t: 1 }, CARRY_MS + CARRY_MS_PER_SQUARE * squares, ease.inOutQuad, () => {
            const { t } = way;
            const height = Math.sin(Math.PI * t) * hop;
            const x = from.x + (to.x - from.x) * t;
            const y = from.y + (to.y - from.y) * t;
            sprite.position.set(x, y - s * LIFT * height);
            sprite.scale.set(scale * (1 + LIFT_SCALE * height));
            shadow.position.set(x + s * 0.12 * height, y + s * 0.3);
            shadow.alpha = Math.min(1, height);
        }).done;
        if (!shadow.destroyed) shadow.destroy();
    }

    /** A taken piece shrinks away under the one that lands on it. */
    private async takeOff(sprite: Sprite, delay: number): Promise<void> {
        const scale = sprite.scale.x;
        const way = { t: 0 };
        await tween({ t: 0 }, { t: 1 }, delay).done;
        if (sprite.destroyed) return;
        await tween(way, { t: 1 }, TAKEN_MS, ease.inQuad, () => {
            sprite.alpha = 1 - way.t;
            sprite.scale.set(scale * (1 - 0.4 * way.t));
        }).done;
        if (!sprite.destroyed) sprite.destroy();
    }

    private async slide(move: BoardMove): Promise<void> {
        const taken = this.sprites.get(move.to);
        const sprite = this.sprites.get(move.from);
        this.sprites.delete(move.from);
        if (move.removed !== undefined) {
            const pawn = this.sprites.get(move.removed);
            if (pawn) void this.takeOff(pawn, CARRY_MS / 2);
            this.sprites.delete(move.removed);
        }
        if (move.rook) {
            const rook = this.sprites.get(move.rook.from);
            this.sprites.delete(move.rook.from);
            if (rook) {
                this.sprites.set(move.rook.to, rook);
                void this.carry(rook, move.rook.to);
            }
        }
        if (!sprite) {
            taken?.destroy();
            this.sprites.set(move.to, this.makePiece(move.piece, move.to));
            return;
        }
        const gone = (move.captured ?? []).map((sq) => {
            const piece = this.sprites.get(sq);
            this.sprites.delete(sq);
            return piece;
        });
        this.sprites.set(move.to, sprite);
        if (taken && taken !== sprite) void this.takeOff(taken, CARRY_MS * 0.6);
        const hop = move.captured?.length || move.piece.endsWith('N') ? 1.7 : 1;
        for (const stop of [...(move.via ?? []), move.to]) {
            await this.carry(sprite, stop, hop);
            if (sprite.destroyed) return;
        }
        for (const piece of gone) {
            if (piece && !piece.destroyed) void tween(piece, { alpha: 0 }, MOVE_MS, ease.inOutQuad).done.then(() => piece.destroy());
        }
        const alias = this.config.assets.pieces[move.piece];
        const texture = alias ? this.context.assets.texture(alias) : null;
        if (texture && !sprite.destroyed) {
            sprite.texture = texture;
            this.centre(sprite);
            const side = this.squareSize * this.config.pieceScale;
            sprite.setSize(side, side);
        }
    }

    // ---------------------------------------------------------------- marks

    private mark(change: () => void): void {
        change();
        this.drawMarks();
    }

    /** Last move and check under the pieces; selection frame and move dots over them. */
    private drawMarks(): void {
        const { assets } = this.config;
        const s = this.squareSize;
        const under = this.marksUnder.clear();
        const over = this.marksOver.clear();
        if (this.lastMove) {
            for (const sq of [this.lastMove.from, this.lastMove.to]) {
                const o = this.squareRect(sq);
                under.rect(o.x, o.y, o.width, o.height).fill({ color: assets.lastMove, alpha: 0.28 });
            }
        }
        if (this.check !== null) {
            const c = this.squareCenter(this.check);
            under.circle(c.x, c.y, s * 0.5).fill({ color: assets.check, alpha: 0.55 });
        }
        if (this.selected !== null) {
            const o = this.squareRect(this.selected);
            over.roundRect(o.x + 2, o.y + 2, o.width - 4, o.height - 4, s * 0.08).stroke({ color: assets.selection, width: Math.max(2, s * 0.07) });
        }
        for (const sq of this.targets) {
            const c = this.squareCenter(sq);
            const piece = this.sprites.get(sq);
            if (piece) {
                over.circle(c.x, c.y, this.ringAround(piece)).stroke({ color: assets.target, width: Math.max(2, s * 0.07), alpha: 0.9 });
            } else over.circle(c.x, c.y, s * 0.13).fill({ color: assets.target, alpha: 0.9 });
        }
    }

    /** Radius of the ring round a piece that can be taken: about the drawn figure, inside the square. */
    private ringAround({ texture }: Sprite): number {
        const box = figureBox(texture);
        const s = this.squareSize;
        return Math.min(0.46 * s, (Math.hypot(box.width, box.height) * s * this.config.pieceScale) / 2 + 0.05 * s);
    }

    // ---------------------------------------------------------------- input

    private onTap(e: FederatedPointerEvent): void {
        const p = this.toLocal(e.global);
        const { whiteBottom } = this.config;
        const cell = (axis: 'x' | 'y') => EIGHT.find((i) => p[axis] >= this.line(axis, i) && p[axis] < this.line(axis, i + 1));
        const col = cell('x');
        const row = cell('y');
        if (col === undefined || row === undefined) return;
        const file = whiteBottom ? col : 7 - col;
        const rank = whiteBottom ? 7 - row : row;
        this.notify('tap', file + 8 * rank);
    }

    protected render(): void {
        const { size, inner, assets } = this.config;
        this.hitArea = new Rectangle(0, 0, size, size);
        const texture = assets.board ? this.context.assets.texture(assets.board) : null;
        this.boardSprite.visible = Boolean(texture);
        if (texture) {
            this.boardSprite.texture = texture;
            this.boardSprite.setSize(size, size);
        }
        const g = this.squaresG.clear();
        if (!texture) {
            const s = this.squareSize;
            for (let sq = 0; sq < 64; sq++) {
                const o = this.squareRect(sq);
                g.rect(o.x, o.y, o.width, o.height).fill((sq % 8) + Math.floor(sq / 8) & 1 ? assets.light : assets.dark);
            }
            g.rect(size * inner.x, size * inner.y, s * 8, s * 8).stroke({ color: 0x3b2412, width: 3 });
        }
        for (const [square, sprite] of this.sprites) {
            const c = this.squareCenter(square);
            sprite.position.set(c.x, c.y);
        }
        this.drawMarks();
    }
}
