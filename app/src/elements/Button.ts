import { onPane } from './base/look';
import { glassIcon } from './base/glassIcon';

import { inkFor } from './base/glassStyles';
import { glassText, glassFace } from './base/glass';
import { Container, FillGradient, Graphics, Rectangle, Text, type FederatedPointerEvent, type TextStyleFontWeight } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import type { Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import { SkinView, type DrawnSkin, type StateLook, type StateLooks } from './base/skin';
import { fontFamily, type ControlState, type FontKind, type Theme } from './base/theme';
import { createIconView, type IconAsset } from './base/icons';

let goldFace: FillGradient | undefined;
function goldGradient() {
    return goldFace ??= new FillGradient({
        type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: .65, y: 1 },
        colorStops: [{ offset: 0, color: 0xffe5a1 }, { offset: 1, color: 0xe5af53 }],
    });
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

/**
 * Assets for every state, in two sets:
 * - `active`   – lit / selected / "on" (default)
 * - `inactive` – dimmed / not selected / "off", still clickable
 */
export interface ButtonAssets {
    active: StateLooks<ControlState>;
    inactive: StateLooks<ControlState>;
}

export interface ButtonConfig extends ControlConfig {
    /** Round direction pad. Keep the descriptive label for the control. */
    directionPad?: 'up' | 'down' | 'left' | 'right' | 'rotate' | 'drop';
    texts: { label: string };
    /** Icon: built-in name ('play', 'plus'…), asset alias / URL, or Texture. */
    icon: IconAsset | null;
    iconSize: number;
    /** Fixed width; null = fit the content. */
    width: number | null;
    height: number;
    minWidth: number;
    paddingX: number;
    heading: string;
    fontSize: number;
    fontWeight: TextStyleFontWeight;
    font: FontKind;
    radius: number;
    /** Built-in color set used for any state not given in `assets`. */
    variant: ButtonVariant;
    dialogAction?: boolean;
    /** Glass only: the button sits on a glass pane (a dialog) and keeps just a little white (`onPane`). */
    onPane?: boolean;
    /** Your own assets per state (images or drawn). Anything missing comes from `variant`. */
    assets: DeepPartial<ButtonAssets>;
    /** Each press flips active ⇄ inactive. */
    toggle: boolean;
    active: boolean;
}

export interface ButtonCommands extends ControlCommands {
    setLabel: string;
    setIcon: IconAsset | null;
    setActive: boolean;
    /** The chosen one of a row of options: green in every look. */
    setSelected: boolean;
    setVariant: ButtonVariant;
    /** Fixed width; null = fit the content. */
    setWidth: number | null;
    /** Press from code (same as a tap). */
    press: void;
    /** Show a state regardless of input (previews). null = normal behaviour. */
    forceState: ControlState | null;
}

export interface ButtonOutput extends ControlOutput {
    press: void;
    /** Finger / mouse went down on the button (for hold-to-repeat). */
    pressStart: void;
    /** Finger / mouse went up, or left the button. */
    pressEnd: void;
    /** Toggle buttons: the new active value. */
    toggle: boolean;
}

const DEFAULTS: ButtonConfig = {
    disabled: false,
    texts: { label: '' },
    icon: null,
    iconSize: 20,
    width: null,
    height: 48,
    minWidth: 48,
    paddingX: 20,
    heading: '',
    fontSize: 18,
    fontWeight: '700',
    font: 'ui',
    radius: 12,
    variant: 'primary',
    assets: {},
    toggle: false,
    active: true,
};

const ICON_GAP = 8;

/** Green of the chosen option; a light face under a suit, which keeps its own color. */
const SELECTED = { fill: 0x1c9a4b, suitFill: 0xb5efc6, border: 0x5dffa0, suitBorder: 0x17a04c };

/** Built-in assets for a variant, from the theme colors. */
export function variantAssets(theme: Theme, variant: ButtonVariant): ButtonAssets {
    const palette = {
        primary: { base: theme.accent, hover: theme.accentHover, pressed: theme.accentPressed, on: theme.onAccent, accent: theme.accent },
        secondary: { base: theme.info, hover: theme.infoHover, pressed: theme.infoPressed, on: 0xffffff, accent: 0x6ea2f8 },
        danger: { base: theme.danger, hover: theme.dangerHover, pressed: theme.dangerPressed, on: 0xffffff, accent: 0xf06a67 },
    }[variant];
    const look = (background: DrawnSkin, content: number, extra: Partial<StateLook> = {}): StateLook => ({ background, content, ...extra });
    const disabled = look({ fill: theme.disabledFill }, theme.disabledText, { alpha: 0.9 });
    return {
        active: {
            normal: look({ fill: palette.base, shadow: true }, palette.on),
            hover: look({ fill: palette.hover, shadow: true }, palette.on, { offsetY: -1 }),
            pressed: look({ fill: palette.pressed }, palette.on, { offsetY: 3 }),
            disabled,
        },
        inactive: {
            normal: look({ fill: theme.panel, border: palette.accent, borderWidth: 2, shadow: true }, palette.accent),
            hover: look({ fill: theme.panelHover, border: palette.hover, borderWidth: 2, shadow: true }, palette.hover, { offsetY: -1 }),
            pressed: look({ fill: palette.pressed, fillAlpha: 0.3, border: palette.pressed, borderWidth: 2 }, palette.hover, { offsetY: 3 }),
            disabled: look({ fill: theme.panel, border: theme.disabledFill, borderWidth: 2 }, theme.disabledText, { alpha: 0.9 }),
        },
    };
}

/**
 * Button with a label, an icon, or both.
 * States normal / hover / pressed / disabled, each in an active and an inactive look.
 */
export class Button extends Control<ButtonConfig, ButtonCommands, ButtonOutput> {
    private readonly skin: SkinView;
    private pad?: Graphics;
    private readonly rim = this.uiLook.table?.adventure ? new Graphics() : null;
    private readonly pane = this.uiLook.glass ? new Graphics() : null;
    private suit = '';

    private readonly content = new Container({ label: 'content' });
    private readonly heading?: Text;
    private readonly labelText = new Text({ text: '' });
    private iconView: Container | null = null;
    private active: boolean;
    private selected = false;
    private selection?: Graphics;
    // Action bars can control selection externally without toggling on press.
    private controlledSelection = false;
    private forcedState: ControlState | null = null;

    constructor(settings?: Settings<ButtonConfig>, context?: ElementContext) {
        super('Button', DEFAULTS, settings, context);
        this.active = this.config.active;
        this.skin = new SkinView(this.context.assets);
        this.labelText.anchor.set(0, 0.5);
        this.content.addChild(this.labelText);
        if (this.config.heading) {
            this.heading = new Text({ text: this.config.heading, style: { fontFamily: fontFamily(this.context.theme, this.config.font), fontSize: 13, fill: 0xd8dce2 } });
            this.heading.anchor.set(0.5);
            this.content.addChild(this.heading);
        }
        this.addChild(this.skin, this.content);
        if (this.rim) this.skin.addChild(this.rim);
        if (this.pane) this.addChildAt(this.pane, 0);

        this.registerCommands();
        this.rebuildContent();
        this.ready();
    }

    get isActive(): boolean {
        return this.active;
    }

    get buttonWidth(): number {
        return this.contentWidth();
    }

    get buttonHeight(): number {
        return this.config.height;
    }

    /** Press from code. */
    press(): void {
        if (this.disabled) return;
        if (this.config.toggle) {
            this.setActive(!this.active);
            this.notify('toggle', this.active);
        }
        this.notify('press');
    }

    // ---------------------------------------------------------------- Control hooks

    protected override onTap(_e: FederatedPointerEvent): void {
        this.press();
    }

    protected override onPressStart(e: FederatedPointerEvent): void {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!this.disabled) this.notify('pressStart');
    }

    protected override onPressEnd(): void {
        this.notify('pressEnd');
    }

    protected override computeState(): ControlState {
        const state = this.forcedState ?? super.computeState();
        // sliding the finger off a held button ends the hold
        if (this.state === 'pressed' && state !== 'pressed' && !this.forcedState) this.notify('pressEnd');
        return state;
    }

    protected override onConfigure(): void {
        this.active = this.config.active;
        this.rebuildContent();
    }

    // ---------------------------------------------------------------- commands

    private registerCommands(): void {
        this.onCommand('setLabel', (label) => this.configure({ texts: { label } }));
        this.onCommand('setIcon', (icon) => this.configure({ icon }));
        this.onCommand('setVariant', (variant) => this.configure({ variant }));
        this.onCommand('setWidth', (width) => this.configure({ width }));
        this.onCommand('setActive', (v) => this.setActive(v));
        this.onCommand('setSelected', (v) => this.setSelected(v));
        this.onCommand('press', () => this.press());
        this.onCommand('forceState', (s) => {
            this.forcedState = s;
            this.refreshState(true);
        });
    }

    private setActive(active: boolean): void {
        if (active === this.active && (this.controlledSelection || !this.uiLook.glass)) return;
        this.controlledSelection = true;
        this.active = active;
        this.config = { ...this.config, active };
        this.render();
    }

    private setSelected(selected: boolean): void {
        if (selected === this.selected) return;
        this.selected = selected;
        this.render();
    }

    // ---------------------------------------------------------------- drawing

    /** Rebuild label / icon (texts, icon or sizes changed). */
    private rebuildContent(): void {
        const c = this.config;
        if (this.uiLook.glass || this.uiLook.table) {
            const bg = c.assets.active?.normal?.background;
            const key = typeof bg === 'string' ? bg : bg && 'texture' in bg ? String(bg.texture) : '';
            const suits: Record<string, string> = { suitClubs: '♣', suitDiamonds: '♦', suitHearts: '♥', suitSpades: '♠', menuButton: '☰' };
            this.suit = c.texts.label ? '' : suits[key.split('/').pop()!] ?? '';
        }
        this.labelText.text = this.suit || c.texts.label;
        const adventure = this.uiLook.table?.adventure && c.dialogAction;
        this.labelText.style = {
            fontFamily: fontFamily(this.context.theme, adventure ? 'serif' : this.uiLook.table ? 'ui' : c.font),
            fontSize: this.suit ? c.height * (this.uiLook.glass?.cardTable ? 1.04 : 0.68) : c.fontSize,
            fontWeight: c.fontWeight, align: 'center', fill: 0xffffff,
            padding: adventure ? Math.ceil(c.fontSize * .25) : 0,
        };
        this.labelText.visible = this.labelText.text.length > 0;

        this.iconView?.destroy();
        this.iconView = createIconView(c.icon, c.iconSize, this.context.assets);
        if (this.iconView) this.content.addChildAt(this.iconView, 0);

        this.arrangeContent();
        this.hitArea = new Rectangle(0, 0, this.contentWidth(), c.height);
    }

    /** Icon left, label right, both centered on (0, 0). A label too long for a fixed width shrinks. */
    private arrangeContent(): void {
        const iconW = this.iconView ? this.config.iconSize : 0;
        this.fitLabel(iconW);
        const labelW = this.labelText.visible ? this.labelText.width : 0;
        const gap = iconW && labelW ? ICON_GAP : 0;
        const total = iconW + gap + labelW;
        if (this.iconView) this.iconView.position.set(-total / 2 + iconW / 2, 0);
        this.labelText.position.set(-total / 2 + iconW + gap, this.heading ? this.config.height * 0.18 : 0);
        if (this.heading) this.heading.y = -this.config.height * 0.22;
    }

    private fitLabel(iconW: number): void {
        this.labelText.scale.set(1);
        const { width, paddingX } = this.config;
        if (width === null || !this.labelText.visible) return;
        // Suit glyphs have large font ascenders and descenders outside the visible symbol.
        const suitKey = (!!this.uiLook.glass?.cardTable) && /^[♣♦♥♠]$/.test(this.suit);
        const room = width - (suitKey ? 6 : paddingX) - iconW - (iconW ? ICON_GAP : 0);
        const scale = Math.min(1, Math.max(1, room) / Math.max(1, this.labelText.width), (suitKey ? this.config.height * 1.15 : this.config.height - 4) / Math.max(1, this.labelText.height));
        this.labelText.scale.set(scale);
    }

    private contentWidth(): number {
        const c = this.config;
        if (c.width !== null) return c.width;
        const iconW = this.iconView ? c.iconSize : 0;
        const labelW = this.labelText.visible ? this.labelText.width : 0;
        const content = iconW + (iconW && labelW ? ICON_GAP : 0) + labelW;
        return Math.max(c.minWidth, Math.ceil(content + (labelW ? c.paddingX * 2 : 0)), c.height);
    }

    private currentLook(): StateLook {
        const all = mergeConfig(variantAssets(this.context.theme, this.config.variant), this.config.assets);
        return (this.active ? all.active : all.inactive)[this.state];
    }

    protected render(): void {
        this.drawFace();
        this.drawSelection();
    }

    /** The green of a chosen option, between the face and its label. */
    private drawSelection(): void {
        if (this.selection) this.selection.visible = this.selected;
        if (!this.selected) return;
        const mark = this.selection ??= this.addChildAt(new Graphics(), this.getChildIndex(this.content));
        const w = this.contentWidth();
        const h = this.config.height;
        const suit = /^[♣♦♥♠]$/.test(this.labelText.text);
        // A picture without a label carries its symbol in the picture: only its frame turns green.
        const framed = !this.labelText.visible && !this.iconView;
        mark.clear().roundRect(1, 1, w - 2, h - 2, this.selectionRadius(suit, w, h));
        if (!framed) mark.fill(suit ? SELECTED.suitFill : SELECTED.fill);
        mark.stroke({ color: suit || framed ? SELECTED.suitBorder : SELECTED.border, width: suit || framed ? 3 : 2 });
        mark.y = this.currentLook().offsetY ?? 0;
        if (suit || framed) return;
        this.labelText.tint = 0xffffff;
        if (this.pane) this.labelText.style.fill = 0xffffff;
        if (this.iconView) this.iconView.tint = 0xffffff;
    }

    /** Corners of the face under the selection. */
    private selectionRadius(suit: boolean, w: number, h: number): number {
        const most = Math.min(w, h) / 2 - 1;
        if (this.uiLook.table) return this.uiLook.table.adventure && !suit ? most : 13;
        if (this.uiLook.glass) return Math.min(this.frost.styles.active.normal.radius, most);
        return Math.min(this.config.radius, most);
    }

    private drawFace(): void {
        const w = this.contentWidth();
        const h = this.config.height;
        const direction = this.config.directionPad;
        if (this.pad) this.pad.visible = !!direction;
        this.content.visible = !direction;
        this.skin.visible = true;
        if (direction) {
            this.skin.visible = false;
            if (this.pane) this.pane.visible = false;
            const pad = this.pad ??= this.addChild(new Graphics());
            const held = this.state === 'pressed';
            const r = Math.min(w, h) / 2 - 1;
            const s = r * 0.36;

            pad.position.set(w / 2, h / 2);
            pad.alpha = this.state === 'disabled' ? 0.55 : 1;
            pad.clear().circle(0, 0, r).fill({ color: held ? 0x433622 : 0x101014, alpha: 0.95 })
                .stroke({ color: held ? 0xffffff : 0xffd98a, width: 1.5 });
            if (direction === 'rotate') {
                pad.beginPath().arc(0, 0, s, 0.19 * Math.PI, 1.82 * Math.PI)
                    .stroke({ color: 0xffffff, width: s * 0.36, cap: 'round' });
                pad.poly([0.18 * s, -0.38 * s, 1.34 * s, -1.08 * s, 1.25 * s, 0.18 * s]).fill(0xffffff);
            } else if (direction === 'drop') {
                pad.rect(-0.2 * s, -1.25 * s, 0.4 * s, 1.15 * s)
                    .poly([-s, -0.16 * s, s, -0.16 * s, 0, 0.8 * s])
                    .roundRect(-s, s, 2 * s, 0.3 * s, 0.1 * s).fill(0xffffff);
            } else {
                const d = direction === 'up' || direction === 'left' ? s : -s;
                pad.poly(direction === 'left' || direction === 'right'
                    ? [-1.1 * d, 0, 0.7 * d, 1.05 * s, 0.7 * d, -1.05 * s]
                    : [0, -1.1 * d, 1.05 * s, 0.7 * d, -1.05 * s, 0.7 * d]).fill(0xffffff);
            }
            return;
        }
        const look = this.currentLook();
        const dy = look.offsetY ?? 0;
        const fallback: DrawnSkin = { fill: this.context.theme.panel };

        if (this.uiLook.table && (this.labelText.visible || this.iconView || this.heading)) {
            const bg = this.config.assets.active?.normal?.background;
            const key = typeof bg === 'string' ? bg : bg && 'texture' in bg ? String(bg.texture) : '';
            // The gold action: the skin's `buttonGold`, or a game's own picture button with dark writing (a light, gold
            // picture: „Завърти“ in slots, „Нова стая“ in Съзвучия), or a drawn primary button.
            const ink = this.config.assets.active?.normal?.content;
            const darkInk = typeof ink === 'number' && (((ink >> 16) & 255) * 0.299 + ((ink >> 8) & 255) * 0.587 + (ink & 255) * 0.114) / 255 < 0.35;
            const primary = this.config.dialogAction ? this.active : this.active && (key ? key.endsWith('buttonGold') || darkInk : this.config.variant === 'primary');
            const world = this.config.dialogAction && this.uiLook.table.adventure;
            if (world && this.rim) {
                this.skin.y = dy;
                this.skin.drawShape({
                    fill: this.uiLook.table.palette.panel, fillAlpha: .32, radius: h / 2,
                    border: primary ? 0xffda83 : 0xffda8b, borderWidth: primary ? 1.6 : 1,
                    borderAlpha: primary ? 1 : .48, shadow: primary,
                }, w, h, h / 2, primary ? world.action : undefined);
                this.rim.clear();
                if (primary) {
                    this.rim.roundRect(3, 3, w - 6, h - 6, h / 2 - 3).stroke({ color: 0xffedb5, alpha: .46, width: 1 });
                    for (const x of [18, w - 18]) {
                        this.rim.poly([x, h/2-4, x+3, h/2, x, h/2+4, x-3, h/2]).fill(0xffdf96);
                    }
                }
                this.skin.tint = this.state === 'pressed' ? 0xb7c5cf : 0xffffff;
                this.content.position.set(w / 2, h / 2 + dy);
                this.labelText.tint = 0xfff7df;
                if (this.iconView) this.iconView.tint = 0xffffff;
                this.skin.alpha = this.content.alpha = this.state === 'disabled' ? .62 : 1;
                return;
            }
            const suit = /^[♣♦♥♠]$/.test(this.labelText.text);
            const fill = suit ? 0xfffcf2 : primary ? 0xffd57f : this.config.variant === 'danger' ? 0x7d2634 : this.uiLook.table.palette.panel;
            const color = suit ? (/[♦♥]/.test(this.labelText.text) ? 0xdc233d : 0x142332) : primary ? 0x322101 : 0xfffdf3;
            const round = this.uiLook.table.adventure && !suit ? h / 2 : 14;
            this.skin.y = dy;
            this.skin.drawShape({ fill: this.config.dialogAction && !primary ? 0xffffff : fill,
                fillAlpha: primary || suit ? 1 : this.config.dialogAction ? .045 : .9,
                border: primary ? 0xffe6ae : 0xffda8b, borderAlpha: primary ? 1 : this.uiLook.table.adventure ? .85 : .5,
                borderWidth: this.uiLook.table.adventure ? 1.3 : 1, radius: round, shadow: primary }, w, h, round, primary && !suit ? goldGradient() : undefined);
            this.skin.tint = this.state === 'pressed' ? 0xd7c7b1 : 0xffffff;
            this.content.position.set(w/2, h/2+dy);
            this.labelText.tint = color;
            if (this.iconView) this.iconView.tint = color;
            if (this.heading) this.heading.style.fill = color;
            this.skin.alpha = this.content.alpha = this.state === 'disabled' ? .62 : 1;
            return;
        }
        if (this.pane && (this.labelText.visible || this.iconView || this.heading)) {
            const c = this.config;
            this.skin.visible = false;
            this.pane.visible = true;
            this.pane.y = dy;
            const mode = !this.active ? 'inactive' : (c.toggle || this.controlledSelection) ? 'selected' : 'active';
            const style = glassFace(this.pane.clear(), this.config.onPane ? onPane(this.frost) : this.frost, 0, 0, w, h, this.state, mode);
            const color = inkFor(style);
            const effects = glassText(style);
            if (this.heading) Object.assign(this.heading.style, effects, { fill: color });
            this.content.position.set(w / 2, h / 2 + dy);
            const symbol = this.suit || c.texts.label;
            this.labelText.tint = 0xffffff;
            const isSuit = !!this.suit || /^[♣♦♥♠]$/.test(symbol);
            glassIcon(this.labelText, isSuit ? style : undefined);
            if (!isSuit) Object.assign(this.labelText.style, effects);
            this.labelText.style.fill = /[♦♥]/.test(symbol) ? ((!!this.uiLook.glass?.cardTable) ? 0xd00009 : 0xb70825)
                : /^[♣♠]$/.test(symbol) ? 0x101013 : color;
            if (this.iconView) {
                this.iconView.tint = color;
                glassIcon(this.iconView, style);
            }
            // Keep the glass, suit symbols and icon independent of caption opacity.
            const alpha = isSuit ? 1 : style.textAlpha / 100;
            this.labelText.alpha = alpha;
            if (this.heading) this.heading.alpha = alpha;
            this.content.alpha = style.opacity / 100;
            return;
        }
        this.skin.visible = true;
        if (this.pane) this.pane.visible = false;
        this.skin.y = dy;
        this.skin.draw(look.background, w, h, this.config.radius, fallback);
        this.content.position.set(w / 2, h / 2 + dy);
        this.labelText.tint = look.content;
        if (this.iconView) this.iconView.tint = look.content;
        this.alpha = look.alpha ?? 1;
    }
}
