import { Sprite } from 'pixi.js';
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
        /** A table picture centered on the background, scaled to fit (keeps its shape). */
        board: string | null;
    };
    /** Space around the board. */
    boardPadding: number;
}

export interface BackdropCommands {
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
    assets: { background: { fill: 0x0d5c3a, radius: 0 }, board: null },
    boardPadding: 6,
};

/** Full-screen background (table felt, or a table picture on a surround) with text printed on it. Origin = top-left. */
export class Backdrop extends Component<BackdropConfig, BackdropCommands, BackdropOutput> {
    private readonly panel: Panel;
    private readonly title: Label;
    private readonly subtitle: Label;
    private readonly board = new Sprite();

    constructor(settings?: Settings<BackdropConfig>, context?: ComponentContext) {
        super('Backdrop', DEFAULTS, settings, context);
        this.panel = this.make(Panel, { background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.title = this.make(Label, { size: 22, weight: '800', anchorX: 0.5, anchorY: 0.5, color: 0xffffff });
        this.subtitle = this.make(Label, { size: 14, weight: '600', anchorX: 0.5, anchorY: 0.5, color: 0xffffff });
        this.addChild(this.panel, this.board, this.title, this.subtitle);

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
        const { width, height, texts, textY, textAlpha } = this.config;
        this.tell(this.panel, 'setSize', { width, height });

        const y = Math.round(height * textY);
        this.tell(this.title, 'setText', texts.title.toUpperCase());
        this.tell(this.subtitle, 'setText', texts.subtitle);
        this.title.position.set(width / 2, y - 12);
        this.subtitle.position.set(width / 2, y + 14);
        this.title.alpha = textAlpha;
        this.subtitle.alpha = textAlpha;
        this.placeBoard();
    }

    private placeBoard(): void {
        const { board } = this.config.assets;
        const texture = board ? this.context.assets.texture(board) : null;
        this.board.visible = Boolean(texture);
        if (!texture) return;
        const { width, height, boardPadding } = this.config;
        const scale = Math.min((width - boardPadding * 2) / texture.width, (height - boardPadding * 2) / texture.height);
        this.board.texture = texture;
        this.board.scale.set(scale);
        this.board.position.set((width - texture.width * scale) / 2, (height - texture.height * scale) / 2);
    }
}
