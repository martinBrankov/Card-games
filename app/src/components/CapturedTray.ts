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
    font: FontKind;
    color: number | null;
    assets: {
        background: SkinAsset | null;
        /** Piece code → picture alias. */
        pieces: Record<string, string>;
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

const DEFAULTS: CapturedTrayConfig = {
    width: 190,
    height: 56,
    texts: { title: '', times: '×' },
    font: 'serif',
    color: null,
    assets: { background: null, pieces: {} },
};

/** A plate with a title and the pieces taken, each as a picture with „×n“. Origin = top-left. */
export class CapturedTray extends Component<CapturedTrayConfig, CapturedTrayCommands, CapturedTrayOutput> {
    private readonly plate: Panel;
    private readonly title: Label;
    private readonly row = new Container({ label: 'captured' });
    private entries: CapturedEntry[] = [];

    constructor(settings?: Settings<CapturedTrayConfig>, context?: ComponentContext) {
        super('CapturedTray', DEFAULTS, settings, context);
        this.plate = this.make(Panel, { background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.title = this.make(Label, { font: this.config.font, size: TITLE_SIZE, weight: '700', anchorX: 0.5, anchorY: 0, align: 'center', wrapWidth: this.config.width * TITLE_WIDTH });
        this.addChild(this.plate, this.title, this.row);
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
        const { width, height, texts, color, font, assets } = this.config;
        this.tell(this.plate, 'setSize', { width, height });
        // the title wraps (two lines at most) and keeps clear of the plate's edges
        this.tell(this.title, 'setText', texts.title);
        this.tell(this.title, 'setColor', color);
        this.title.position.set(width / 2, PAD_TOP);
        this.title.scale.set(Math.min(1, (width * TITLE_WIDTH) / Math.max(1, this.title.width)));
        const rowTop = PAD_TOP + this.title.height + 4;

        for (const child of this.row.removeChildren()) child.destroy();
        const side = Math.max(16, Math.min(height * 0.42, height - rowTop - 6));
        let x = 0;
        for (const entry of this.entries) {
            const alias = assets.pieces[entry.piece];
            if (alias) {
                const icon = new Sprite(this.context.assets.texture(alias) ?? undefined);
                icon.setSize(side, side);
                icon.position.set(x, 0);
                this.row.addChild(icon);
                x += side;
            }
            const count = this.make(Label, { texts: { text: `${texts.times}${entry.count}` }, font, size: TITLE_SIZE, weight: '700', color, anchorX: 0, anchorY: 0.5 });
            count.position.set(x + 1, side * 0.62);
            this.row.addChild(count);
            x += count.width + side * 0.35;
        }
        const rowWidth = Math.max(0, x - side * 0.35);
        const scale = rowWidth > width * 0.92 ? (width * 0.92) / rowWidth : 1;
        this.row.scale.set(scale);
        this.row.position.set((width - rowWidth * scale) / 2, rowTop);
    }
}
