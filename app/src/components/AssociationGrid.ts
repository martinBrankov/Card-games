import { Container, Graphics, Rectangle, Sprite, type Texture } from 'pixi.js';
import { Label, Panel, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** What is shown under a card when the round is revealed. */
export interface GridReveal {
    /** The leader's pair: [card for clue 1, card for clue 2]; null = no clues this round. */
    target: readonly [string, string] | null;
    /** A short line per card (who chose it), e.g. „1: Ива · 2: Бо“. */
    notes: Record<string, string>;
}

export interface AssociationGridConfig {
    /** Card ids in table order. */
    cards: string[];
    columns: number;
    cardWidth: number;
    /** Height / width of a card (the pictures are 240 × 336). */
    ratio: number;
    gap: number;
    /** Taps choose cards. */
    enabled: boolean;
    texts: {
        /** Under the enlarged card. */
        close: string;
    };
    /**
     * Picture per card id (asset alias); a card without one is drawn as a plain panel. Optional pictures
     * (null or not loaded = drawn): the outline of a chosen card and of a right one (shown when the round
     * is revealed), and the round token under the number 1 / 2 in both looks.
     */
    assets: { cards: Record<string, string>; chosen?: string | null; correct?: string | null; token?: string | null; tokenRight?: string | null };
}

export interface AssociationGridCommands {
    setCards: string[];
    /** The player's choice: the card for 1 and for 2 (shown with a number and an outline). */
    setPick: readonly [string | null, string | null];
    setEnabled: boolean;
    /** Show the right cards and who chose what; null = back to choosing. */
    setReveal: GridReveal | null;
    /** Open the enlarged view of a card (null closes it). */
    zoom: string | null;
}

export interface AssociationGridOutput {
    /** A card was tapped (choose / free it). */
    tap: string;
    /** The enlarged view opened (card) or closed (null). */
    zoom: string | null;
}

const DEFAULTS: AssociationGridConfig = {
    cards: [],
    columns: 3,
    cardWidth: 108,
    ratio: 1.4,
    gap: 10,
    enabled: true,
    texts: { close: 'Докосни, за да затвориш' },
    assets: { cards: {} },
};

const OUTLINE = 4;
const BADGE_R = 15;
const LENS_R = 16;
/** The line of the outline pictures runs this far inside them (parts of width / height, measured on GPT's `chosen`). */
const OUTLINE_INSET = { x: 0.014, y: 0.01 };

interface Slot {
    card: string;
    root: Container;
    picture: Sprite;
    plain: Panel;
    outline: Graphics;
    outlinePicture: Sprite;
    badge: Container;
    badgeBg: Graphics;
    badgePicture: Sprite;
    badgeText: Label;
    lens: Container;
    note: Container;
    noteBg: Graphics;
    noteText: Label;
}

/**
 * The shared table of „Съзвучия“: a grid of illustrated cards (3 × 2 on a phone).
 * - choosing: a tap sends `tap`; the chosen cards get an outline and their number (1 or 2)
 * - the magnifier in a card's corner opens it enlarged over the grid (separate from choosing); a tap closes it
 * - reveal: the right cards get a green outline with their number, the others fade, and every card says who chose it
 */
export class AssociationGrid extends Component<AssociationGridConfig, AssociationGridCommands, AssociationGridOutput> {
    private slots: Slot[] = [];
    private pick: readonly [string | null, string | null] = [null, null];
    private reveal: GridReveal | null = null;
    private zoomed: string | null = null;
    private enabled: boolean;
    private readonly table = new Container({ label: 'GridCards' });
    private readonly zoomLayer = new Container({ label: 'GridZoom' });

    constructor(settings?: Settings<AssociationGridConfig>, context?: ComponentContext) {
        super('AssociationGrid', DEFAULTS, settings, context);
        this.enabled = this.config.enabled;
        this.addChild(this.table, this.zoomLayer);
        this.onCommand('setCards', (cards) => this.configure({ cards }));
        this.onCommand('setPick', (pick) => {
            this.pick = pick;
            this.paint();
        });
        this.onCommand('setEnabled', (enabled) => {
            this.enabled = enabled;
            this.paint();
        });
        this.onCommand('setReveal', (reveal) => {
            this.reveal = reveal;
            this.paint();
        });
        this.onCommand('zoom', (card) => this.openZoom(card));
        this.render();
    }

    get cardHeight(): number {
        return Math.round(this.config.cardWidth * this.config.ratio);
    }

    get layoutWidth(): number {
        const { columns, cardWidth, gap } = this.config;
        return columns * cardWidth + (columns - 1) * gap;
    }

    get layoutHeight(): number {
        const rows = Math.max(1, Math.ceil(this.config.cards.length / this.config.columns));
        return rows * this.cardHeight + (rows - 1) * this.config.gap;
    }

    // ---------------------------------------------------------------- building

    protected render(): void {
        for (const c of this.table.removeChildren()) c.destroy({ children: true });
        this.slots = this.config.cards.map((card, i) => this.buildSlot(card, i));
        if (this.zoomed && !this.config.cards.includes(this.zoomed)) this.openZoom(null);
        this.paint();
    }

    private buildSlot(card: string, index: number): Slot {
        const { columns, cardWidth: w, gap } = this.config;
        const h = this.cardHeight;
        const theme = this.context.theme;
        const root = new Container({ label: `Card:${card}` });
        root.position.set((index % columns) * (w + gap), Math.floor(index / columns) * (h + gap));

        const plain = this.make(Panel, { width: w, height: h, background: { fill: theme.panelHover, border: theme.border, borderWidth: 1.5, radius: 12 } });
        const picture = new Sprite();
        const alias = this.config.assets.cards[card];
        const texture = alias ? this.context.assets.texture(alias) : null;
        if (texture) {
            picture.texture = texture;
            picture.width = w;
            picture.height = h;
        }
        picture.visible = Boolean(texture);
        plain.visible = !texture;

        const outline = new Graphics();
        const outlinePicture = new Sprite();
        const badgeBg = new Graphics();
        const badgePicture = new Sprite();
        badgePicture.anchor.set(0.5);
        const badgeText = this.make(Label, { size: 17, weight: '800', anchorX: 0.5, anchorY: 0.5 });
        const badge = new Container({ label: 'Badge' });
        badge.addChild(badgeBg, badgePicture, badgeText);
        badge.position.set(BADGE_R + 4, BADGE_R + 4);

        const lens = this.buildLens(card);
        lens.position.set(w - LENS_R - 4, h - LENS_R - 4);

        const noteBg = new Graphics();
        const noteText = this.make(Label, { size: 12, weight: '600', anchorX: 0.5, anchorY: 0.5, maxWidth: w - 8 });
        const note = new Container({ label: 'Note' });
        note.addChild(noteBg, noteText);

        root.addChild(plain, picture, outline, outlinePicture, badge, note, lens);
        root.eventMode = 'static';
        root.cursor = 'pointer';
        root.hitArea = new Rectangle(0, 0, w, h);
        root.on('pointertap', () => this.enabled && !this.zoomed && this.notify('tap', card));
        this.table.addChild(root);
        return { card, root, picture, plain, outline, outlinePicture, badge, badgeBg, badgePicture, badgeText, lens, note, noteBg, noteText };
    }

    /** The magnifier button: a separate touch target, so looking never chooses. */
    private buildLens(card: string): Container {
        const theme = this.context.theme;
        const lens = new Container({ label: 'Zoom' });
        const g = new Graphics()
            .circle(0, 0, LENS_R)
            .fill({ color: theme.bg, alpha: 0.78 })
            .stroke({ color: theme.text, width: 1, alpha: 0.5 })
            .circle(-2, -2, 6)
            .stroke({ color: theme.text, width: 2 })
            .moveTo(2.5, 2.5)
            .lineTo(8, 8)
            .stroke({ color: theme.text, width: 2.5, cap: 'round' });
        lens.addChild(g);
        lens.eventMode = 'static';
        lens.cursor = 'zoom-in';
        lens.hitArea = new Rectangle(-LENS_R - 6, -LENS_R - 6, (LENS_R + 6) * 2, (LENS_R + 6) * 2);
        lens.on('pointertap', (e) => {
            e.stopPropagation();
            this.openZoom(card);
        });
        return lens;
    }

    // ---------------------------------------------------------------- state → look

    private paint(): void {
        const theme = this.context.theme;
        const { cardWidth: w } = this.config;
        const h = this.cardHeight;
        const target = this.reveal?.target ?? null;
        for (const slot of this.slots) {
            const chosen = this.pick.indexOf(slot.card);
            const right = target ? target.indexOf(slot.card) : -1;
            const number = this.reveal ? right : chosen;
            const color = this.reveal ? theme.success : theme.accent;

            const assets = this.config.assets;
            const outlineTexture = this.texture(this.reveal ? assets.correct : assets.chosen);
            slot.outline.clear();
            slot.outlinePicture.visible = number !== -1 && Boolean(outlineTexture);
            if (number !== -1 && outlineTexture) this.placeOutline(slot.outlinePicture, outlineTexture, w, h);
            else if (number !== -1) slot.outline.roundRect(-OUTLINE / 2, -OUTLINE / 2, w + OUTLINE, h + OUTLINE, 13).stroke({ color, width: OUTLINE });
            slot.badge.visible = number !== -1;
            if (number !== -1) {
                const tokenTexture = this.texture(this.reveal ? assets.tokenRight : assets.token);
                slot.badgeBg.clear();
                slot.badgePicture.visible = Boolean(tokenTexture);
                if (tokenTexture) {
                    slot.badgePicture.texture = tokenTexture;
                    slot.badgePicture.setSize(BADGE_R * 2 + 6, BADGE_R * 2 + 6);
                } else slot.badgeBg.circle(0, 0, BADGE_R).fill(color).stroke({ color: theme.bg, width: 2 });
                this.tell(slot.badgeText, 'setText', String(number + 1));
                this.tell(slot.badgeText, 'setColor', tokenTexture ? 0x241a05 : this.reveal ? 0xffffff : theme.onAccent);
            }
            slot.root.alpha = this.reveal && target && right === -1 ? 0.5 : !this.reveal && !this.enabled && chosen === -1 ? 0.85 : 1;

            const note = this.reveal?.notes[slot.card] ?? '';
            slot.note.visible = Boolean(note);
            if (note) {
                this.tell(slot.noteText, 'setText', note);
                const nh = 22;
                slot.noteBg.clear().roundRect(4, h - nh - 4, w - 8, nh, 8).fill({ color: theme.bg, alpha: 0.86 });
                slot.noteText.position.set(w / 2, h - nh / 2 - 4);
            }
            slot.lens.visible = !this.reveal || !note;
        }
    }

    private texture(alias: string | null | undefined) {
        return alias ? this.context.assets.texture(alias) : null;
    }

    /** An outline picture placed so its line runs just outside the card (OUTLINE / 2 px). */
    private placeOutline(sprite: Sprite, texture: Texture, w: number, h: number): void {
        const e = OUTLINE / 2;
        const sw = (w + 2 * e) / (1 - 2 * OUTLINE_INSET.x);
        const sh = (h + 2 * e) / (1 - 2 * OUTLINE_INSET.y);
        sprite.texture = texture;
        sprite.setSize(sw, sh);
        sprite.position.set(-e - OUTLINE_INSET.x * sw, -e - OUTLINE_INSET.y * sh);
    }

    // ---------------------------------------------------------------- enlarged card

    private openZoom(card: string | null): void {
        for (const c of this.zoomLayer.removeChildren()) c.destroy({ children: true });
        this.zoomLayer.removeAllListeners();
        this.zoomLayer.eventMode = 'none';
        this.zoomLayer.hitArea = null;
        const before = this.zoomed;
        this.zoomed = card && this.config.cards.includes(card) ? card : null;
        if (before !== this.zoomed) this.notify('zoom', this.zoomed);
        if (!this.zoomed) return;

        const theme = this.context.theme;
        const W = this.layoutWidth;
        const H = this.layoutHeight;
        const dim = new Graphics().roundRect(-8, -8, W + 16, H + 16, 16).fill({ color: theme.bg, alpha: 0.92 });
        const bigH = H - 26;
        const bigW = bigH / this.config.ratio;
        const alias = this.config.assets.cards[this.zoomed];
        const texture = alias ? this.context.assets.texture(alias) : null;
        const big = texture ? new Sprite(texture) : this.make(Panel, { width: bigW, height: bigH, background: { fill: theme.panelHover, radius: 16 } });
        big.width = bigW;
        big.height = bigH;
        big.position.set((W - bigW) / 2, 0);
        const hint = this.make(Label, { texts: { text: this.config.texts.close }, size: 13, color: theme.muted, anchorX: 0.5, anchorY: 0.5 });
        hint.position.set(W / 2, H - 10);
        this.zoomLayer.addChild(dim, big, hint);
        this.zoomLayer.eventMode = 'static';
        this.zoomLayer.hitArea = new Rectangle(-8, -8, W + 16, H + 16);
        this.zoomLayer.once('pointertap', () => this.openZoom(null));
        this.zoomLayer.alpha = 0;
        tween<Container>(this.zoomLayer, { alpha: 1 }, 160, ease.outQuad);
    }
}
