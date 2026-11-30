/**
 * Visual look of a button for every state.
 *
 * Two independent dimensions:
 *  - interaction state: normal → hover → pressed, or disabled
 *  - active / inactive: active = lit / selected / "on" (default),
 *                       inactive = dimmed / not selected / "off", but still clickable
 */
export type ButtonState = 'normal' | 'hover' | 'pressed' | 'disabled';

export const BUTTON_STATES: readonly ButtonState[] = ['normal', 'hover', 'pressed', 'disabled'];

export interface ButtonStateStyle {
    fill: number;
    fillAlpha?: number;
    border?: number;
    borderWidth?: number;
    /** Color of the content (text / icon). Content is drawn white and tinted. */
    content: number;
    /** Drop shadow under the button. */
    shadow?: boolean;
    /** Vertical push-down in px (pressed effect). */
    offsetY?: number;
    alpha?: number;
}

export interface ButtonSkin {
    radius: number;
    active: Record<ButtonState, ButtonStateStyle>;
    inactive: Record<ButtonState, ButtonStateStyle>;
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

interface Palette {
    base: number;
    hover: number;
    pressed: number;
    /** Content color on the solid (active) button. */
    onBase: number;
    /** Accent used by the inactive (outlined) button. */
    accent: number;
}

const PANEL = 0x17212c;
const DISABLED_FILL = 0x2a333d;
const DISABLED_CONTENT = 0x6e7b88;

function makeSkin(p: Palette, radius = 12): ButtonSkin {
    return {
        radius,
        active: {
            normal: { fill: p.base, content: p.onBase, shadow: true },
            hover: { fill: p.hover, content: p.onBase, shadow: true, offsetY: -1 },
            pressed: { fill: p.pressed, content: p.onBase, offsetY: 3 },
            disabled: { fill: DISABLED_FILL, content: DISABLED_CONTENT, alpha: 0.9 },
        },
        inactive: {
            normal: { fill: PANEL, border: p.accent, borderWidth: 2, content: p.accent, shadow: true },
            hover: { fill: 0x223040, border: p.hover, borderWidth: 2, content: p.hover, shadow: true, offsetY: -1 },
            pressed: { fill: p.pressed, fillAlpha: 0.3, border: p.pressed, borderWidth: 2, content: p.hover, offsetY: 3 },
            disabled: { fill: PANEL, border: DISABLED_FILL, borderWidth: 2, content: DISABLED_CONTENT, alpha: 0.9 },
        },
    };
}

export const BUTTON_SKINS: Record<ButtonVariant, ButtonSkin> = {
    primary: makeSkin({ base: 0xf5b642, hover: 0xffc862, pressed: 0xd4951f, onBase: 0x1a1200, accent: 0xf5b642 }),
    secondary: makeSkin({ base: 0x3b82f6, hover: 0x5b97f8, pressed: 0x2563d9, onBase: 0xffffff, accent: 0x6ea2f8 }),
    danger: makeSkin({ base: 0xdc3a37, hover: 0xea524f, pressed: 0xb52a27, onBase: 0xffffff, accent: 0xf06a67 }),
};
