import { Container, Graphics, Text } from 'pixi.js';
import { Avatar } from '../Avatar';
import { Badge } from '../Badge';
import { theme } from '../theme';
import { TurnTimer } from './TurnTimer';
import { ease, tween } from '../../utils/tween';

export interface PlayerSeatOptions {
    name: string;
    /** Default 56. */
    avatarSize?: number;
    image?: string;
    cardCount?: number;
    score?: number | null;
    /** Short status under the name: "Пас", "Мисли…", "Белот!". */
    status?: string;
    online?: boolean;
    onExpire?: (seat: PlayerSeat) => void;
}

const WIDTH = 104;

/**
 * A player at the table: avatar with a turn-timer ring, name, card count, score and status.
 * Origin = top-left; the avatar is centered horizontally.
 */
export class PlayerSeat extends Container {
    onExpire?: (seat: PlayerSeat) => void;

    readonly avatar: Avatar;
    readonly timer: TurnTimer;
    private readonly glow = new Graphics();
    private readonly nameText: Text;
    private readonly scoreText: Text;
    private readonly statusBg = new Graphics();
    private readonly statusText: Text;
    private readonly cards: Badge;
    private _active = false;
    private readonly avatarSize: number;

    constructor(options: PlayerSeatOptions) {
        super({ label: `Seat:${options.name}` });
        this.avatarSize = options.avatarSize ?? 56;
        this.onExpire = options.onExpire;
        const cx = WIDTH / 2;
        const ay = this.avatarSize / 2 + 8;

        this.avatar = new Avatar({ name: options.name, size: this.avatarSize, image: options.image, status: options.online === undefined ? null : options.online ? 'online' : 'offline' });
        this.avatar.position.set(cx, ay);
        this.timer = new TurnTimer({ size: this.avatarSize + 14, thickness: 4, showText: false, hideTrack: true, onExpire: () => this.onExpire?.(this) });
        this.timer.position.set(cx, ay);
        this.glow.position.set(cx, ay);

        this.cards = new Badge({ value: options.cardCount ?? 0, color: 0x33465b, size: 22 });
        this.cards.position.set(cx + this.avatarSize / 2 - 2, ay - this.avatarSize / 2 + 4);

        this.nameText = new Text({ text: options.name, style: { fontFamily: theme.font, fontSize: 14, fontWeight: '600', fill: theme.text } });
        this.nameText.anchor.set(0.5, 0);
        this.nameText.position.set(cx, this.avatarSize + 26);
        while (this.nameText.width > WIDTH && this.nameText.text.length > 2) this.nameText.text = this.nameText.text.slice(0, -2) + '…';

        this.scoreText = new Text({ text: '', style: { fontFamily: theme.mono, fontSize: 13, fill: theme.accent } });
        this.scoreText.anchor.set(0.5, 0);
        this.scoreText.position.set(cx, this.avatarSize + 44);

        this.statusText = new Text({ text: '', style: { fontFamily: theme.font, fontSize: 12, fontWeight: '700', fill: theme.onAccent } });
        this.statusText.anchor.set(0.5);
        this.statusBg.position.set(cx, ay + this.avatarSize / 2 + 2);
        this.statusText.position.set(cx, ay + this.avatarSize / 2 + 2);

        this.addChild(this.glow, this.avatar, this.timer, this.cards, this.nameText, this.scoreText, this.statusBg, this.statusText);
        this.score = options.score ?? null;
        this.status = options.status ?? '';
        this.draw();
    }

    get layoutWidth(): number {
        return WIDTH;
    }

    get layoutHeight(): number {
        return this.avatarSize + 62;
    }

    get active(): boolean {
        return this._active;
    }

    /** Highlight the seat; with `turnMs` the timer ring starts counting down. */
    setActive(active: boolean, turnMs?: number): void {
        this._active = active;
        if (active && turnMs) this.timer.start(turnMs);
        else this.timer.stop();
        this.draw();
        if (active) {
            this.avatar.scale.set(1.12);
            tween(this.avatar.scale, { x: 1, y: 1 }, 260, ease.outBack);
        }
    }

    get cardCount(): number {
        return Number(this.cards.value);
    }

    set cardCount(n: number) {
        this.cards.value = n;
    }

    set score(v: number | null) {
        this.scoreText.text = v === null ? '' : `${v} т.`;
    }

    set status(text: string) {
        this.statusText.text = text;
        this.statusText.visible = !!text;
        this.statusBg.clear();
        if (text) {
            const w = this.statusText.width + 14;
            this.statusBg.roundRect(-w / 2, -10, w, 20, 10).fill(theme.accent);
        }
    }

    private draw(): void {
        this.glow.clear();
        if (this._active) {
            this.glow.circle(0, 0, this.avatarSize / 2 + 12).fill({ color: theme.accent, alpha: 0.18 });
        }
        this.nameText.style.fill = this._active ? theme.accent : theme.text;
    }
}
