import { Graphics, Sprite, type Texture } from 'pixi.js';
import { Avatar, Badge, Label, Panel, TurnTimer, ease, tween, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface PlayerSeatConfig {
    texts: { name: string; status: string };
    avatarSize: number;
    image: string | Texture | null;
    cardCount: number;
    score: number | null;
    online: boolean | null;
    /** Text for the score, e.g. v => `${v} т.` */
    formatScore: (score: number) => string;
    assets: {
        /** Plate behind the name (drawn or picture); null = just the name. */
        namePlate: SkinAsset | null;
        /** Glow around the picture on turn; null = the theme's accent. */
        glow: number | null;
        /** Round picture behind the card count; null = the drawn pill. */
        countBadge: string | null;
        countColor?: number;
        ring?: string;
        dealer?: string;
        /** Round picture under the initials when there is no portrait; null = a coloured circle. */
        avatarDisc: string | null;
    };
}

export interface PlayerSeatCommands {
    /** Highlight; with `turnMs` the timer ring counts down. */
    setActive: { active: boolean; turnMs?: number };
    setCardCount: number;
    setScore: number | null;
    setDealer: boolean;
    setStatus: string;
    pauseTimer: void;
    resumeTimer: void;
}

export interface PlayerSeatOutput {
    /** The turn timer ran out. */
    expire: void;
    tap: void;
}

const DEFAULTS: PlayerSeatConfig = {
    texts: { name: '', status: '' },
    avatarSize: 56,
    image: null,
    cardCount: 0,
    score: null,
    online: null,
    formatScore: (v) => `${v} т.`,
    assets: { namePlate: null, glow: null, countBadge: null, avatarDisc: null },
};

const WIDTH = 104;
const PLATE_HEIGHT = 26;

/** A player at the table: avatar with turn-timer ring, name, card count, score, status. Origin = top-left. */
export class PlayerSeat extends Component<PlayerSeatConfig, PlayerSeatCommands, PlayerSeatOutput> {
    private active = false;
    private readonly ring = new Sprite();
    private readonly dealer: Badge;
    private readonly glow = new Graphics();
    private readonly avatar: Avatar;
    private readonly timer: TurnTimer;
    private readonly cards: Badge;
    private readonly plate: Panel;
    private readonly nameLabel: Label;
    private readonly scoreLabel: Label;
    private readonly statusBg = new Graphics();
    private readonly statusLabel: Label;

    constructor(settings?: Settings<PlayerSeatConfig>, context?: ComponentContext) {
        super('PlayerSeat', DEFAULTS, settings, context);
        const c = this.config;
        const theme = this.context.theme;
        this.avatar = this.make(Avatar, { texts: { name: c.texts.name }, size: c.avatarSize, image: c.image, disc: c.assets.avatarDisc, status: c.online === null ? null : c.online ? 'online' : 'offline' });
        this.timer = this.make(TurnTimer, { size: c.avatarSize + 14, thickness: 4, showText: false, hideTrack: true });
        this.cards = this.make(Badge, { value: c.cardCount, color: 0x33465b, size: 22, image: c.assets.countBadge, ...(c.assets.countColor != null ? { textColor: c.assets.countColor } : {}) });
        this.plate = this.make(Panel, { background: c.assets.namePlate, width: WIDTH, height: PLATE_HEIGHT });
        this.nameLabel = this.make(Label, { texts: { text: c.texts.name }, size: 14, weight: '600', anchorX: 0.5, anchorY: 0.5, maxWidth: WIDTH - (c.assets.namePlate ? 20 : 0) });
        this.scoreLabel = this.make(Label, { size: 13, font: 'mono', color: theme.accent, anchorX: 0.5 });
        this.statusLabel = this.make(Label, { size: 12, weight: '700', color: theme.onAccent, anchorX: 0.5, anchorY: 0.5 });
        const halo = c.assets.ring && this.context.assets.texture(c.assets.ring);
        if (halo) {
            this.ring.texture = halo;
            this.ring.anchor.set(0.5);
            this.glow.addChild(this.ring);
        }
        this.dealer = this.make(Badge, { image: c.assets.dealer ?? null, value: 'Д', textColor: 0x28180c, size: 20 });
        this.dealer.visible = false;
        this.onCommand('setDealer', active => { this.dealer.visible = active && !!c.assets.dealer; });
        this.addChild(this.glow, this.avatar, this.timer, this.cards, this.plate, this.nameLabel, this.scoreLabel, this.statusBg, this.statusLabel, this.dealer);

        this.listen(this.timer.output.on('expire'), () => this.notify('expire'));
        this.listen(this.avatar.output.on('tap'), () => this.notify('tap'));
        this.registerCommands();
        this.render();
    }

    get displayName(): string {
        return this.config.texts.name;
    }

    get isActive(): boolean {
        return this.active;
    }

    get cardCount(): number {
        return Number(this.cards.value);
    }

    get layoutWidth(): number {
        return WIDTH;
    }

    get layoutHeight(): number {
        return this.config.avatarSize + (this.config.assets.namePlate ? 68 : 62);
    }

    private registerCommands(): void {
        this.onCommand('setActive', ({ active, turnMs }) => this.setActive(active, turnMs));
        this.onCommand('setCardCount', (n) => this.tell(this.cards, 'setValue', n));
        this.onCommand('setScore', (score) => this.configure({ score }));
        this.onCommand('setStatus', (status) => this.configure({ texts: { status } }));
        this.onCommand('pauseTimer', () => this.tell(this.timer, 'pause'));
        this.onCommand('resumeTimer', () => this.tell(this.timer, 'resume'));
    }

    private setActive(active: boolean, turnMs?: number): void {
        this.active = active;
        if (active && turnMs) this.tell(this.timer, 'start', turnMs);
        else this.tell(this.timer, 'stop');
        this.render();
        if (!active) return;
        this.avatar.scale.set(1.12);
        tween(this.avatar.scale, { x: 1, y: 1 }, 260, ease.outBack);
    }

    protected render(): void {
        const { avatarSize, score, texts, formatScore, assets } = this.config;
        const theme = this.context.theme;
        const glow = assets.glow ?? theme.accent;
        const plated = assets.namePlate !== null;
        const cx = WIDTH / 2;
        const ay = avatarSize / 2 + 8;

        this.avatar.position.set(cx, ay);
        this.timer.position.set(cx, ay);
        this.glow.position.set(cx, ay);
        this.glow.clear();
        this.dealer.position.set(cx - avatarSize * 0.45, ay - avatarSize * 0.35);
        this.ring.visible = this.active;
        if (this.ring.parent) this.ring.setSize((avatarSize + 6) * 1.2);
        else if (this.active) this.glow.circle(0, 0, avatarSize / 2 + 12).fill({ color: glow, alpha: plated ? 0.3 : 0.18 });
        this.cards.position.set(cx + avatarSize / 2 - 2, ay - avatarSize / 2 + 4);

        // the name sits on its plate (if any), overlapping the bottom of the picture a little
        const nameY = plated ? avatarSize + 14 : avatarSize + 34;
        this.plate.visible = plated;
        this.plate.position.set(0, nameY - PLATE_HEIGHT / 2);
        this.nameLabel.position.set(cx, nameY);
        this.tell(this.nameLabel, 'setColor', this.active ? glow : null);
        this.scoreLabel.position.set(cx, plated ? avatarSize + 34 : avatarSize + 44);
        this.tell(this.scoreLabel, 'setText', score === null ? '' : formatScore(score));

        // with a name plate the status sits just above it, on the bottom of the picture
        this.drawStatus(texts.status, cx, plated ? avatarSize - 9 : ay + avatarSize / 2 + 2);
    }

    private drawStatus(text: string, x: number, y: number): void {
        this.tell(this.statusLabel, 'setText', text);
        this.statusLabel.position.set(x, y);
        this.statusLabel.visible = text.length > 0;
        this.statusBg.clear();
        if (!text) return;
        const w = this.statusLabel.layoutWidth + 14;
        this.statusBg.roundRect(x - w / 2, y - 10, w, 20, 10).fill(this.context.theme.accent);
    }
}
