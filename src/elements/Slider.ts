import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import type { Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import { SkinView, type SkinAsset, type StateLook, type StateLooks } from './base/skin';
import type { ControlState, Theme } from './base/theme';

export interface SliderAssets {
    track: SkinAsset;
    fill: SkinAsset;
    /** Thumb per state; `content` = ring color. */
    thumb: StateLooks<ControlState>;
}

export interface SliderConfig extends ControlConfig {
    /** Total width incl. the value text. */
    width: number;
    min: number;
    max: number;
    value: number;
    /** 0 = continuous, otherwise the value snaps to min + n·step. */
    step: number;
    /** Dots for every step (≤ 40 steps). */
    showTicks: boolean;
    /** Value text on the right. */
    showValue: boolean;
    /** Text for a value (e.g. v => `${v} лв`). null = number with the step's decimals. */
    format: ((value: number) => string) | null;
    assets: DeepPartial<SliderAssets>;
}

export interface SliderCommands extends ControlCommands {
    setValue: number;
}

export interface SliderOutput extends ControlOutput {
    /** While dragging. */
    change: number;
    /** Finger / mouse released. */
    changeEnd: number;
}

const DEFAULTS: SliderConfig = {
    disabled: false,
    width: 260,
    min: 0,
    max: 100,
    value: 0,
    step: 0,
    showTicks: true,
    showValue: true,
    format: null,
    assets: {},
};

const HEIGHT = 44;
const TRACK_H = 6;
const THUMB_R = 12;
const VALUE_W = 56;

function themeAssets(theme: Theme): SliderAssets {
    const thumb = (ring: number, extra: Partial<StateLook> = {}): StateLook => ({ background: { fill: 0xffffff, shadow: true }, content: ring, ...extra });
    return {
        track: { fill: theme.border },
        fill: { fill: theme.accent },
        thumb: {
            normal: thumb(theme.accent),
            hover: thumb(theme.accentHover),
            pressed: thumb(theme.accentPressed),
            disabled: { background: { fill: theme.disabledText }, content: theme.disabledText, alpha: 0.8 },
        },
    };
}

/** Horizontal slider, continuous or stepped. Tap the track to jump, drag the thumb. */
export class Slider extends Control<SliderConfig, SliderCommands, SliderOutput> {
    private value: number;
    private dragging = false;

    private readonly track: SkinView;
    private readonly fill: SkinView;
    private readonly ticks = new Graphics();
    private readonly halo = new Graphics();
    private readonly thumb: SkinView;
    private readonly ring = new Graphics();
    private readonly valueText = new Text({ text: '' });
    private readonly bubble = new Container();
    private readonly bubbleBg = new Graphics();
    private readonly bubbleText = new Text({ text: '' });

    constructor(settings?: Settings<SliderConfig>, context?: ElementContext) {
        super('Slider', DEFAULTS, settings, context);
        if (this.config.max <= this.config.min) throw new Error('Slider: max must be > min');
        this.value = this.snap(this.config.value);
        this.track = new SkinView(this.context.assets);
        this.fill = new SkinView(this.context.assets);
        this.thumb = new SkinView(this.context.assets);
        this.buildChildren();

        this.onCommand('setValue', (v) => this.setValue(v, false));
        this.on('globalpointermove', this.handleMove, this);
        this.ready();
    }

    get current(): number {
        return this.value;
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return HEIGHT;
    }

    // ---------------------------------------------------------------- input

    protected override onPressStart(e: FederatedPointerEvent): void {
        this.dragging = true;
        this.setFromPointer(e);
    }

    protected override onPressEnd(): void {
        if (!this.dragging) return;
        this.dragging = false;
        this.refreshState(true);
        this.notify('changeEnd', this.value);
    }

    protected override computeState(): ControlState {
        if (this.disabled) return 'disabled';
        if (this.dragging) return 'pressed';
        return super.computeState() === 'hover' ? 'hover' : 'normal';
    }

    protected override setDisabled(disabled: boolean): void {
        if (disabled) this.dragging = false;
        super.setDisabled(disabled);
    }

    protected override onConfigure(): void {
        this.value = this.snap(this.config.value);
        this.updateHitArea();
    }

    private handleMove(e: FederatedPointerEvent): void {
        if (this.dragging) this.setFromPointer(e);
    }

    private setFromPointer(e: FederatedPointerEvent): void {
        const x = this.toLocal(e.global).x;
        const t = (x - this.trackStart()) / (this.trackEnd() - this.trackStart());
        this.setValue(this.config.min + t * (this.config.max - this.config.min), true);
    }

    private setValue(v: number, user: boolean): void {
        const next = this.snap(v);
        const changed = next !== this.value;
        this.value = next;
        this.render();
        if (user && changed) this.notify('change', next);
    }

    // ---------------------------------------------------------------- geometry

    private snap(v: number): number {
        const { min, max, step } = this.config;
        let x = Math.min(max, Math.max(min, v));
        if (step > 0) x = Math.min(max, Number((min + Math.round((x - min) / step) * step).toFixed(10)));
        return x;
    }

    private trackStart(): number {
        return THUMB_R;
    }

    private trackEnd(): number {
        return this.config.width - THUMB_R - (this.config.showValue ? VALUE_W : 0);
    }

    private xOf(v: number): number {
        const { min, max } = this.config;
        return this.trackStart() + ((v - min) / (max - min)) * (this.trackEnd() - this.trackStart());
    }

    private format(v: number): string {
        if (this.config.format) return this.config.format(v);
        const s = String(this.config.step);
        const decimals = this.config.step > 0 && s.includes('.') ? s.length - s.indexOf('.') - 1 : 0;
        return v.toFixed(decimals);
    }

    private updateHitArea(): void {
        this.hitArea = new Rectangle(0, 0, this.trackEnd() + THUMB_R, HEIGHT);
    }

    // ---------------------------------------------------------------- drawing

    private buildChildren(): void {
        const theme = this.context.theme;
        this.valueText.anchor.set(1, 0.5);
        this.valueText.style = { fontFamily: theme.mono, fontSize: 15, fill: theme.text };
        this.bubbleText.anchor.set(0.5);
        this.bubbleText.style = { fontFamily: theme.font, fontSize: 14, fontWeight: '700', fill: theme.onAccent };
        this.bubble.addChild(this.bubbleBg, this.bubbleText);
        this.addChild(this.track, this.fill, this.ticks, this.halo, this.thumb, this.ring, this.valueText, this.bubble);
        this.updateHitArea();
    }

    protected render(): void {
        const assets = mergeConfig(themeAssets(this.context.theme), this.config.assets);
        const look = assets.thumb[this.state];
        const disabled = this.state === 'disabled';
        const cy = HEIGHT / 2;
        const x0 = this.trackStart();
        const tx = this.xOf(this.value);

        this.drawTrack(assets, x0, tx, cy, disabled);
        this.drawTicks(tx, cy);
        this.drawThumb(look, tx, cy);
        this.drawValue(tx, cy, disabled);
        this.alpha = disabled ? 0.8 : 1;
    }

    private drawTrack(assets: SliderAssets, x0: number, tx: number, cy: number, disabled: boolean): void {
        const theme = this.context.theme;
        this.track.position.set(x0, cy - TRACK_H / 2);
        this.track.draw(disabled ? { fill: theme.disabledFill } : assets.track, this.trackEnd() - x0, TRACK_H, TRACK_H / 2);
        this.fill.position.set(x0, cy - TRACK_H / 2);
        this.fill.visible = tx > x0;
        if (this.fill.visible) this.fill.draw(disabled ? { fill: theme.disabledText } : assets.fill, tx - x0, TRACK_H, TRACK_H / 2);
    }

    private drawTicks(tx: number, cy: number): void {
        const { min, max, step, showTicks } = this.config;
        const theme = this.context.theme;
        this.ticks.clear();
        if (!showTicks || step <= 0 || (max - min) / step > 40) return;
        for (let v = min; v <= max + 1e-9; v += step) {
            const passed = this.xOf(v) <= tx;
            this.ticks.circle(this.xOf(v), cy, 2.5).fill({ color: passed ? theme.onAccent : theme.muted, alpha: passed ? 0.45 : 0.8 });
        }
    }

    private drawThumb(look: StateLook, tx: number, cy: number): void {
        const pressed = this.state === 'pressed';
        const r = pressed ? THUMB_R + 2 : THUMB_R;
        this.halo.clear();
        if (this.state === 'hover' || pressed) this.halo.circle(tx, cy, THUMB_R + (pressed ? 9 : 6)).fill({ color: look.content, alpha: 0.22 });
        this.thumb.position.set(tx - r, cy - r);
        this.thumb.draw(look.background, r * 2, r * 2, r);
        this.ring.clear();
        if (this.state !== 'disabled') this.ring.circle(tx, cy, r).stroke({ width: 3, color: look.content, alignment: 1 });
    }

    private drawValue(tx: number, cy: number, disabled: boolean): void {
        const theme = this.context.theme;
        const label = this.format(this.value);
        this.valueText.visible = this.config.showValue;
        this.valueText.tint = disabled ? theme.disabledText : 0xffffff;
        this.valueText.text = label;
        this.valueText.position.set(this.config.width, cy);

        this.bubble.visible = this.state === 'pressed';
        if (!this.bubble.visible) return;
        this.bubbleText.text = label;
        const bw = Math.max(36, this.bubbleText.width + 16);
        const bh = 26;
        this.bubbleBg
            .clear()
            .roundRect(-bw / 2, -bh / 2, bw, bh, 8)
            .fill(theme.accent)
            .poly([-6, bh / 2 - 1, 6, bh / 2 - 1, 0, bh / 2 + 6])
            .fill(theme.accent);
        this.bubble.position.set(tx, cy - 36);
    }
}
