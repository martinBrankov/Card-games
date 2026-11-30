import { Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import type { Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import { SkinView, type StateLook, type StateLooks } from './base/skin';
import type { ControlState, Theme } from './base/theme';

/** Box looks per state, for checked and unchecked. `content` = check mark color. */
export interface CheckboxAssets {
    checked: StateLooks<ControlState>;
    unchecked: StateLooks<ControlState>;
}

export interface CheckboxConfig extends ControlConfig {
    texts: { label: string };
    checked: boolean;
    assets: DeepPartial<CheckboxAssets>;
}

export interface CheckboxCommands extends ControlCommands {
    setChecked: boolean;
    setLabel: string;
    toggle: void;
}

export interface CheckboxOutput extends ControlOutput {
    change: boolean;
}

const DEFAULTS: CheckboxConfig = { disabled: false, texts: { label: '' }, checked: false, assets: {} };
const BOX = 24;
const GAP = 12;

function themeAssets(theme: Theme): CheckboxAssets {
    const on = (fill: number): StateLook => ({ background: { fill, radius: 6 }, content: theme.onAccent });
    const off = (border: number): StateLook => ({ background: { fill: theme.panel, border, borderWidth: 2.5, radius: 6 }, content: theme.onAccent });
    return {
        checked: { normal: on(theme.accent), hover: on(theme.accentHover), pressed: on(theme.accentPressed), disabled: { ...on(theme.disabledText), content: theme.disabledFill } },
        unchecked: { normal: off(theme.muted), hover: off(theme.accent), pressed: off(theme.accent), disabled: off(theme.disabledText) },
    };
}

/** Checkbox with an optional label. Tap the box or the label. */
export class Checkbox extends Control<CheckboxConfig, CheckboxCommands, CheckboxOutput> {
    private checked: boolean;
    private readonly halo = new Graphics();
    private readonly box: SkinView;
    private readonly mark = new Graphics();
    private readonly labelText = new Text({ text: '' });

    constructor(settings?: Settings<CheckboxConfig>, context?: ElementContext) {
        super('Checkbox', DEFAULTS, settings, context);
        this.checked = this.config.checked;
        this.box = new SkinView(this.context.assets);
        this.labelText.anchor.set(0, 0.5);
        this.addChild(this.halo, this.box, this.mark, this.labelText);

        this.onCommand('setChecked', (v) => this.setChecked(v, false));
        this.onCommand('setLabel', (label) => this.configure({ texts: { label } }));
        this.onCommand('toggle', () => this.setChecked(!this.checked, true));
        this.arrange();
        this.ready();
    }

    get isChecked(): boolean {
        return this.checked;
    }

    get rowWidth(): number {
        return Math.ceil(BOX + (this.config.texts.label ? GAP + this.labelText.width : 0));
    }

    get rowHeight(): number {
        return this.context.theme.touch;
    }

    protected override onTap(_e: FederatedPointerEvent): void {
        this.setChecked(!this.checked, true);
    }

    protected override onConfigure(): void {
        this.checked = this.config.checked;
        this.arrange();
    }

    private setChecked(v: boolean, user: boolean): void {
        if (this.disabled && user) return;
        if (v === this.checked) return;
        this.checked = v;
        this.render();
        if (user) this.notify('change', v);
    }

    private arrange(): void {
        const theme = this.context.theme;
        this.labelText.style = { fontFamily: theme.font, fontSize: 17, fill: theme.text };
        this.labelText.text = this.config.texts.label;
        this.labelText.position.set(BOX + GAP, this.rowHeight / 2);
        this.hitArea = new Rectangle(-6, 0, this.rowWidth + 12, this.rowHeight);
    }

    protected render(): void {
        const assets = mergeConfig(themeAssets(this.context.theme), this.config.assets);
        const look = (this.checked ? assets.checked : assets.unchecked)[this.state];
        const y = (this.rowHeight - BOX) / 2;
        const theme = this.context.theme;

        this.halo.clear();
        if (this.state === 'hover' || this.state === 'pressed') {
            this.halo.roundRect(-6, y - 6, BOX + 12, BOX + 12, 10).fill({ color: theme.accent, alpha: this.state === 'pressed' ? 0.25 : 0.14 });
        }
        this.box.position.set(0, y);
        this.box.draw(look.background, BOX, BOX, 6);

        this.mark.clear();
        if (this.checked) {
            this.mark
                .moveTo(6, y + 12.5)
                .lineTo(10.5, y + 17)
                .lineTo(18.5, y + 7.5)
                .stroke({ width: 3, color: look.content, cap: 'round', join: 'round' });
        }
        this.labelText.tint = this.state === 'disabled' ? theme.disabledText : 0xffffff;
        this.alpha = look.alpha ?? (this.state === 'disabled' ? 0.8 : 1);
    }
}
