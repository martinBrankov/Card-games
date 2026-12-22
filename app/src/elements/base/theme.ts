import { CLASSIC_LOOK, type UiLook } from './look';
/** Colors and fonts shared by all elements. Provide another Theme through the context to restyle everything. */
export interface Theme {
    /** The UI material of the page (classic, glass, the Emerald table); parts read it from here, never from globals. */
    look: UiLook;
    font: string;
    mono: string;
    /** Classic look (card games, titles). */
    serif: string;

    bg: number;
    panel: number;
    panelHover: number;
    panelPressed: number;
    border: number;
    borderHover: number;

    text: number;
    muted: number;
    accent: number;
    accentHover: number;
    accentPressed: number;
    onAccent: number;
    info: number;
    infoHover: number;
    infoPressed: number;
    danger: number;
    dangerHover: number;
    dangerPressed: number;
    success: number;
    warning: number;
    error: number;

    disabledFill: number;
    disabledText: number;
    disabledAlpha: number;

    /** Minimum comfortable touch target in px. */
    touch: number;
}

export const DEFAULT_THEME: Theme = {
    look: CLASSIC_LOOK,
    font: 'system-ui, -apple-system, Roboto, "Segoe UI", sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    serif: 'Georgia, "Times New Roman", "Noto Serif", serif',

    bg: 0x0f1720,
    panel: 0x17212c,
    panelHover: 0x1f2c3a,
    panelPressed: 0x26364a,
    border: 0x2d3d4f,
    borderHover: 0x3d5168,

    text: 0xe6edf3,
    muted: 0x8b9bab,
    accent: 0xf5b642,
    accentHover: 0xffc862,
    accentPressed: 0xd4951f,
    onAccent: 0x1a1200,
    info: 0x3b82f6,
    infoHover: 0x5b97f8,
    infoPressed: 0x2563d9,
    danger: 0xdc3a37,
    dangerHover: 0xea524f,
    dangerPressed: 0xb52a27,
    success: 0x3fb950,
    warning: 0xd29922,
    error: 0xf85149,

    disabledFill: 0x2a333d,
    disabledText: 0x6e7b88,
    disabledAlpha: 0.55,

    touch: 44,
};

/** Interaction state shared by the interactive elements. */
export type ControlState = 'normal' | 'hover' | 'pressed' | 'disabled';
export const CONTROL_STATES: readonly ControlState[] = ['normal', 'hover', 'pressed', 'disabled'];

export type FontKind = 'ui' | 'mono' | 'serif';

export function fontFamily(theme: Theme, kind: FontKind): string {
    if (theme.look.table && kind !== 'mono') return kind === 'serif' ? 'EmeraldLora' : 'EmeraldManrope';
    return kind === 'mono' ? theme.mono : kind === 'serif' ? theme.serif : theme.font;
}
