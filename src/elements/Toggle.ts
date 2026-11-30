import { Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import type { Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import type { ControlState, Theme } from './base/theme';
import { ease, tween, type TweenHandle } from './base/tween';
import { mixColor } from './base/color';

/** Colors of the switch per state; `track` blends from off to on while it animates. */
export interface ToggleLook {
    trackOff: number;
    trackOn: number;
    knob: number;
}

export interface ToggleConfig extends ControlConfig {
    texts: { label: string };
    value: boolean;
    /** Row width when there is a label (label left, switch right). null = fit. */
    width: number | null;
    assets: DeepPartial<Record<ControlState, ToggleLook>>;
}

export interface ToggleCommands extends ControlCommands {
    setValue: boolean;
    setLabel: string;
    /** Flip like a tap. */
    toggle: void;
}

export interface ToggleOutput extends ControlOutput {
    change: boolean;
}

const DEFAULTS: ToggleConfig = { disabled: false, texts: { label: '' }, value: false, width: null, assets: {} };

const TRACK_W = 52;
const TRACK_H = 30;
const KNOB_R = 12;
const GAP = 14;

function themeLooks(theme: Theme): Record<ControlState, ToggleLook> {
    return {
        normal: { trackOff: theme.border, trackOn: theme.accent, knob: 0xffffff },
        hover: { trackOff: theme.borderHover, trackOn: theme.accentHover, knob: 0xffffff },
        pressed: { trackOff: theme.borderHover, trackOn: theme.accentPressed, knob: 0xffffff },
        disabled: { trackOff: theme.disabledFill, trackOn: 0x6b5526, knob: theme.disabledText },
    };
}

/** On/off switch with an optional label. Tap anywhere on the row. */
export class Toggle extends Control<ToggleConfig, ToggleCommands, ToggleOutput> {
    private value: boolean;
    /** 0 = off, 1 = on (animated). */
    private readonly anim = { t: 0 };
    private animation: TweenHandle | null = null;
    private readonly track = new Graphics();
    private readonly knob = new Graphics();
    private readonly labelText = new Text({ text: '' });

    constructor(settings?: Settings<ToggleConfig>, context?: ElementContext) {
        super('Toggle', DEFAULTS, settings, context);
        this.value = this.config.value;
        this.anim.t = this.value ? 1 : 0;
        this.labelText.anchor.set(0, 0.5);
        this.addChild(this.labelText, this.track, this.knob);

        this.onCommand('setValue', (v) => this.setValue(v, false));
        this.onCommand('setLabel', (label) => this.configure({ texts: { label } }));
        this.onCommand('toggle', () => this.flip());
        this.arrange();
        this.ready();
    }

    get isOn(): boolean {
        return this.value;
    }

    get layoutWidth(): number {
        return this.rowWidth();
    }

    get layoutHeight(): number {
        return this.rowHeight();
    }

    override destroy(options?: Parameters<Control<ToggleConfig, ToggleCommands, ToggleOutput>['destroy']>[0]): void {
        this.animation?.stop();
        super.destroy(options);
    }

    protected override onTap(_e: FederatedPointerEvent): void {
        this.flip();
    }

    protected override onConfigure(): void {
        if (this.config.value !== this.value) this.setValue(this.config.value, false);
        this.arrange();
    }

    private flip(): void {
        if (this.disabled) return;
        this.setValue(!this.value, true);
    }

    private setValue(v: boolean, user: boolean): void {
        if (v === this.value) return;
        this.value = v;
        this.animation?.stop();
        this.animation = tween(this.anim, { t: v ? 1 : 0 }, 160, ease.outQuad, () => this.render());
        if (user) this.notify('change', v);
    }

    // ---------------------------------------------------------------- layout & drawing

    private rowHeight(): number {
        return Math.max(this.context.theme.touch, TRACK_H);
    }

    private rowWidth(): number {
        if (!this.config.texts.label) return TRACK_W;
        return this.config.width ?? Math.ceil(this.labelText.width) + GAP + TRACK_W;
    }

    private trackX(): number {
        return this.rowWidth() - TRACK_W;
    }

    private arrange(): void {
        const theme = this.context.theme;
        this.labelText.style = { fontFamily: theme.font, fontSize: 17, fill: theme.text };
        this.labelText.text = this.config.texts.label;
        this.labelText.visible = this.config.texts.label.length > 0;
        this.labelText.position.set(0, this.rowHeight() / 2);
        this.hitArea = new Rectangle(0, 0, this.rowWidth(), this.rowHeight());
    }

    protected render(): void {
        const looks = mergeConfig(themeLooks(this.context.theme), this.config.assets);
        const look = looks[this.state];
        const t = this.anim.t;
        const h = this.rowHeight();
        const x = this.trackX();
        const y = (h - TRACK_H) / 2;

        this.track.clear().roundRect(x, y, TRACK_W, TRACK_H, TRACK_H / 2).fill(mixColor(look.trackOff, look.trackOn, t));
        this.drawKnob(look, x, t, h / 2);

        const disabled = this.state === 'disabled';
        this.labelText.tint = disabled ? this.context.theme.disabledText : 0xffffff;
        this.alpha = disabled ? 0.8 : 1;
    }

    private drawKnob(look: ToggleLook, trackX: number, t: number, cy: number): void {
        const pad = (TRACK_H - KNOB_R * 2) / 2;
        const x0 = trackX + pad + KNOB_R;
        const x1 = trackX + TRACK_W - pad - KNOB_R;
        const kx = x0 + (x1 - x0) * t;
        const stretch = this.state === 'pressed' ? 4 : 0; // knob stretches while pressed, like iOS
        const k = this.knob.clear();
        if (this.state !== 'disabled') k.circle(kx, cy + 1.5, KNOB_R).fill({ color: 0x000000, alpha: 0.3 });
        k.roundRect(kx - KNOB_R - (t > 0.5 ? stretch : 0), cy - KNOB_R, KNOB_R * 2 + stretch, KNOB_R * 2, KNOB_R).fill(look.knob);
    }
}
