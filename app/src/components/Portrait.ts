import { Container, Graphics } from 'pixi.js';
import { PlayingCard, halo, Avatar, Label, Panel, ease, tween, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** `topRight` / `topLeft`: over the picture; a wide bubble leans that way (a player at the edge of the screen). */
export type BubbleSide = 'top' | 'topLeft' | 'topRight' | 'bottom' | 'left' | 'right';

export interface PortraitConfig {
    /** Diameter of the picture. */
    size: number;
    /** Framed portrait picture (asset alias); initials until it loads. */
    image: string | null;
    cardBack: string | null;
    backWidth: number;
    /** Compact fan above the avatar on spectator tables. */
    fanBacks?: boolean;
    texts: { name: string };
    showLabel: boolean;
    labelWidth: number;
    labelHeight: number;
    /** Where speech bubbles appear. */
    bubbleSide: BubbleSide;
    font: FontKind;
    textColor: number;
    assets: {
        label: SkinAsset;
        bubble: SkinAsset;
        /** Ring around the picture on this player's turn. */
        glow: number;
    };
}

export interface PortraitCommands {
    setBacks: number;
    setName: string;
    /** Fixed speech center relative to the avatar, including while resizing. */
    setBubbleCenter: { x: number; y: number };
    /** Whose turn it is. */
    setActive: boolean;
    /** The time left, over the picture with a ring round it (`Avatar`); null takes it away. */
    setClock: { left: number; total: number } | null;
    /** A short speech bubble (“Пас”, “♥”, “Терца”) that hides itself. */
    say: { text: string; ms?: number };
    dismissSpeech: void;
    /** A small round mark at the top right (e.g. the dealer); null hides it. */
    setMark: string | null;
}

export type PortraitOutput = object;

const DEFAULTS: PortraitConfig = {
    size: 80,
    image: null,
    cardBack: null,
    backWidth: 40,
    texts: { name: '' },
    showLabel: true,
    labelWidth: 110,
    labelHeight: 30,
    bubbleSide: 'top',
    font: 'serif',
    textColor: 0xf3e6c4,
    assets: {
        label: { fill: 0x10241a, border: 0xc9a24b, borderWidth: 2, radius: 15 },
        bubble: { fill: 0xfaf3e0, border: 0xc9a24b, borderWidth: 2, radius: 12, shadow: true },
        glow: 0xffd36a,
    },
};

const BUBBLE_MS = 1700;
const GLOW_PULSE_MS = 700;

/** A player at the table: framed picture, name plate, turn glow, speech bubbles. Origin = center of the picture. */
export class Portrait extends Component<PortraitConfig, PortraitCommands, PortraitOutput> {
    private readonly glow = new Graphics();
    private readonly avatar: Avatar;
    private readonly plate: Panel;
    private readonly nameLabel: Label;
    private bubbleCenter: { x: number; y: number } | null = null;
    private readonly bubble = new Container();
    private readonly bubbleBg: Panel;
    private readonly bubbleText: Label;
    private readonly mark = new Container();
    private readonly markBg = new Graphics();
    private readonly markText: Label;
    private active = false;
    private bubbleTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(settings?: Settings<PortraitConfig>, context?: ComponentContext) {
        super('Portrait', DEFAULTS, settings, context);
        const { font, textColor } = this.config;
        this.avatar = this.make(Avatar, { size: this.config.size, image: this.config.image, texts: { name: this.config.texts.name } });
        this.plate = this.make(Panel, { control: (!!this.uiLook.glass?.cardTable), background: this.config.assets.label, width: this.config.labelWidth, height: this.config.labelHeight });
        this.nameLabel = this.make(Label, { size: 15, weight: '700', font, color: (!!this.uiLook.glass?.cardTable) ? this.frost.ink : textColor, anchorX: 0.5, anchorY: 0.5 });
        this.bubbleBg = this.make(Panel, { background: this.config.assets.bubble, width: 80, height: 34 });
        this.bubbleText = this.make(Label, { size: 16, weight: '800', font, color: 0x2a1a0a, anchorX: 0.5, anchorY: 0.5 });
        this.markText = this.make(Label, { size: 12, weight: '800', font, color: 0x2a1a0a, anchorX: 0.5, anchorY: 0.5 });
        this.bubble.addChild(this.bubbleBg, this.bubbleText);
        this.mark.addChild(this.markBg, this.markText);
        this.bubble.visible = false;
        this.mark.visible = false;
        const backs = new Container({ eventMode: 'none' });
        this.addChild(backs);
        this.onCommand('setBacks', count => {
            if (!this.config.cardBack || backs.children.length === count) return;
            for (const card of backs.removeChildren()) card.destroy({ children: true });
            const w = this.config.backWidth;
            const step = Math.min(w * 0.28, this.config.size * (this.config.size < 60 ? 0.39 : 0.54) / Math.max(1, count - 1));
            for (let i = 0; i < count; i++) {
                const card = this.make(PlayingCard, { width: w, faceUp: false, interactive: false, assets: { back: this.config.cardBack } });
                const offset = i - (count - 1) / 2;
                if (this.config.fanBacks) {
                    const t = offset / Math.max(2, (count - 1) / 2);
                    card.position.set(t * w * .6, -this.config.size / 2 - w * .13 + t * t * 3);
                    card.rotation = t * .32;
                } else {
                    card.position.set(offset * step, -this.config.size * 0.37 + Math.abs(offset) * 0.65);
                    card.rotation = offset * 0.018;
                }
                backs.addChild(card);
            }
        });
        this.addChild(this.glow, this.avatar, this.plate, this.nameLabel, this.mark, this.bubble);
        this.eventMode = 'none';

        this.onCommand('setName', (name) => this.configure({ texts: { name } }));
        this.onCommand('setActive', (active) => this.setActive(active));
        this.onCommand('setClock', (clock) => this.tell(this.avatar, 'setClock', clock));
        this.onCommand('setBubbleCenter', (center) => {
            this.bubbleCenter = center;
            this.bubble.position.copyFrom(center);
        });
        this.onCommand('say', ({ text, ms }) => this.say(text, ms ?? BUBBLE_MS));
        this.onCommand('dismissSpeech', () => {
            if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
            if (this.bubble.visible) this.hideBubble();
        });
        this.onCommand('setMark', (mark) => this.setMark(mark));
        this.render();
    }

    get layoutWidth(): number {
        return Math.max(this.config.size, this.config.showLabel ? this.config.labelWidth : 0);
    }

    get layoutHeight(): number {
        return this.config.size + (this.config.showLabel ? this.config.labelHeight * 0.6 : 0);
    }

    // ---------------------------------------------------------------- turn glow

    private setActive(active: boolean): void {
        if (this.active === active) return;
        this.active = active;
        this.drawGlow();
        if (active) this.pulse();
    }

    private drawGlow(): void {
        const r = this.config.size / 2;
        this.glow.clear();
        if (!this.active) return;
        const color = this.config.assets.glow;
        halo(this.glow, color, -r, -r, r * 2, r * 2, r, 21);
    }

    private pulse(): void {
        if (!this.active || this.destroyed) return;
        this.glow.alpha = 1;
        void tween(this.glow, { alpha: 0.45 }, GLOW_PULSE_MS, ease.inOutQuad).done.then(() => {
            if (!this.active || this.destroyed) return;
            void tween(this.glow, { alpha: 1 }, GLOW_PULSE_MS, ease.inOutQuad).done.then(() => this.pulse());
        });
    }

    // ---------------------------------------------------------------- speech bubble

    private say(text: string, ms: number): void {
        if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
        this.tell(this.bubbleText, 'setText', text);
        const width = Math.max(52, this.bubbleText.width + 26);
        const height = 34;
        this.tell(this.bubbleBg, 'setSize', { width, height });
        this.bubbleBg.position.set(-width / 2, -height / 2);
        this.bubble.position.copyFrom(this.bubbleCenter ?? this.bubbleSpot(width, height));
        this.bubble.visible = true;
        this.bubble.alpha = 0;
        this.bubble.scale.set(0.7);
        void tween(this.bubble, { alpha: 1 }, 140);
        void tween(this.bubble.scale, { x: 1, y: 1 }, 220, ease.outBack);
        this.bubbleTimer = setTimeout(() => this.hideBubble(), ms);
    }

    private hideBubble(): void {
        this.bubbleTimer = null;
        if (this.destroyed) return;
        void tween(this.bubble, { alpha: 0 }, 180).done.then(() => {
            if (!this.destroyed && !this.bubbleTimer) this.bubble.visible = false;
        });
    }

    private bubbleSpot(width: number, height: number): { x: number; y: number } {
        const r = this.config.size / 2;
        switch (this.config.bubbleSide) {
            case 'bottom':
                return { x: 0, y: r + height / 2 + (this.config.showLabel ? this.config.labelHeight + 9 : 6) };
            case 'left':
                return { x: -r - width / 2 - 8, y: -r * 0.3 };
            case 'right':
                return { x: r + width / 2 + 8, y: -r * 0.3 };
            case 'topLeft':
            case 'topRight': {
                const lean = Math.max(0, width / 2 - r - 10);
                return { x: this.config.bubbleSide === 'topRight' ? lean : -lean, y: -r - height / 2 - 6 };
            }
            default:
                return { x: 0, y: -r - height / 2 - 6 };
        }
    }

    // ---------------------------------------------------------------- mark

    private setMark(mark: string | null): void {
        this.mark.visible = mark !== null;
        if (mark === null) return;
        this.tell(this.markText, 'setText', mark);
        const r = this.config.size / 2;
        const d = (r + 15) / Math.SQRT2;
        this.mark.position.set(d, -d);
        this.markBg.clear().circle(0, 0, 13).fill(0xf3d27a).stroke({ width: 2, color: 0x7a5418 });
    }

    // ---------------------------------------------------------------- layout

    protected render(): void {
        const { size, showLabel, labelWidth, labelHeight, texts } = this.config;
        this.tell(this.avatar, 'setName', texts.name);
        this.plate.visible = showLabel && !this.uiLook.table;
        this.nameLabel.visible = showLabel;
        const plateY = size / 2 + ((!!this.uiLook.glass?.cardTable) ? -3 : 3);
        this.tell(this.plate, 'setSize', { width: labelWidth, height: labelHeight });
        this.plate.position.set(-labelWidth / 2, plateY);
        this.tell(this.nameLabel, 'setText', texts.name);
        this.nameLabel.scale.set(Math.min(1, (labelWidth - 12) / Math.max(1, this.nameLabel.layoutWidth)));
        this.nameLabel.position.set(0, plateY + labelHeight / 2);
        this.drawGlow();
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        if (this.bubbleTimer) clearTimeout(this.bubbleTimer);
        this.bubbleTimer = null;
        super.destroy(options);
    }
}
