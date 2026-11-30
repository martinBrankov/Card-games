import { Container, Graphics, Text, Ticker } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';

export interface TurnTimerConfig {
    /** Diameter. */
    size: number;
    thickness: number;
    /** Seconds in the middle. */
    showText: boolean;
    /** Fraction left when it turns yellow / red. */
    warnAt: number;
    dangerAt: number;
    /** No grey background ring (e.g. drawn around an avatar). */
    hideTrack: boolean;
    colors: { ok: number; warn: number; danger: number };
}

export interface TurnTimerCommands {
    start: number;
    stop: void;
    pause: void;
    resume: void;
}

export interface TurnTimerOutput {
    /** Every whole second: seconds left. */
    tick: number;
    expire: void;
}

const DEFAULTS: TurnTimerConfig = {
    size: 64,
    thickness: 6,
    showText: true,
    warnAt: 0.4,
    dangerAt: 0.2,
    hideTrack: false,
    colors: { ok: 0x3fb950, warn: 0xf5b642, danger: 0xf85149 },
};

/** Circular countdown for a turn. Turns yellow then red, pulses at the end. Origin = center. */
export class TurnTimer extends Element<TurnTimerConfig, TurnTimerCommands, TurnTimerOutput> {
    private readonly ring = new Graphics();
    private readonly text = new Text({ text: '' });
    private duration = 0;
    private left = 0;
    private running = false;
    private pulse = 0;
    private lastSecond = -1;

    constructor(settings?: Settings<TurnTimerConfig>, context?: ElementContext) {
        super('TurnTimer', DEFAULTS, settings, context);
        this.text.anchor.set(0.5);
        this.text.style = { fontFamily: this.context.theme.font, fontWeight: '700', fontSize: Math.round(this.config.size * 0.34), fill: this.context.theme.text };
        this.addChild(this.ring, this.text);
        this.onCommand('start', (ms) => this.start(ms));
        this.onCommand('stop', () => this.stop());
        this.onCommand('pause', () => (this.running = false));
        this.onCommand('resume', () => (this.running = this.left > 0));
        Ticker.shared.add(this.tick, this);
        this.render();
    }

    get isRunning(): boolean {
        return this.running;
    }

    get remaining(): number {
        return this.left;
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    private start(ms: number): void {
        this.duration = Math.max(1, ms);
        this.left = this.duration;
        this.running = true;
        this.lastSecond = -1;
        this.render();
    }

    private stop(): void {
        this.running = false;
        this.left = this.duration = 0;
        this.scale.set(1);
        this.render();
    }

    private fraction(): number {
        return this.duration > 0 ? this.left / this.duration : 0;
    }

    private tick(t: Ticker): void {
        if (!this.running) return;
        this.left = Math.max(0, this.left - t.deltaMS);
        if (this.fraction() <= this.config.dangerAt) {
            this.pulse += t.deltaMS;
            this.scale.set(1 + Math.sin(this.pulse / 90) * 0.04);
        }
        this.render();
        this.reportSecond();
        if (this.left <= 0) {
            this.running = false;
            this.scale.set(1);
            this.notify('expire');
        }
    }

    private reportSecond(): void {
        const s = Math.ceil(this.left / 1000);
        if (s === this.lastSecond) return;
        this.lastSecond = s;
        this.notify('tick', s);
    }

    private color(frac: number): number {
        const { colors, warnAt, dangerAt } = this.config;
        return frac <= dangerAt ? colors.danger : frac <= warnAt ? colors.warn : colors.ok;
    }

    protected render(): void {
        const { size, thickness, hideTrack, showText, dangerAt } = this.config;
        const r = size / 2 - thickness / 2;
        const frac = this.fraction();
        const g = this.ring.clear();
        if (!hideTrack) g.circle(0, 0, r).stroke({ width: thickness, color: this.context.theme.border });
        if (frac > 0) {
            const start = -Math.PI / 2;
            g.moveTo(Math.cos(start) * r, Math.sin(start) * r)
                .arc(0, 0, r, start, start + Math.PI * 2 * frac)
                .stroke({ width: thickness, color: this.color(frac), cap: 'round' });
        }
        this.text.visible = showText;
        const fill = frac > 0 && frac <= dangerAt ? this.config.colors.danger : this.context.theme.text;
        if (this.text.style.fill !== fill) this.text.style.fill = fill;
        if (this.text.style.fontSize !== Math.round(size * 0.34)) this.text.style.fontSize = Math.round(size * 0.34);
        this.text.text = this.duration > 0 ? String(Math.ceil(this.left / 1000)) : '';
    }
}
