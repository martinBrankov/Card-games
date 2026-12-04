import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, type FontKind, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** How a card on the table is marked. */
export type CardMarkTone = 'pick' | 'correct' | 'wrong' | 'dim';

export interface CardMark {
    tone: CardMarkTone;
    /** A short text in the corner badge – „1“ / „2“ (the hint the card was chosen for); empty = no badge. */
    badge: string;
}

export interface AssociationGridConfig {
    /** Cards per row (the table is 3 × 2). */
    columns: number;
    /** Width of one card in px; the height follows the picture (5 : 7). */
    cardWidth: number;
    gap: number;
    /** Text shown in the preview overlay under the picture (e.g. „Докосни, за да затвориш“). */
    texts: { previewHint: string };
    font: FontKind;
    colors: { pick: number; correct: number; wrong: number; badgeText: number; scrim: number };
    assets: {
        /** Card key → picture alias. */
        cards: Record<string, string>;
        back: string | null;
    };
}

export interface AssociationGridCommands {
    /** The cards on the table, in order (keys of `assets.cards`). */
    setCards: string[];
    /** Marks by card key; cards without a mark are plain. */
    setMarks: Record<string, CardMark>;
    /** Taps on the cards are accepted only when enabled (the preview button always works). */
    setEnabled: boolean;
    /** Opens the enlarged preview of one card (null closes it). */
    preview: string | null;
}

export interface AssociationGridOutput {
    /** A card was tapped (to choose it). */
    pick: { key: string };
    /** The magnifier of a card was tapped (the grid shows the preview by itself too). */
    zoom: { key: string };
}

const ASPECT = 336 / 240;
const RADIUS = 10;
const OUTLINE = 4;
const BADGE = 15;
const PREVIEW_WIDTH = 270;

const DEFAULTS: AssociationGridConfig = {
    columns: 3,
    cardWidth: 108,
    gap: 10,
    texts: { previewHint: 'Докосни, за да затвориш' },
    font: 'serif',
    colors: { pick: 0xe8b04a, correct: 0x58a974, wrong: 0xa8383a, badgeText: 0x1b1230, scrim: 0x050617 },
    assets: { cards: {}, back: null },
};

interface Slot {
    key: string;
    root: Container;
    picture: Sprite;
    shade: Graphics;
    outline: Graphics;
    badge: Container;
    badgeBackground: Graphics;
    badgeText: Label;
    lens: Container;
}

/**
 * The shared table of „Съзвучия“: the picture cards in a grid, the choice (outline + number 1 / 2),
 * the reveal (correct cards green, wrong picks red, the rest dimmed) and an enlarged preview that is
 * separate from choosing. Origin = top-left.
 */
export class AssociationGrid extends Component<AssociationGridConfig, AssociationGridCommands, AssociationGridOutput> {
    private readonly cardLayer = new Container({ label: 'cards' });
    private readonly overlay = new Container({ label: 'preview' });
    private slots: Slot[] = [];
    private marks: Record<string, CardMark> = {};
    private enabled = true;
    private previewKey: string | null = null;
    private keys: string[] = [];

    constructor(settings?: Settings<AssociationGridConfig>, context?: ComponentContext) {
        super('AssociationGrid', DEFAULTS, settings, context);
        this.addChild(this.cardLayer, this.overlay);
        this.overlay.visible = false;
        this.onCommand('setCards', (keys) => {
            this.keys = keys;
            this.buildSlots();
            this.render();
        });
        this.onCommand('setMarks', (marks) => {
            this.marks = marks;
            this.drawMarks();
        });
        this.onCommand('setEnabled', (enabled) => {
            this.enabled = enabled;
        });
        this.onCommand('preview', (key) => this.showPreview(key));
        this.render();
    }

    get layoutWidth(): number {
        const { columns, cardWidth, gap } = this.config;
        return columns * cardWidth + (columns - 1) * gap;
    }

    get layoutHeight(): number {
        const { columns, cardWidth, gap } = this.config;
        const rows = Math.max(1, Math.ceil(this.keys.length / columns));
        return rows * cardWidth * ASPECT + (rows - 1) * gap;
    }

    private get cardHeight(): number {
        return this.config.cardWidth * ASPECT;
    }

    private textureOf(key: string) {
        const alias = this.config.assets.cards[key];
        return alias ? this.context.assets.texture(alias) : null;
    }

    private buildSlots(): void {
        for (const slot of this.slots) slot.root.destroy({ children: true });
        this.slots = this.keys.map((key) => this.buildSlot(key));
        for (const slot of this.slots) this.cardLayer.addChild(slot.root);
    }

