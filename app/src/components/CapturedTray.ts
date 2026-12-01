import { Container, Sprite } from 'pixi.js';
import { Label, Panel, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** One kind of taken piece and how many. */
export interface CapturedEntry {
    piece: string;
    count: number;
}

export interface CapturedTrayConfig {
    width: number;
    height: number;
    /** `title`: over the pieces; `times`: before the count („×“). */
    texts: { title: string; times: string };
    /**
     * 'count': each kind once with „×n“; 'pieces': every taken piece as a picture (the same kind
     * overlapping a little) – no text at all.
     */
    show: 'count' | 'pieces';
    font: FontKind;
    color: number | null;
    assets: {
        background: SkinAsset | null;
        /** Piece code → picture alias. */
        pieces: Record<string, string>;
        /** A picture at the left (whose pieces these are, e.g. a small portrait); null = none. */
        icon: string | null;
    };
}

export interface CapturedTrayCommands {
    setPieces: CapturedEntry[];
}

export type CapturedTrayOutput = object;

/** Title and counts in px; the title wraps within this part of the width. */
const TITLE_SIZE = 14;
const TITLE_WIDTH = 0.8;
const PAD_TOP = 8;
/** The owner's picture as a part of the height; pieces of one kind show this much of each. */
const ICON_SCALE = 0.7;
const OVERLAP = 0.45;

const DEFAULTS: CapturedTrayConfig = {
    width: 190,
    height: 56,
    texts: { title: '', times: '×' },
    show: 'count',
    font: 'serif',
    color: null,
    assets: { background: null, pieces: {}, icon: null },
};

/** A plate with the pieces taken: with a title and „×n“, or only pictures (the owner's picture, every piece). Origin = top-left. */
export class CapturedTray extends Component<CapturedTrayConfig, CapturedTrayCommands, CapturedTrayOutput> {
    private readonly plate: Panel;
    private readonly title: Label;
    private readonly row = new Container({ label: 'captured' });
    private readonly icon = new Sprite();
    private entries: CapturedEntry[] = [];

    constructor(settings?: Settings<CapturedTrayConfig>, context?: ComponentContext) {
        super('CapturedTray', DEFAULTS, settings, context);
        this.plate = this.make(Panel, { background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.title = this.make(Label, { font: this.config.font, size: TITLE_SIZE, weight: '700', anchorX: 0.5, anchorY: 0, align: 'center', wrapWidth: this.config.width * TITLE_WIDTH });
        this.icon.anchor.set(0, 0.5);
        this.addChild(this.plate, this.icon, this.title, this.row);
        this.eventMode = 'none';
        this.onCommand('setPieces', (entries) => {
            this.entries = entries;
            this.render();
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, texts, color, assets, show } = this.config;
        this.tell(this.plate, 'setSize', { width, height });
        // the title wraps (two lines at most) and keeps clear of the plate's edges
        this.title.visible = texts.title !== '';
        this.tell(this.title, 'setText', texts.title);
        this.tell(this.title, 'setColor', color);
        this.title.position.set(width / 2, PAD_TOP);
        this.title.scale.set(Math.min(1, (width * TITLE_WIDTH) / Math.max(1, this.title.width)));
        const rowTop = this.title.visible ? PAD_TOP + this.title.height + 4 : 0;

        // the owner's picture at the left
        const iconTexture = assets.icon ? this.context.assets.texture(assets.icon) : null;
        this.icon.visible = Boolean(iconTexture);
        const iconSide = height * ICON_SCALE;
        if (iconTexture) {
            this.icon.texture = iconTexture;
            this.icon.setSize(iconSide, iconSide);
            this.icon.position.set(height * 0.16, height / 2);
        }
        const left = iconTexture ? height * 0.16 + iconSide + 6 : 0;

        for (const child of this.row.removeChildren()) child.destroy();
        const room = height - rowTop - 6;
        const side = Math.max(16, Math.min(height * (this.title.visible ? 0.42 : 0.62), room));
        const x = show === 'pieces' ? this.pieceRow(side) : this.countRow(side);
        const space = width - left - height * 0.16;
        const scale = x > space * 0.96 ? (space * 0.96) / x : 1;
        this.row.scale.set(scale);
        const top = this.title.visible ? rowTop : (height - side * scale) / 2;
        this.row.position.set(left + (space - x * scale) / 2, top);
    }

    /** Every taken piece: the same kind overlaps, kinds a little apart. Returns the width. */
    private pieceRow(side: number): number {
        let x = 0;
        for (const entry of this.entries) {
            for (let i = 0; i < entry.count; i++) {
                this.addPiece(entry.piece, side, x);
                x += side * (i < entry.count - 1 ? OVERLAP : 1);
            }
            x += side * 0.1;
        }
        return Math.max(0, x - side * 0.1);
    }

    /** Each kind once, with „×n“. Returns the width. */
    private countRow(side: number): number {
        const { texts, font, color } = this.config;
        let x = 0;
        for (const entry of this.entries) {
            if (this.addPiece(entry.piece, side, x)) x += side;
            const count = this.make(Label, { texts: { text: `${texts.times}${entry.count}` }, font, size: TITLE_SIZE, weight: '700', color, anchorX: 0, anchorY: 0.5 });
            count.position.set(x + 1, side * 0.62);
            this.row.addChild(count);
            x += count.width + side * 0.35;
        }
        return Math.max(0, x - side * 0.35);
    }

    private addPiece(piece: string, side: number, x: number): boolean {
        const alias = this.config.assets.pieces[piece];
        const texture = alias ? this.context.assets.texture(alias) : null;
        if (!texture) return false;
        const sprite = new Sprite(texture);
        sprite.setSize(side, side);
        sprite.position.set(x, 0);
        this.row.addChild(sprite);
        return true;
    }
}
