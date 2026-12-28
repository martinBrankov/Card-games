import { keepsBackground } from '../elements/base/look';
import { Graphics, Sprite } from 'pixi.js';
import { Label, Panel, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface BackdropConfig {
    width: number;
    height: number;
    /** Text printed on the table, e.g. “Блекджек плаща 3 към 2”. */
    texts: { title: string; subtitle: string };
    /** Where the text sits, as a fraction of the height. */
    textY: number;
    textAlpha: number;
    assets: {
        background: SkinAsset;
        /**
         * A picture over the background that fills the whole backdrop keeping its shape (edges may be cut) –
         * a game's themed background, under its table; null or not loaded = only `background`.
         */
        cover?: string | null;
        /** Extra zoom after fitting the cover, e.g. to hide a decorative rim. */
        coverZoom?: number;
        /** Vertical crop alignment on wide screens, from top (0) to bottom (1). */
        wideCoverY?: number;
        /** A table picture centered on the background, scaled to fit or to cover (`boardFit`, keeps its shape). */
        board: string | null;
        /** Landscape versions (desktop): used instead when the backdrop is at least `wideRatio` times wider than tall. */
        boardWide: string | null;
        backgroundWide: SkinAsset | null;
    };
    /** Width / height from which the wide pictures are used. */
    wideRatio: number;
    /** Space around the board. */
    boardPadding: number;
    /** 'contain': the whole board is seen; 'cover': it fills the whole backdrop (edges may be cut, never stretched). */
    boardFit: 'contain' | 'cover';
    /**
     * Under the card theme (the Emerald tables) the scene's backdrop becomes the palette's felt, unless the palette
     * keeps the games' own backgrounds (the board games). False: an inner surface of a game (Морска битка's sea)
     * that always keeps its own pictures.
     */
    themed: boolean;
}

export interface BackdropCommands {
    setCover: string | null;
    setTopInset: number;
    setSize: { width: number; height: number };
    setTexts: { title?: string; subtitle?: string };
}

export type BackdropOutput = object;

const DEFAULTS: BackdropConfig = {
    width: 400,
    height: 700,
    texts: { title: '', subtitle: '' },
    textY: 0.5,
    textAlpha: 0.35,
    assets: { background: { fill: 0x0d5c3a, radius: 0 }, cover: null, board: null, boardWide: null, backgroundWide: null },
    wideRatio: 1.15,
    boardPadding: 6,
    boardFit: 'contain',
    themed: true,
};

/** Full-screen background (table felt, or a table picture on a surround or on a themed picture) with text printed on it. Origin = top-left. */
export class Backdrop extends Component<BackdropConfig, BackdropCommands, BackdropOutput> {
    private topInset = 0;
    private readonly panel: Panel;
    private readonly title: Label;
    private readonly subtitle: Label;
    private readonly cover = new Sprite();
    private readonly coverMask = new Graphics();
    private readonly board = new Sprite();
    private readonly boardMask = new Graphics();

    constructor(settings?: Settings<BackdropConfig>, context?: ComponentContext) {
        super('Backdrop', DEFAULTS, settings, context);
        this.panel = this.make(Panel, { background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.title = this.make(Label, { size: 22, weight: '800', anchorX: 0.5, anchorY: 0.5, color: 0xffffff });
        this.subtitle = this.make(Label, { size: 14, weight: '600', anchorX: 0.5, anchorY: 0.5, color: 0xffffff });
        this.addChild(this.panel, this.cover, this.coverMask, this.board, this.boardMask, this.title, this.subtitle);
        this.board.mask = this.boardMask;
        this.cover.mask = this.coverMask;

        this.onCommand('setCover', (cover) => this.configure({ assets: { cover } }));
        this.onCommand('setTopInset', (top) => {
            if (this.topInset === top) return;
            this.topInset = top;
            this.render();
        });
        this.onCommand('setSize', (size) => this.configure(size));
        this.onCommand('setTexts', (texts) => this.configure({ texts }));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, texts, textY, textAlpha, assets } = this.config;
        if (this.uiLook.table && this.config.themed && !keepsBackground(this.uiLook.table.palette)) {
            this.panel.visible = this.board.visible = this.title.visible = this.subtitle.visible = false;
            this.cover.mask = null;
            this.cover.texture = this.uiLook.table.felt;
            this.cover.position.set(0, -this.topInset);
            this.cover.setSize(width, height + this.topInset);
            return;
        }
        this.panel.y = -this.topInset;
        this.tell(this.panel, 'setSize', { width, height: height + this.topInset });
        this.tell(this.panel, 'setBackground', (this.wide && assets.backgroundWide) || assets.background);

        const y = Math.round(height * textY);
        this.tell(this.title, 'setText', texts.title.toUpperCase());
        this.tell(this.subtitle, 'setText', texts.subtitle);
        this.title.position.set(width / 2, y - 12);
        this.subtitle.position.set(width / 2, y + 14);
        this.title.alpha = textAlpha;
        this.subtitle.alpha = textAlpha;
        this.boardMask.clear().rect(0, 0, width, height).fill(0xffffff);
        this.coverMask.clear().rect(0, -this.topInset, width, height + this.topInset).fill(0xffffff);
        this.placeCover();
        this.placeBoard();
    }

    /** The themed picture: centred, scaled to cover the whole backdrop. */
    private placeCover(): void {
        const alias = this.config.assets.cover;
        const texture = alias ? this.context.assets.texture(alias) : null;
        this.cover.visible = Boolean(texture);
        if (!texture) return;
        const { width, height } = this.config;
        const fullHeight = height + this.topInset;
        const scale = Math.max(width / texture.width, fullHeight / texture.height) * Math.max(1, this.config.assets.coverZoom ?? 1);
        this.cover.texture = texture;
        this.cover.scale.set(scale);
        const alignY = width >= height * this.config.wideRatio ? (this.config.assets.wideCoverY ?? 0.5) : 0.5;
        this.cover.position.set((width - texture.width * scale) / 2, (fullHeight - texture.height * scale) * alignY - this.topInset);
    }

    /** True when the backdrop is landscape enough for the wide pictures. */
    get wide(): boolean {
        return this.config.width >= this.config.height * this.config.wideRatio;
    }

    private placeBoard(): void {
        const { board: tall, boardWide } = this.config.assets;
        const board = (this.wide && boardWide) || tall;
        const texture = board ? this.context.assets.texture(board) : null;
        this.board.visible = Boolean(texture);
        if (!texture) return;
        const { width, height, boardPadding, boardFit } = this.config;
        const pick = boardFit === 'cover' ? Math.max : Math.min;
        const pad = boardFit === 'cover' ? 0 : boardPadding;
        const scale = pick((width - pad * 2) / texture.width, (height - pad * 2) / texture.height);
        this.board.texture = texture;
        this.board.scale.set(scale);
        this.board.position.set((width - texture.width * scale) / 2, (height - texture.height * scale) / 2);
    }
}
