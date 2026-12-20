export const defaults = { blur: 6, white: 30, radius: 5, text: '#101013', textAlpha: 100 };
const key = 'gamuko.glassSettings';
const color = /^#[0-9a-f]{6}$/i;
export const modes = ['active', 'selected', 'inactive'] as const;
export const interactions = ['normal', 'hover', 'pressed', 'disabled'] as const;
export type Mode = typeof modes[number];
export type Interaction = typeof interactions[number];
export type Look = typeof defaults & { opacity: number; emphasis: number };
export type Styles = Record<Mode, Record<Interaction, Look>>;

export function makeStyles(base = defaults): Styles {
    const group = (mode: Mode) => {
        const look = (state: Interaction) => ({
            ...base,
            opacity: state === 'disabled' ? 78 : mode === 'inactive' ? 80 : 100,
            emphasis: mode === 'selected' ? 100 : state === 'hover' ? 40 : 0,
        });
        return { normal: look('normal'), hover: look('hover'), pressed: look('pressed'), disabled: look('disabled') };
    };
    return { active: group('active'), selected: group('selected'), inactive: group('inactive') };
}

export function validLook(value: Look) {
    const valid = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
    return !!value && valid(value.blur, 0, 24) && valid(value.white, 0, 85) && valid(value.radius, 2, 24)
        && typeof value.text === 'string' && color.test(value.text)
        && valid(value.textAlpha, 0, 100) && valid(value.opacity, 10, 100) && valid(value.emphasis, 0, 100);
}

function readStyles(): Styles {
    try {
        const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (saved) {
            for (const mode of modes) for (const state of interactions) {
                const look = saved[mode]?.[state];
                if (look && look.textAlpha === undefined) look.textAlpha = defaults.textAlpha;
            }
            if (modes.every(mode => interactions.every(state => validLook(saved[mode]?.[state])))) return saved;
        }
        // A single saved preset from the original editor applied to every state.
        const legacy = { textAlpha: defaults.textAlpha, ...saved };
        if (saved && validLook({ ...legacy, opacity: 100, emphasis: 0 })) return makeStyles(legacy);
    } catch { /* Storage may be disabled or corrupt. */ }
    return makeStyles();
}

export function saveGlass(settings: Styles) {
    localStorage.setItem(key, JSON.stringify(settings));
}

export function lightText(hex: string) {
    const n = parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) >= 145;
}

export const styles = readStyles();
export const preset = styles.active.normal;
export const shadow = lightText(preset.text) ? 0x000000 : 0xffffff;
export const inkFor = (look: Look) => parseInt(look.text.slice(1), 16);
export const paneAlpha = (state: Interaction) => state === 'pressed' ? 0.78 : state === 'disabled' ? 0.85 : 1;
export const maskColor = (look: Look) => Math.round(255 * (1 - look.emphasis / 100)) * 0x010101;
