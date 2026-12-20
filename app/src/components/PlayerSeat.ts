import { cardTheme } from '../elements/base/cardTheme';
import { Graphics, type Texture } from 'pixi.js';
import { BetChips, type Wager } from './base/BetChips';
import { halo, Avatar, Badge, Label, Panel, TurnTimer, ease, tween, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface PlayerSeatConfig {
    texts: { name: string; status: string };
    avatarSize: number;
    showChips?: boolean;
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
        /** Round picture under the initials when there is no portrait; null = a coloured circle. */
        avatarDisc: string | null;
    };
}

export interface PlayerSeatCommands {
    /** Highlight; with `turnMs` the timer ring counts down. */
    setActive: { active: boolean; turnMs?: number };
    setCardCount: number;
    setScore: number | null;
    setStatus: string;
    wager: Wager;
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
    private readonly chips?: BetChips;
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
        this.cards = this.make(Badge, { value: c.cardCount, color: 0x33465b, size: 22, image: c.assets.countBadge });
        this.plate = this.make(Panel, { background: c.assets.namePlate, width: WIDTH, height: PLATE_HEIGHT });
        this.nameLabel = this.make(Label, { texts: { text: c.texts.name }, size: 14, weight: '600', anchorX: 0.5, anchorY: 0.5, maxWidth: WIDTH - (c.assets.namePlate ? 20 : 0) });
        this.scoreLabel = this.make(Label, { size: 13, font: 'mono', color: theme.accent, maxWidth: WIDTH - 4, anchorX: 0.5, anchorY: 0.5 });
        this.statusLabel = this.make(Label, { size: 12, weight: '700', color: theme.onAccent, anchorX: 0.5, anchorY: 0.5 });
        this.addChild(this.glow, this.avatar, this.timer, this.cards, this.plate, this.nameLabel, this.scoreLabel, this.statusBg, this.statusLabel);

        if (c.showChips) {
            this.chips = new BetChips(this.context);
            this.addChild(this.chips);
        }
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
        return this.config.avatarSize + 70;
    }

    private registerCommands(): void {
        this.onCommand('setActive', ({ active, turnMs }) => this.setActive(active, turnMs));
        this.onCommand('setCardCount', (n) => this.tell(this.cards, 'setValue', n));
        this.onCommand('wager', (bet) => this.chips?.send(bet));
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
        this.avatar.scale.set(0.94);
        tween(this.avatar.scale, { x: 1, y: 1 }, 260, ease.outBack);
    }

    protected render(): void {
        const { avatarSize, score, texts, formatScore, assets } = this.config;
        const theme = this.context.theme;
        const glow = assets.glow ?? theme.accent;
        const plated = assets.namePlate !== null;
        const cx = WIDTH / 2;
        const ay = avatarSize / 2 + 4;

        this.avatar.position.set(cx, ay);
        this.timer.position.set(cx, ay);
        this.glow.position.set(cx, ay);
        this.glow.clear();
        if (this.active) halo(this.glow, glow, -avatarSize / 2, -avatarSize / 2, avatarSize, avatarSize, avatarSize / 2, 20);
        this.cards.position.set(WIDTH - 12, 14);
        const right = cardTheme && typeof this.config.image === 'string' && this.config.image.endsWith('/avatarRight');
        this.chips?.position.set(cx + (right ? -1 : 1) * (avatarSize / 2 + 26), ay + 16);
        this.chips?.show(score ?? 0);

        // Fixed rows below the portrait keep wagers and scores clear of the picture.
        const nameY = avatarSize + 18;
        this.plate.visible = plated && !cardTheme;
        this.plate.position.set(0, nameY - PLATE_HEIGHT / 2);
        this.nameLabel.position.set(cx, nameY);
        this.tell(this.nameLabel, 'setColor', this.active ? glow : cardTheme ? 0xfffdf3 : null);
        this.scoreLabel.position.set(cx, avatarSize + 39);
        this.tell(this.scoreLabel, 'setText', score === null ? '' : formatScore(score));

        this.drawStatus(texts.status, cx, avatarSize + (score === null ? 44 : 59));
    }

    private drawStatus(text: string, x: number, y: number): void {
        this.tell(this.statusLabel, 'setText', text);
        this.statusLabel.scale.set(Math.min(1, (WIDTH - 14) / Math.max(1, this.statusLabel.layoutWidth)));
        this.statusLabel.position.set(x, y);
        this.statusLabel.visible = text.length > 0;
        this.statusBg.clear();
        if (!text) return;
        const w = Math.min(WIDTH, this.statusLabel.layoutWidth + 14);
        this.statusBg.roundRect(x - w / 2, y - 10, w, 20, 10).fill(this.context.theme.accent);
    }
}
