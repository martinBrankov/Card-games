/** Shared colors & fonts for all components. */
export const theme = {
    font: 'system-ui, -apple-system, Roboto, "Segoe UI", sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',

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
    error: 0xf85149,

    disabledFill: 0x2a333d,
    disabledText: 0x6e7b88,
    disabledAlpha: 0.55,

    /** Minimum comfortable touch target. */
    touch: 44,
} as const;

/** Interaction state shared by the input components. */
export type ControlState = 'normal' | 'hover' | 'pressed' | 'disabled';
