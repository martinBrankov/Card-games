import { Container, Graphics, Text, Ticker } from 'pixi.js';
import { theme } from '../theme';

export interface TurnTimerOptions {
    /** Diameter. Default 64. */
    size?: number;
    /** Ring width. Default 6. */
    thickness?: number;
    /** Seconds in the middle. Default true. */
    showText?: boolean;
    /** Fraction left when it turns yellow. Default 0.4. */
    warnAt?: number;
    /** Fraction left when it turns red and pulses. Default 0.2. */
    dangerAt?: number;
    /** Hide the grey background ring (e.g. around an avatar). Default false. */
    hideTrack?: boolean;
    onExpire?: (timer: TurnTimer) => void;
}

const GREEN = 0x3fb950;
const YELLOW = 0xf5b642;
const RED = 0xf85149;

/** Circular countdown for a player's turn. Origin = center. */
export class TurnTimer extends Container {
    onExpire?: (timer: TurnTimer) => void;

    readonly size: number;
    private readonly thickness: number;
    private readonly warnAt: number;
    private readonly dangerAt: number;
    private readonly hideTrack: boolean;
    private readonly ring = new Graphics();
    private readonly text: Text | null;
    private duration = 0;
    private left = 0;
    private _running = false;
    private pulse = 0;

    constructor(options: TurnTimerOptions = {}) {
        super({ label: 'TurnTimer' });
        this.size = options.size ?? 64;
        this.thickness = options.thickness ?? 6;
        this.warnAt = options.warnAt ?? 0.4;
        this.dangerAt = options.dangerAt ?? 0.2;
        this.hideTrack = options.hideTrack ?? false;
        this.onExpire = options.onExpire;

        this.text =
            options.showText ?? true
                ? new Text({ text: '', style: { fontFamily: theme.font, fontWeight: '700', fontSize: Math.round(this.size * 0.34), fill: theme.text } })
                : null;
        this.addChild(this.ring);
        if (this.text) {
            this.text.anchor.set(0.5);
            this.addChild(this.text);
        }
        Ticker.shared.add(this.tick, this);
        this.draw();
    }

    get layoutWidth(): number {
        return this.size;
    }

    get layoutHeight(): number {
        return this.size;
    }

    get running(): boolean {
        return this._running;
    }

    /** Milliseconds left. */
    get remaining(): number {
        return this.left;
    }

    start(ms: number): void {
        this.duration = Math.max(1, ms);
        this.left = this.duration;
        this._running = true;
        this.visible = true;
        this.draw();
    }

    stop(): void {
        this._running = false;
        this.left = 0;
        this.duration = 0;
        this.scale.set(1);
        this.draw();
    }

    pause(): void {
        this._running = false;
    }

    resume(): void {
        if (this.left > 0) this._running = true;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    private tick(t: Ticker): void {
        if (!this._running) return;
        this.left = Math.max(0, this.left - t.deltaMS);
        const frac = this.left / this.duration;
        if (frac <= this.dangerAt) {
            this.pulse += t.deltaMS;
            this.scale.set(1 + Math.sin(this.pulse / 90) * 0.04);
        }
        this.draw();
        if (this.left <= 0) {
            this._running = false;
            this.scale.set(1);
            this.onExpire?.(this);
        }
    }

    private draw(): void {
        const r = this.size / 2 - this.thickness / 2;
        const frac = this.duration > 0 ? this.left / this.duration : 0;
        const color = frac <= this.dangerAt ? RED : frac <= this.warnAt ? YELLOW : GREEN;
        const g = this.ring.clear();
        if (!this.hideTrack) g.circle(0, 0, r).stroke({ width: this.thickness, color: theme.border });
        if (frac > 0) {
            const start = -Math.PI / 2;
            g.moveTo(Math.cos(start) * r, Math.sin(start) * r)
                .arc(0, 0, r, start, start + Math.PI * 2 * frac)
                .stroke({ width: this.thickness, color, cap: 'round' });
        }
        if (this.text) {
            this.text.text = this.duration > 0 ? String(Math.ceil(this.left / 1000)) : '';
            this.text.style.fill = frac <= this.dangerAt && frac > 0 ? RED : theme.text;
        }
    }
}
