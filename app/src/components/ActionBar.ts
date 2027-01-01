import { LayoutMotion } from './base/layoutMotion';

import { Button, type ButtonConfig, Panel, type SkinAsset, type ButtonAssets, type ButtonVariant, type DeepPartial, type FontKind, type IconAsset, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface ActionBarItem {
    /** Sent in `action` when pressed. */
    id: string;
    label: string;
    heading?: string;
    /** Optional relative width for wider values between step buttons. */
    share?: number;
    /** Time-sensitive game controls fire on contact instead of release. */
    onDown?: boolean;
    directionPad?: ButtonConfig['directionPad'];
    icon?: IconAsset | null;
    variant?: ButtonVariant;
    /** Own looks per state, e.g. images (anything missing comes from `variant`). */
    assets?: DeepPartial<ButtonAssets>;
}

export interface ActionBarConfig {
    /** Shared surface for a segmented control. */
    surface: SkinAsset | null;
    actions: ActionBarItem[];
    /** Width the buttons share. */
    maxWidth: number;
    buttonHeight: number;
    gap: number;
    font: FontKind;
    fontSize: number;
    /** Ids shown at the start; null = all. */
    visible: string[] | null;
}

export interface ActionBarCommands {
    /** Open the same menu from the page controls. */
    openMenu: void;
    /** Show only these actions (in the configured order), hide the rest. */
    showOnly: string[];
    setEnabled: { id: string; enabled: boolean };
    setLabel: { id: string; label: string };
    /** Shows a button's active or inactive look (its `assets.active` / `assets.inactive`) – e.g. the current step of a row of steps. */
    setActive: { id: string; active: boolean };
    /** Marks the chosen option in green (several options in a row, e.g. the level of a bid). */
    setSelected: { id: string; selected: boolean };
    setMaxWidth: number;
}

export interface ActionBarOutput {
    /** Id of the pressed action. */
    action: string;
}

const DEFAULTS: ActionBarConfig = {
    surface: null,
    actions: [],
    maxWidth: 360,
    buttonHeight: 52,
    gap: 10,
    font: 'ui',
    fontSize: 18,
    visible: null,
};

/** A row of action buttons that share the width equally by default (Hit / Stand / Double…). Origin = top-left. */
export class ActionBar extends Component<ActionBarConfig, ActionBarCommands, ActionBarOutput> {
    private readonly surface?: Panel;
    private readonly buttons = new Map<string, Button>();
    private visibleIds: string[];
    private readonly motion = this.uiLook.tableLayout ? new LayoutMotion() : null;

    constructor(settings?: Settings<ActionBarConfig>, context?: ComponentContext) {
        super('ActionBar', DEFAULTS, settings, context);
        this.visibleIds = this.config.visible ?? this.config.actions.map((a) => a.id);
        if (this.config.surface && !this.uiLook.glass) {
            this.surface = this.make(Panel, { background: this.config.surface });
            this.addChild(this.surface);
        }
        this.config.actions.forEach((item) => this.addButton(item));
        this.registerCommands();
        this.render();
    }

    get singleActionId(): string | undefined {
        return this.config.actions.length === 1 ? this.config.actions[0].id : undefined;
    }

    get layoutWidth(): number {
        return this.config.maxWidth;
    }

    get layoutHeight(): number {
        return this.config.buttonHeight;
    }

    private addButton(item: ActionBarItem): void {
        const button = this.make(Button, {
            texts: { label: item.label },
            directionPad: item.directionPad,
            heading: item.heading ?? '',
            icon: item.icon ?? null,
            variant: item.variant ?? (this.uiLook.glass && this.config.surface ? 'secondary' : 'primary'),
            assets: this.surface ? { active: { normal: { background: { fill: 0, fillAlpha: 0, shadow: false }, content: this.context.theme.text } } } : item.assets ?? {},
            paddingX: this.config.surface ? 8 : 16,
            height: this.config.buttonHeight,
            font: this.config.font,
            fontSize: this.config.fontSize,
        });
        this.listen(button.output.on(item.onDown ? 'pressStart' : 'press'), () => this.notify('action', item.id));
        this.buttons.set(item.id, button);
        this.addChild(button);
    }

    private registerCommands(): void {
        this.onCommand('openMenu', () => {
            if (this.singleActionId === 'MENU' && this.visibleIds.includes('MENU')) this.notify('action', 'MENU');
        });
        this.onCommand('showOnly', (ids) => {
            const before = this.visibleIds;
            this.visibleIds = ids.filter((id) => this.buttons.has(id));
            if (!this.motion || !this.parent) return this.render();
            const changed = (a: string[], b: string[]) => a.filter(id => !b.includes(id)).map(id => this.buttons.get(id)!);
            const shown = changed(this.visibleIds, before);
            const hidden = changed(before, this.visibleIds);
            if (shown.length || hidden.length) {
                // Preserve visible widths across the layout change so the buttons glide into their new slots.
                this.layoutButtons((button, width) => {
                    if (button.visible && width > 0) button.scale.x *= button.buttonWidth / width;
                });
                this.motion.morph([...this.buttons.values()], () => this.render(), { shown, hidden });
            }
        });
        this.onCommand('setEnabled', ({ id, enabled }) => this.withButton(id, (b) => this.tell(b, 'setDisabled', !enabled)));
        this.onCommand('setLabel', ({ id, label }) => this.withButton(id, (b) => this.tell(b, 'setLabel', label)));
        this.onCommand('setActive', ({ id, active }) => this.withButton(id, (b) => this.tell(b, 'setActive', active)));
        this.onCommand('setSelected', ({ id, selected }) => this.withButton(id, (b) => this.tell(b, 'setSelected', selected)));
        this.onCommand('setMaxWidth', (maxWidth) => this.configure({ maxWidth }));
    }

    private withButton(id: string, fn: (button: Button) => void): void {
        const button = this.buttons.get(id);
        if (button) fn(button);
    }

    /** Lay the visible buttons out in configured order. */
    protected render(): void {
        if (this.motion && !this.motion.morphing) this.motion.settle();
        this.layoutButtons((button, width, x) => {
            if (this.motion) button.scale.x = 1;
            this.tell(button, 'setWidth', width);
            button.position.set(x, 0);
        }, true);
    }

    private layoutButtons(place: (button: Button, width: number, x: number) => void, apply = false) {
        const shown = this.config.actions.filter((a) => this.visibleIds.includes(a.id));
        const { maxWidth } = this.config;
        const gap = this.uiLook.glass && this.config.surface ? Math.max(this.config.gap, 3) : this.config.gap;
        if (apply && this.surface) {
            this.surface.visible = shown.length > 0;
            this.tell(this.surface, 'setSize', { width: maxWidth, height: this.config.buttonHeight });
        }
        const total = shown.reduce((sum, item) => sum + (item.share ?? 1), 0);
        const unit = total ? (maxWidth - gap * (shown.length - 1)) / total : 0;
        if (apply) for (const [id, button] of this.buttons) button.visible = shown.some((a) => a.id === id);
        let x = 0;
        shown.forEach((item) => {
            const width = Math.floor(unit * (item.share ?? 1));
            const button = this.buttons.get(item.id)!;
            place(button, width, x);
            x += width + gap;
        });
    }
}