    private buildSlot(key: string): Slot {
        const root = new Container({ label: `card:${key}` });
        const picture = new Sprite();
        const shade = new Graphics();
        const outline = new Graphics();
        const badgeBackground = new Graphics();
        const badgeText = this.make(Label, { font: this.config.font, weight: '700', size: 17, anchorX: 0.5, anchorY: 0.5, align: 'center', color: this.config.colors.badgeText });
        const badge = new Container({ label: 'badge' });
        badge.addChild(badgeBackground, badgeText);
        const lens = new Container({ label: 'lens' });
        root.addChild(picture, shade, outline, badge, lens);

        root.eventMode = 'static';
        root.cursor = 'pointer';
        root.on('pointertap', () => {
            if (this.enabled) this.notify('pick', { key });
        });
        lens.eventMode = 'static';
        lens.cursor = 'zoom-in';
        lens.on('pointertap', (event: FederatedPointerEvent) => {
            event.stopPropagation();
            this.showPreview(key);
            this.notify('zoom', { key });
        });
        return { key, root, picture, shade, outline, badge, badgeBackground, badgeText, lens };
    }

    protected render(): void {
        const { columns, cardWidth, gap } = this.config;
        const h = this.cardHeight;
        this.slots.forEach((slot, i) => {
            const col = i % columns;
            const row = Math.floor(i / columns);
            slot.root.position.set(col * (cardWidth + gap), row * (h + gap));
            slot.root.hitArea = new Rectangle(0, 0, cardWidth, h);
            const texture = this.textureOf(slot.key);
            slot.picture.visible = Boolean(texture);
            if (texture) {
                slot.picture.texture = texture;
                slot.picture.width = cardWidth;
                slot.picture.height = h;
            }
            slot.badge.position.set(BADGE + 3, BADGE + 3);
            this.drawLens(slot, cardWidth, h);
        });
        this.drawMarks();
        this.drawPreview();
    }

    /** A small round magnifier in the bottom-right corner: it only previews, it never chooses. */
    private drawLens(slot: Slot, w: number, h: number): void {
        const size = 34;
        const g = new Graphics();
        g.circle(0, 0, size / 2).fill({ color: 0x050617, alpha: 0.72 }).stroke({ color: 0xf4efe2, width: 1.5, alpha: 0.9 });
        g.circle(-2, -2, 6).stroke({ color: 0xf4efe2, width: 2 });
        g.moveTo(2.5, 2.5).lineTo(8, 8).stroke({ color: 0xf4efe2, width: 2.5 });
        slot.lens.removeChildren().forEach((c) => c.destroy());
        slot.lens.addChild(g);
        slot.lens.position.set(w - size / 2 - 3, h - size / 2 - 3);
        slot.lens.hitArea = new Rectangle(-size / 2 - 4, -size / 2 - 4, size + 8, size + 8);
    }

    private drawMarks(): void {
        const { cardWidth, colors } = this.config;
        const h = this.cardHeight;
        for (const slot of this.slots) {
            const mark = this.marks[slot.key];
            slot.shade.clear();
            slot.outline.clear();
            slot.badgeBackground.clear();
            slot.badge.visible = false;
            if (!mark) continue;
            const color = mark.tone === 'correct' ? colors.correct : mark.tone === 'wrong' ? colors.wrong : colors.pick;
            if (mark.tone === 'dim') {
                slot.shade.roundRect(0, 0, cardWidth, h, RADIUS).fill({ color: colors.scrim, alpha: 0.6 });
                continue;
            }
            slot.outline.roundRect(OUTLINE / 2, OUTLINE / 2, cardWidth - OUTLINE, h - OUTLINE, RADIUS).stroke({ color, width: OUTLINE });
            if (mark.badge) {
                slot.badgeBackground.circle(0, 0, BADGE).fill(color).stroke({ color: 0xffffff, width: 2 });
                slot.badgeText.commands.emit('setText', mark.badge);
                slot.badge.visible = true;
            }
        }
    }

    // ---------------------------------------------------------------- preview

    private showPreview(key: string | null): void {
        this.previewKey = key && this.keys.includes(key) ? key : null;
        this.drawPreview();
    }

    private drawPreview(): void {
        this.overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
        const key = this.previewKey;
        this.overlay.visible = key !== null;
        if (key === null) return;
        const w = this.layoutWidth;
        const cx = w / 2;
        const scrim = new Graphics();
        scrim.rect(-2000, -2000, 4000, 4000).fill({ color: this.config.colors.scrim, alpha: 0.82 });
        scrim.eventMode = 'static';
        scrim.cursor = 'pointer';
        scrim.on('pointertap', () => this.showPreview(null));
        const width = Math.min(PREVIEW_WIDTH, Math.max(w, 200));
        const height = width * ASPECT;
        const top = Math.max(0, (this.layoutHeight - height) / 2 - 10);
        const picture = new Sprite();
        const texture = this.textureOf(key);
        if (texture) {
            picture.texture = texture;
            picture.anchor.set(0.5, 0);
            picture.width = width;
            picture.height = height;
            picture.position.set(cx, top);
        }
        picture.eventMode = 'none';
        const hint = this.make(Label, { font: this.config.font, size: 14, anchorX: 0.5, anchorY: 0, align: 'center', texts: { text: this.config.texts.previewHint } });
        hint.position.set(cx, top + height + 12);
        hint.eventMode = 'none';
        this.overlay.addChild(scrim, picture, hint);
    }
}
