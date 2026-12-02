import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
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
    /** Slide a piece (and a castling rook); what was on `to` disappears. */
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

const DEFAULTS: ChessBoardConfig = {
    size: 360,
    inner: { x: 0, y: 0, size: 1 },
    whiteBottom: true,
    pieceScale: 0.92,
    assets: { board: null, pieces: {}, light: 0xeed8b4, dark: 0x8a4b22, selection: 0xf2c14e, target: 0x5aa05a, lastMove: 0xf2c14e, check: 0xd03a2f },
};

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

    /** Size of one square, px. */
    get squareSize(): number {
        return (this.config.size * this.config.inner.size) / 8;
    }

    /** Top-left of a square in the board's coordinates. */
    squareOrigin(square: number): { x: number; y: number } {
        const { size, inner, whiteBottom } = this.config;
        const file = square % 8;
        const rank = Math.floor(square / 8);
        const col = whiteBottom ? file : 7 - file;
        const row = whiteBottom ? 7 - rank : rank;
        return { x: size * inner.x + col * this.squareSize, y: size * inner.y + row * this.squareSize };
    }

    /** Center of a square. */
    squareCenter(square: number): { x: number; y: number } {
        const o = this.squareOrigin(square);
        return { x: o.x + this.squareSize / 2, y: o.y + this.squareSize / 2 };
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
        sprite.anchor.set(0.5);
        const side = this.squareSize * this.config.pieceScale;
        sprite.setSize(side, side);
        const c = this.squareCenter(square);
        sprite.position.set(c.x, c.y);
        this.piecesLayer.addChild(sprite);
        return sprite;
    }

    private async slide(move: BoardMove): Promise<void> {
        const taken = this.sprites.get(move.to);
        const sprite = this.sprites.get(move.from);
        this.sprites.delete(move.from);
        if (move.removed !== undefined) {
            this.sprites.get(move.removed)?.destroy();
            this.sprites.delete(move.removed);
        }
        if (move.rook) {
            const rook = this.sprites.get(move.rook.from);
            this.sprites.delete(move.rook.from);
            if (rook) {
                this.sprites.set(move.rook.to, rook);
                const c = this.squareCenter(move.rook.to);
                void tween(rook, { x: c.x, y: c.y }, MOVE_MS, ease.inOutQuad);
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
        this.piecesLayer.addChild(sprite); // on top while it slides
        for (const stop of [...(move.via ?? []), move.to]) {
            const c = this.squareCenter(stop);
            await tween(sprite, { x: c.x, y: c.y }, MOVE_MS, ease.inOutQuad).done;
            if (sprite.destroyed) return;
        }
        if (taken && taken !== sprite) taken.destroy();
        for (const piece of gone) {
            if (piece && !piece.destroyed) void tween(piece, { alpha: 0 }, MOVE_MS, ease.inOutQuad).done.then(() => piece.destroy());
        }
        const alias = this.config.assets.pieces[move.piece];
        const texture = alias ? this.context.assets.texture(alias) : null;
        if (texture && !sprite.destroyed) {
            sprite.texture = texture;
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
                const o = this.squareOrigin(sq);
                under.rect(o.x, o.y, s, s).fill({ color: assets.lastMove, alpha: 0.28 });
            }
        }
        if (this.check !== null) {
            const c = this.squareCenter(this.check);
            under.circle(c.x, c.y, s * 0.5).fill({ color: assets.check, alpha: 0.55 });
        }
        if (this.selected !== null) {
            const o = this.squareOrigin(this.selected);
            over.roundRect(o.x + 2, o.y + 2, s - 4, s - 4, s * 0.08).stroke({ color: assets.selection, width: Math.max(2, s * 0.07) });
        }
        for (const sq of this.targets) {
            const c = this.squareCenter(sq);
            if (this.sprites.has(sq)) over.circle(c.x, c.y, s * 0.44).stroke({ color: assets.target, width: Math.max(2, s * 0.07), alpha: 0.9 });
            else over.circle(c.x, c.y, s * 0.13).fill({ color: assets.target, alpha: 0.9 });
        }
    }

    // ---------------------------------------------------------------- input

    private onTap(e: FederatedPointerEvent): void {
        const p = this.toLocal(e.global);
        const { size, inner, whiteBottom } = this.config;
        const col = Math.floor((p.x - size * inner.x) / this.squareSize);
        const row = Math.floor((p.y - size * inner.y) / this.squareSize);
        if (col < 0 || col > 7 || row < 0 || row > 7) return;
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
                const o = this.squareOrigin(sq);
                g.rect(o.x, o.y, s, s).fill((sq % 8) + Math.floor(sq / 8) & 1 ? assets.light : assets.dark);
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
