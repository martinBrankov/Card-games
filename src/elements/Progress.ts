import { Container, Graphics, Text, Ticker } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import { SkinView, type SkinAsset } from './base/skin';

// ================================================================= ProgressBar

export interface ProgressBarConfig {
    width: number;
    height: number;
    /** 0…1 */
    value: number;
    /** Unknown progress: a moving stripe. */
    indeterminate: boolean;
    /** Percentage on the right. */
    showLabel: boolean;
    assets: DeepPartial<{ track: SkinAsset; fill: SkinAsset }>;
}

export interface ProgressBarCommands {
    setValue: number;
    setIndeterminate: boolean;
}

export interface ProgressBarOutput {
    /** Reached 100 %. */
    complete: void;
}

const BAR_DEFAULTS: ProgressBarConfig = { width: 260, height: 10, value: 0, indeterminate: false, showLabel: false, assets: {} };
const LABEL_W = 48;

/** Horizontal progress bar. Value changes animate smoothly. */
export class ProgressBar extends Element<ProgressBarConfig, ProgressBarCommands, ProgressBarOutput> {
    private target: number;
    private shown: number;
    private phase = 0;
    private readonly track: SkinView;
    private readonly fill: SkinView;
    private readonly clip = new Graphics();
    private readonly bar = new Container();
    private readonly labelText = new Text({ text: '' });

    constructor(settings?: Settings<ProgressBarConfig>, context?: ElementContext) {
        super('ProgressBar', BAR_DEFAULTS, settings, context);
        this.target = this.shown = clamp01(this.config.value);
        this.track = new SkinView(this.context.assets);
        this.fill = new SkinView(this.context.assets);
        this.bar.addChild(this.track, this.fill);
        this.bar.mask = this.clip;
        this.labelText.anchor.set(1, 0.5);
        this.addChild(this.clip, this.bar, this.labelText);

        this.onCommand('setValue', (v) => this.setValue(v));
        this.onCommand('setIndeterminate', (v) => this.configure({ indeterminate: v }));
        Ticker.shared.add(this.tick, this);
        this.render();
    }

    get progress(): number {
        return this.target;
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return Math.max(this.config.height, this.config.showLabel ? 18 : 0);
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    private setValue(v: number): void {
        const next = clamp01(v);
        const completed = next >= 1 && this.target < 1;
        this.target = next;
        if (completed) this.notify('complete');
    }

    private barWidth(): number {
        return this.config.showLabel ? this.config.width - LABEL_W : this.config.width;
    }

    private tick(t: Ticker): void {
        if (this.config.indeterminate) {
            this.phase = (this.phase + t.deltaMS / 1200) % 1;
            this.render();
        } else if (this.shown !== this.target) {
            const d = this.target - this.shown;
            this.shown = Math.abs(d) < 0.0005 ? this.target : this.shown + d * Math.min(1, t.deltaMS / 120);
            this.render();
        }
    }

    protected render(): void {
        const theme = this.context.theme;
        const assets = mergeConfig({ track: { fill: theme.border } as SkinAsset, fill: { fill: theme.accent } as SkinAsset }, this.config.assets);
        const { height, indeterminate, showLabel } = this.config;
        const w = this.barWidth();

        this.clip.clear().roundRect(0, 0, w, height, height / 2).fill(0xffffff);
        this.track.draw(assets.track, w, height, height / 2);
        if (indeterminate) {
            const segW = w * 0.35;
            this.fill.x = -segW + (w + segW) * this.phase;
            this.fill.visible = true;
            this.fill.draw(assets.fill, segW, height, height / 2);
        } else {
            this.fill.x = 0;
            this.fill.visible = this.shown > 0;
            if (this.fill.visible) this.fill.draw(assets.fill, Math.max(height, w * this.shown), height, height / 2);
        }

        this.labelText.visible = showLabel;
        this.labelText.style = { fontFamily: theme.mono, fontSize: 13, fill: theme.text };
        this.labelText.text = indeterminate ? '…' : `${Math.round(this.target * 100)}%`;
        this.labelText.position.set(this.config.width, height / 2);
    }
}

// ================================================================= Spinner

export interface SpinnerConfig {
    size: number;
    color: number | null;
    thickness: number | null;
    running: boolean;
}

export interface SpinnerCommands {
    start: void;
    stop: void;
}

export type SpinnerOutput = object;

const SPINNER_DEFAULTS: SpinnerConfig = { size: 40, color: null, thickness: null, running: true };

/** Rotating arc (loading). Origin = center. */
export class Spinner extends Element<SpinnerConfig, SpinnerCommands, SpinnerOutput> {
    private readonly arc = new Graphics();
    private time = 0;

    constructor(settings?: Settings<SpinnerConfig>, context?: ElementContext) {
        super('Spinner', SPINNER_DEFAULTS, settings, context);
        this.addChild(this.arc);
        this.onCommand('start', () => this.configure({ running: true }));
        this.onCommand('stop', () => this.configure({ running: false }));
        Ticker.shared.add(this.tick, this);
        this.render();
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

    private tick(ticker: Ticker): void {
        if (!this.config.running || !this.visible) return;
        this.time += ticker.deltaMS;
        this.arc.rotation = (this.time / 1000) * Math.PI * 2 + Math.sin(this.time / 400) * 0.4;
    }

    protected render(): void {
        const { size, running } = this.config;
        const theme = this.context.theme;
        const w = this.config.thickness ?? Math.max(3, size / 9);
        const r = size / 2 - w / 2;
        this.visible = running;
        this.arc
            .clear()
            .circle(0, 0, r)
            .stroke({ width: w, color: theme.border })
            .moveTo(r, 0)
            .arc(0, 0, r, 0, Math.PI * 1.4)
            .stroke({ width: w, color: this.config.color ?? theme.accent, cap: 'round' });
    }
}

function clamp01(v: number): number {
    return Math.min(1, Math.max(0, v));
}
