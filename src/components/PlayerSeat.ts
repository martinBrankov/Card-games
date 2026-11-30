import { Graphics, type Texture } from 'pixi.js';
import { Avatar, Badge, Label, TurnTimer, ease, tween, type Settings } from '../elements';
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
}

export interface PlayerSeatCommands {
    /** Highlight; with `turnMs` the timer ring counts down. */
    setActive: { active: boolean; turnMs?: number };
    setCardCount: number;
    setScore: number | null;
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
};

const WIDTH = 104;

/** A player at the table: avatar with turn-timer ring, name, card count, score, status. Origin = top-left. */
export class PlayerSeat extends Component<PlayerSeatConfig, PlayerSeatCommands, PlayerSeatOutput> {
    private active = false;
    private readonly glow = new Graphics();
    private readonly avatar: Avatar;
    private readonly timer: TurnTimer;
    private readonly cards: Badge;
    private readonly nameLabel: Label;
    private readonly scoreLabel: Label;
    private readonly statusBg = new Graphics();
    private readonly statusLabel: Label;

    constructor(settings?: Settings<PlayerSeatConfig>, context?: ComponentContext) {
        super('PlayerSeat', DEFAULTS, settings, context);
        const c = this.config;
        const theme = this.context.theme;
        this.avatar = this.make(Avatar, { texts: { name: c.texts.name }, size: c.avatarSize, image: c.image, status: c.online === null ? null : c.online ? 'online' : 'offline' });
        this.timer = this.make(TurnTimer, { size: c.avatarSize + 14, thickness: 4, showText: false, hideTrack: true });
        this.cards = this.make(Badge, { value: c.cardCount, color: 0x33465b, size: 22 });
        this.nameLabel = this.make(Label, { texts: { text: c.texts.name }, size: 14, weight: '600', anchorX: 0.5, maxWidth: WIDTH });
        this.scoreLabel = this.make(Label, { size: 13, font: 'mono', color: theme.accent, anchorX: 0.5 });
        this.statusLabel = this.make(Label, { size: 12, weight: '700', color: theme.onAccent, anchorX: 0.5, anchorY: 0.5 });
        this.addChild(this.glow, this.avatar, this.timer, this.cards, this.nameLabel, this.scoreLabel, this.statusBg, this.statusLabel);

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
        return this.config.avatarSize + 62;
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
        const { avatarSize, score, texts, formatScore } = this.config;
        const theme = this.context.theme;
        const cx = WIDTH / 2;
        const ay = avatarSize / 2 + 8;

        this.avatar.position.set(cx, ay);
        this.timer.position.set(cx, ay);
        this.glow.position.set(cx, ay);
        this.glow.clear();
        if (this.active) this.glow.circle(0, 0, avatarSize / 2 + 12).fill({ color: theme.accent, alpha: 0.18 });
        this.cards.position.set(cx + avatarSize / 2 - 2, ay - avatarSize / 2 + 4);

        this.nameLabel.position.set(cx, avatarSize + 26);
        this.tell(this.nameLabel, 'setColor', this.active ? theme.accent : null);
        this.scoreLabel.position.set(cx, avatarSize + 44);
        this.tell(this.scoreLabel, 'setText', score === null ? '' : formatScore(score));

        this.drawStatus(texts.status, cx, ay + avatarSize / 2 + 2);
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
