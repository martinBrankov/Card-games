import { Container, Graphics, Text, Ticker } from 'pixi.js';
import { theme } from './theme';

export interface ProgressBarOptions {
    /** Default 260. */
    width?: number;
    /** Default 10. */
    height?: number;
    /** 0…1. */
    value?: number;
    color?: number;
    /** Percentage text on the right. Default false. */
    showLabel?: boolean;
    /** Unknown progress: a moving stripe. */
    indeterminate?: boolean;
}

/** Horizontal progress bar. Value changes animate smoothly. */
export class ProgressBar extends Container {
    private target: number;
    private shown: number;
    private _indeterminate: boolean;
    private phase = 0;
    private readonly w: number;
    private readonly h: number;
    private readonly barW: number;
    private readonly color: number;
    private readonly g = new Graphics();
    private readonly maskG = new Graphics();
    private readonly labelText: Text | null;

    constructor(options: ProgressBarOptions = {}) {
        super({ label: 'ProgressBar' });
        this.w = options.width ?? 260;
        this.h = options.height ?? 10;
        this.color = options.color ?? theme.accent;
        this.target = this.shown = clamp01(options.value ?? 0);
        this._indeterminate = options.indeterminate ?? false;

        this.labelText = options.showLabel
            ? new Text({ text: '', style: { fontFamily: theme.mono, fontSize: 13, fill: theme.text } })
            : null;
        this.barW = this.labelText ? this.w - 48 : this.w;
        if (this.labelText) {
            this.labelText.anchor.set(1, 0.5);
            this.labelText.position.set(this.w, this.h / 2);
            this.addChild(this.labelText);
        }
        this.maskG.roundRect(0, 0, this.barW, this.h, this.h / 2).fill(0xffffff);
        this.g.mask = this.maskG;
        this.addChild(this.maskG, this.g);

        Ticker.shared.add(this.tick, this);
        this.draw();
    }

    get layoutWidth(): number {
        return this.w;
    }

    get layoutHeight(): number {
        return Math.max(this.h, this.labelText ? 18 : 0);
    }

    get value(): number {
        return this.target;
    }

    set value(v: number) {
        this.target = clamp01(v);
    }

    get indeterminate(): boolean {
        return this._indeterminate;
    }

    set indeterminate(v: boolean) {
        this._indeterminate = v;
        this.draw();
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    private tick(t: Ticker): void {
        if (this._indeterminate) {
            this.phase = (this.phase + t.deltaMS / 1200) % 1;
            this.draw();
        } else if (Math.abs(this.target - this.shown) > 0.0005) {
            this.shown += (this.target - this.shown) * Math.min(1, t.deltaMS / 120);
            this.draw();
        } else if (this.shown !== this.target) {
            this.shown = this.target;
            this.draw();
        }
    }

    private draw(): void {
        const g = this.g.clear();
        g.rect(0, 0, this.barW, this.h).fill(theme.border);
        if (this._indeterminate) {
            const segW = this.barW * 0.35;
            const x = -segW + (this.barW + segW) * this.phase;
            g.roundRect(x, 0, segW, this.h, this.h / 2).fill(this.color);
        } else if (this.shown > 0) {
            g.roundRect(0, 0, Math.max(this.h, this.barW * this.shown), this.h, this.h / 2).fill(this.color);
        }
        if (this.labelText) this.labelText.text = this._indeterminate ? '…' : `${Math.round(this.target * 100)}%`;
    }
}

export interface SpinnerOptions {
    /** Diameter. Default 40. */
    size?: number;
    color?: number;
    /** Line width. Default size / 9. */
    thickness?: number;
}

/** Rotating arc. Origin = center. */
export class Spinner extends Container {
    private readonly arc = new Graphics();
    private t = 0;
    readonly size: number;

    constructor(options: SpinnerOptions = {}) {
        super({ label: 'Spinner' });
        this.size = options.size ?? 40;
        const r = this.size / 2;
        const w = options.thickness ?? Math.max(3, this.size / 9);
        const color = options.color ?? theme.accent;
        this.arc
            .circle(0, 0, r - w / 2)
            .stroke({ width: w, color: theme.border })
            .moveTo(r - w / 2, 0)
            .arc(0, 0, r - w / 2, 0, Math.PI * 1.4)
            .stroke({ width: w, color, cap: 'round' });
        this.addChild(this.arc);
        Ticker.shared.add(this.tick, this);
    }

    get layoutWidth(): number {
        return this.size;
    }

    get layoutHeight(): number {
        return this.size;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    private tick(ticker: Ticker): void {
        if (!this.visible) return;
        this.t += ticker.deltaMS;
        // constant spin + a little ease-in-out "breathing"
        this.arc.rotation = (this.t / 1000) * Math.PI * 2 + Math.sin(this.t / 400) * 0.4;
    }
}

function clamp01(v: number): number {
    return Math.min(1, Math.max(0, v));
}
