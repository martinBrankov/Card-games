import { Container, DOMAdapter, Graphics, Rectangle, Sprite, Texture, type FederatedPointerEvent } from 'pixi.js';
import { ease, paintFrom, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A piece on a field. `kind` picks its picture (for example a colour). */
export interface PathPiece {
    id: string;
    kind: string;
    field: number;
}

/** A piece walks from field to field; another piece may be sent to another field afterwards. */
export interface PathMove {
    id: string;
    /** Every field it steps on, in order (the last one is where it stays). */
    path: number[];
    /** A piece knocked off: it flies to its new field after the walk. */
    knocked?: { id: string; field: number };
}

export interface PathBoardConfig {
    /** Size of the square picture, px. */
    size: number;
    /** Every field's centre as a part of `size` (0 … 1), in field order. */
    fields: { x: number; y: number }[];
    /** Quarter turns of the board picture to the left: another of its corners comes to the bottom left (the fields and pieces stay). */
    turns: number;
    /** A piece's picture as a part of `size`. */
    pieceSize: number;
    /** One step of a walk, and a straight flight to a field (ms). */
    stepMs: number;
    flyMs: number;
    /** Silhouettes for square pack textures, in fractions of the source side. */
    boardRadius?: number;
    discRadius?: number;
    assets: {
        /** The board picture (asset alias); null = fields drawn as circles. */
        board: string | null;
        /** Piece kind → picture alias. */
        pieces: Record<string, string>;
        /** Drawn look without a picture. */
        background: number;
        field: number;
        /** Rings around the pieces that may move; dots on the fields they would go to. */
        target: number;
    };
}

export interface PathBoardCommands {
    /** Put all pieces (no animation). */
    setPieces: PathPiece[];
    /** Walk a piece along fields. */
    move: PathMove;
    /** Pieces that may move now get a pulsing ring. */
    setMovable: string[];
    /** Fields to mark with a dot (where the chosen piece would go). */
    setDestinations: number[];
    /** A piece leaves the board (fades out). */
    remove: string;
}

export interface PathBoardOutput {
    /** A piece was tapped (its id). */
    tapPiece: string;
    /** An empty field was tapped. */
    tapField: number;
}

const DEFAULTS: PathBoardConfig = {
    size: 360,
    fields: [],
    turns: 0,
    pieceSize: 0.075,
    stepMs: 140,
    flyMs: 380,
    assets: { board: null, pieces: {}, background: 0xe9dcc0, field: 0xfffaf0, target: 0x4fd06b },
};

/**
 * A board game path: a board picture with numbered fields, pieces standing on them that walk from field
 * to field, rings around the pieces that may move and dots on the fields they could reach. Board games such
 * as „Не се сърди, човече“ describe their fields as points; the game decides what taps mean.
 * Origin = top-left of the picture.
 */
export class PathBoard extends Component<PathBoardConfig, PathBoardCommands, PathBoardOutput> {
    private readonly silhouettes = new Map<string, Texture>();
    private readonly boardSprite = new Sprite();
    private readonly drawn = new Graphics();
    private readonly marksUnder = new Graphics();
    private readonly rings = new Graphics();
    private readonly piecesLayer = new Container({ label: 'pieces' });
    private readonly sprites = new Map<string, { sprite: Sprite; field: number }>();
    private movable: string[] = [];
    private destinations: number[] = [];
    private pulsing = false;

    constructor(settings?: Settings<PathBoardConfig>, context?: ComponentContext) {
        super('PathBoard', DEFAULTS, settings, context);
        this.once('destroyed', () => {
            for (const texture of this.silhouettes.values()) texture.destroy(true);
            this.silhouettes.clear();
        });
        this.addChild(this.drawn, this.boardSprite, this.marksUnder, this.rings, this.piecesLayer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setPieces', (pieces) => this.setPieces(pieces));
        this.onCommand('move', (move) => void this.walk(move));
        this.onCommand('setMovable', (ids) => {
            this.movable = [...ids];
            this.drawMarks();
        });
        this.onCommand('remove', (id) => this.fadeOut(id));
        this.onCommand('setDestinations', (fields) => {
            this.destinations = [...fields];
            this.drawMarks();
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    /** Centre of a field in the board's coordinates. */
    fieldCenter(field: number): { x: number; y: number } {
        const p = this.config.fields[field] ?? { x: 0.5, y: 0.5 };
        return { x: p.x * this.config.size, y: p.y * this.config.size };
    }

    /** Which piece stands on a field now. */
    pieceAt(field: number): string | null {
        for (const [id, s] of this.sprites) if (s.field === field) return id;
        return null;
    }

    // ---------------------------------------------------------------- pieces

    private setPieces(pieces: PathPiece[]): void {
        for (const { sprite } of this.sprites.values()) sprite.destroy();
        this.sprites.clear();
        for (const piece of pieces) {
            const sprite = this.makePiece(piece.kind);
            const c = this.fieldCenter(piece.field);
            sprite.position.set(c.x, c.y);
            this.sprites.set(piece.id, { sprite, field: piece.field });
        }
        this.drawMarks();
    }

    /** Clip once before minification so the edge pixels never bleed into smaller sprites. */
    private picture(alias: string, radius?: number, disc = false): Texture | null {
        const original = this.context.assets.texture(alias);
        if (!radius || !original) return original ?? null;
        const key = [original.uid, radius, disc].join('/');
        const cached = this.silhouettes.get(key);
        if (cached) return cached;
        const side = original.width;
        const canvas = DOMAdapter.get().createCanvas(side, side) as HTMLCanvasElement;
        const ctx = canvas.getContext('2d')!;
        if (disc) ctx.arc(side / 2, side / 2, side * radius, 0, Math.PI * 2);
        else ctx.roundRect(0, 0, side, side, side * radius);
        ctx.clip();
        const texture = Texture.from(canvas, true);
        paintFrom(original, texture, (image) => ctx.drawImage(image, 0, 0, side, side));
        texture.source.autoGenerateMipmaps = true;
        this.silhouettes.set(key, texture);
        return texture;
    }

    private makePiece(kind: string): Sprite {
        const alias = this.config.assets.pieces[kind];
        const sprite = new Sprite((alias ? this.picture(alias, this.config.discRadius, true) : null) ?? undefined);
        sprite.anchor.set(0.5);
        const side = this.config.size * this.config.pieceSize;
        sprite.setSize(side, side);
        if (!alias) {
            // no picture: a drawn piece of the kind's colour (kind may be "#rrggbb")
            const g = new Graphics().circle(0, 0, side / 2).fill(/^#[0-9a-f]{6}$/i.test(kind) ? kind : 0x444444).stroke({ color: 0x222222, width: 2 });
            sprite.addChild(g);
        }
        this.piecesLayer.addChild(sprite);
        return sprite;
    }

    private async walk(move: PathMove): Promise<void> {
        const entry = this.sprites.get(move.id);
        if (!entry) return;
        const { sprite } = entry;
        entry.field = move.path[move.path.length - 1] ?? entry.field;
        const knocked = move.knocked ? this.sprites.get(move.knocked.id) : undefined;
        if (knocked && move.knocked) knocked.field = move.knocked.field;
        this.piecesLayer.addChild(sprite); // on top while it walks
        for (const field of move.path) {
            const c = this.fieldCenter(field);
            await tween(sprite, { x: c.x, y: c.y }, move.path.length > 1 ? this.config.stepMs : this.config.flyMs, ease.inOutQuad).done;
            if (sprite.destroyed) return;
        }
        if (knocked && move.knocked && !knocked.sprite.destroyed) {
            const c = this.fieldCenter(move.knocked.field);
            await tween(knocked.sprite, { x: c.x, y: c.y }, this.config.flyMs, ease.inOutQuad).done;
        }
        this.drawMarks();
    }

    private fadeOut(id: string): void {
        const entry = this.sprites.get(id);
        if (!entry) return;
        this.sprites.delete(id);
        this.movable = this.movable.filter((x) => x !== id);
        this.drawMarks();
        void tween(entry.sprite, { alpha: 0 }, this.config.flyMs, ease.inOutQuad).done.then(() => entry.sprite.destroy());
    }

    // ---------------------------------------------------------------- marks

    /** The rings fade in and out while there are pieces to move. */
    private pulse(): void {
        if (this.pulsing || this.destroyed) return;
        this.pulsing = true;
        const loop = async () => {
            while (this.movable.length && !this.destroyed) {
                await tween(this.rings, { alpha: 0.35 }, 520, ease.inOutQuad).done;
                if (this.destroyed) return;
                await tween(this.rings, { alpha: 1 }, 520, ease.inOutQuad).done;
            }
            this.pulsing = false;
            if (!this.destroyed) this.rings.alpha = 1;
        };
        void loop();
    }

    private drawMarks(): void {
        const g = this.marksUnder.clear();
        const rings = this.rings.clear();
        const { assets, size, pieceSize } = this.config;
        const r = (size * pieceSize) / 2;
        for (const id of this.movable) {
            const entry = this.sprites.get(id);
            if (!entry) continue;
            const c = this.fieldCenter(entry.field);
            rings.circle(c.x, c.y, r * 1.28).stroke({ color: assets.target, width: Math.max(2, r * 0.22) });
        }
        if (this.movable.length) this.pulse();
        for (const field of this.destinations) {
            const c = this.fieldCenter(field);
            g.circle(c.x, c.y, r * 0.42).fill({ color: assets.target, alpha: 0.9 });
        }
    }

    // ---------------------------------------------------------------- input

    private onTap(e: FederatedPointerEvent): void {
        const p = this.toLocal(e.global);
        const { size, pieceSize } = this.config;
        let best = -1;
        let bestDistance = Infinity;
        this.config.fields.forEach((_, field) => {
            const c = this.fieldCenter(field);
            const d = Math.hypot(c.x - p.x, c.y - p.y);
            if (d < bestDistance) {
                bestDistance = d;
                best = field;
            }
        });
        if (best < 0 || bestDistance > size * pieceSize) return;
        const id = this.pieceAt(best);
        if (id) this.notify('tapPiece', id);
        else this.notify('tapField', best);
    }

    protected render(): void {
        const { size, assets } = this.config;
        this.hitArea = new Rectangle(0, 0, size, size);
        const texture = assets.board ? this.picture(assets.board, this.config.boardRadius) : null;
        this.boardSprite.visible = Boolean(texture);
        if (texture) {
            this.boardSprite.texture = texture;
            this.boardSprite.anchor.set(0.5);
            this.boardSprite.position.set(size / 2);
            this.boardSprite.setSize(size, size);
            this.boardSprite.rotation = (-this.config.turns * Math.PI) / 2;
        }
        const g = this.drawn.clear();
        if (!texture) {
            g.roundRect(0, 0, size, size, size * 0.03).fill(assets.background);
            const r = (size * this.config.pieceSize) / 2;
            this.config.fields.forEach((_, field) => {
                const c = this.fieldCenter(field);
                g.circle(c.x, c.y, r * 1.1).fill(assets.field).stroke({ color: 0x6b5232, width: 1.5 });
            });
        }
        for (const { sprite, field } of this.sprites.values()) {
            const c = this.fieldCenter(field);
            sprite.position.set(c.x, c.y);
            const side = size * this.config.pieceSize;
            sprite.setSize(side, side);
        }
        this.drawMarks();
    }
}
