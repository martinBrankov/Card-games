import { Container, Graphics } from 'pixi.js';
import { Label, PlayingCard, type CardData, type PlayingCardAssets, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

interface HistoryConfig {
    texts: { title: string; empty: string; total: string; points: string };
    assets: Partial<PlayingCardAssets>;
}
interface HistoryCommands {
    setSize: { width: number; height: number };
    add: { cards: CardData[]; points: number };
    open: void;
    reset: void;
}

const DEFAULTS: HistoryConfig = { texts: { title: '', empty: '', total: '', points: '' }, assets: {} };

/** Read-only view of the pairs won during this deal. */
export class TrickHistory extends Component<HistoryConfig, HistoryCommands> {
    private readonly pairs: HistoryCommands['add'][] = [];
    private screen = { width: 390, height: 640 };
    private readonly shade = new Graphics();
    private readonly panel = new Graphics();
    private readonly content = new Container();
    private readonly closeIcon = new Graphics();

    constructor(settings?: Settings<HistoryConfig>, context?: ComponentContext) {
        super('TrickHistory', DEFAULTS, settings, context);
        this.visible = false;
        this.addChild(this.shade, this.panel, this.content, this.closeIcon);
        this.content.eventMode = 'none';
        this.panel.eventMode = 'static';
        for (const target of [this.shade, this.closeIcon]) {
            target.eventMode = 'static';
            target.cursor = 'pointer';
            target.on('pointertap', () => { this.visible = false; });
        }
        this.closeIcon.circle(0, 0, 22).fill({ alpha: 0 }).circle(0, 0, 16).stroke({ color: this.context.theme.accent, width: 1 })
            .moveTo(-6, -6).lineTo(6, 6).moveTo(-6, 6).lineTo(6, -6).stroke({ color: this.context.theme.text, width: 2 });
        this.onCommand('setSize', (size) => { this.screen = size; this.render(); });
        this.onCommand('add', (pair) => { this.pairs.push(pair); this.render(); });
        this.onCommand('open', () => { this.visible = true; this.render(); });
        this.onCommand('reset', () => {
            this.visible = false;
            this.pairs.length = 0;
            this.clearContent();
        });
    }

    private clearContent(): void {
        for (const child of this.content.removeChildren()) child.destroy({ children: true });
    }

    protected render(): void {
        if (!this.visible) return;
        this.clearContent();
        const { width, height } = this.screen;
        const { texts, assets } = this.config;
        const { accent, panel, text } = this.context.theme;
        const count = this.pairs.length;
        const cols = Math.min(Math.max(1, count), width > height ? 4 : 2);
        const rows = Math.max(1, Math.ceil(count / cols));
        const w = Math.min(width - 24, Math.max(330, cols * 174 + 24));
        const cell = (w - 24) / cols;
        const cardW = Math.floor(Math.min(76, (cell - 14) / 2, ((height - 110) / rows - 26) / PlayingCard.RATIO));
        const cardH = cardW * PlayingCard.RATIO;
        const h = 86 + rows * (cardH + 26);
        const x = (width - w) / 2;
        const y = (height - h) / 2;
        this.shade.clear().rect(0, 0, width, height).fill({ color: 0, alpha: 0.68 });
        this.panel.clear().roundRect(x, y, w, h, 22).fill(panel).stroke({ color: accent, width: 1.5 });
        this.closeIcon.position.set(x + w - 29, y + 29);
        const label = (value: string, cx: number, cy: number, size: number, title = false) => {
            const item = this.make(Label, { texts: { text: value }, size, weight: '600', font: title ? 'serif' : 'ui',
                color: title ? text : accent, anchorX: 0.5, anchorY: 0.5 });
            item.position.set(cx, cy);
            this.content.addChild(item);
        };
        label(texts.title, width / 2, y + 27, 21, true);
        if (!count) return label(texts.empty, width / 2, height / 2 + 14, 16);
        const total = this.pairs.reduce((sum, pair) => sum + pair.points, 0);
        label(`${texts.total} · ${total} ${texts.points}`, width / 2, y + 53, 15);
        this.pairs.forEach((pair, i) => {
            const row = Math.floor(i / cols);
            const inRow = Math.min(cols, count - row * cols);
            const cx = width / 2 + (i % cols - (inRow - 1) / 2) * cell;
            const top = y + 74 + row * (cardH + 26);
            pair.cards.forEach((card, j) => {
                const face = this.make(PlayingCard, { card, width: cardW, assets, faceUp: true, interactive: false });
                face.position.set(cx + (j - 0.5) * (cardW + 4), top + cardH / 2);
                this.content.addChild(face);
            });
            label(`№${i + 1} · ${pair.points} ${texts.points}`, cx, top + cardH + 11, 13);
        });
    }
}
