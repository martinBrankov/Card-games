import { Graphics, Sprite, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import type { Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import type { ControlState, Theme } from './base/theme';

/** Colors of the circle per state. */
export interface RadioLook {
    ring: number;
    dot: number;
    fill: number;
}

export interface RadioButtonConfig extends ControlConfig {
    texts: { label: string };
    /** The value this option stands for. */
    value: string;
    selected: boolean;
    plates?: { off: string | null; on: string | null };
    assets: DeepPartial<{ selected: Record<ControlState, RadioLook>; unselected: Record<ControlState, RadioLook> }>;
}

export interface RadioButtonCommands extends ControlCommands {
    setSelected: boolean;
    setLabel: string;
}

export interface RadioButtonOutput extends ControlOutput {
    /** Tapped while not selected – asks to become the selected one. */
    select: string;
}

const DEFAULTS: RadioButtonConfig = { disabled: false, texts: { label: '' }, value: '', selected: false, assets: {} };
const R = 11;
const GAP = 10;

function themeLooks(theme: Theme) {
    const look = (ring: number, dot: number): RadioLook => ({ ring, dot, fill: theme.panel });
    const sel = { normal: look(theme.accent, theme.accent), hover: look(theme.accentHover, theme.accentHover), pressed: look(theme.accentPressed, theme.accentPressed), disabled: look(theme.disabledText, theme.disabledText) };
    const unsel = { normal: look(theme.muted, theme.accent), hover: look(theme.accent, theme.accent), pressed: look(theme.accent, theme.accent), disabled: look(theme.disabledText, theme.disabledText) };
    return { selected: sel, unselected: unsel };
}

/**
 * One radio option. It doesn't unselect the others by itself: it sends `select`,
 * and whoever groups the options (RadioGroup) sends `setSelected` back.
 */
export class RadioButton extends Control<RadioButtonConfig, RadioButtonCommands, RadioButtonOutput> {
    private selected: boolean;
    private readonly plate = new Sprite();
    private readonly circle = new Graphics();
    private readonly labelText = new Text({ text: '' });

    constructor(settings?: Settings<RadioButtonConfig>, context?: ElementContext) {
        super('RadioButton', DEFAULTS, settings, context);
        this.selected = this.config.selected;
        this.labelText.anchor.set(0, 0.5);
        this.addChild(this.plate, this.circle, this.labelText);

        this.onCommand('setSelected', (v) => this.setSelected(v));
        this.onCommand('setLabel', (label) => this.configure({ texts: { label } }));
        this.arrange();
        this.ready();
    }

    get isSelected(): boolean {
        return this.selected;
    }

    get value(): string {
        return this.config.value;
    }

    get rowWidth(): number {
        return Math.ceil(R * 2 + GAP + this.labelText.width + 4);
    }

    get rowHeight(): number {
        return this.context.theme.touch;
    }

    protected override onTap(_e: FederatedPointerEvent): void {
        if (!this.selected) this.notify('select', this.config.value);
    }

    protected override onConfigure(): void {
        this.selected = this.config.selected;
        this.arrange();
    }

    private setSelected(v: boolean): void {
        if (v === this.selected) return;
        this.selected = v;
        this.render();
    }

    private arrange(): void {
        const theme = this.context.theme;
        this.labelText.style = { fontFamily: theme.font, fontSize: 17, fill: theme.text };
        this.labelText.text = this.config.texts.label;
        this.labelText.position.set(R * 2 + GAP, this.rowHeight / 2);
        this.hitArea = new Rectangle(-6, 0, this.rowWidth + 12, this.rowHeight);
    }

    protected render(): void {
        const looks = mergeConfig(themeLooks(this.context.theme), this.config.assets);
        const look = (this.selected ? looks.selected : looks.unselected)[this.state];
        const cy = this.rowHeight / 2;
        const ref = this.selected ? this.config.plates?.on : this.config.plates?.off;
        const texture = ref ? this.context.assets.texture(ref) : null;
        this.plate.visible = !!texture;
        if (texture) {
            this.plate.texture = texture;
            this.plate.setSize(this.rowWidth + 2, this.rowHeight - 4);
            this.plate.position.set(-1, 2);
            this.circle.x = 7;
            this.circle.scale.set(0.72);
            this.circle.y = cy * 0.28;
        }
        const g = this.circle.clear();
        if (this.state === 'hover' || this.state === 'pressed') {
            g.circle(R, cy, R + (this.state === 'pressed' ? 9 : 7)).fill({ color: look.ring, alpha: this.state === 'pressed' ? 0.25 : 0.14 });
        }
        g.circle(R, cy, R).fill(look.fill).stroke({ width: 2.5, color: look.ring, alignment: 1 });
        if (this.selected) g.circle(R, cy, this.state === 'pressed' ? R - 6 : R - 5).fill(look.dot);

        const disabled = this.state === 'disabled';
        this.labelText.tint = disabled ? this.context.theme.disabledText : 0xffffff;
        this.alpha = disabled ? 0.8 : 1;
    }
}
