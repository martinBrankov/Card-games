/**
 * Frosted-glass control styles (Glass Lab presets): twelve looks for three modes × four interactions,
 * and the pure helpers that turn a look into colours. No state and no storage: the page reads the
 * player's saved preset (core/glassPreference.ts) and hands it to the parts through the theme (`UiLook`).
 */
// Width is stored in tenths of a pixel so shared links use integers.
export const legacyEffects = {
    strokeWidth: 3, strokeAlpha: 100, strokeColor: 'auto',
    shadowBlur: 1, shadowX: 0, shadowY: 1, shadowAlpha: 85, shadowColor: 'auto',
};
const legacyDefaults = { ...legacyEffects, blur: 6, white: 30, radius: 5, text: '#101013', textAlpha: 100 };
const defaults = { ...legacyDefaults, textAlpha: 70, shadowAlpha: 40 };
const settingsVersion = 3;
const color = /^#[0-9a-f]{6}$/i;
export const modes = ['active', 'selected', 'inactive'] as const;
export const interactions = ['normal', 'hover', 'pressed', 'disabled'] as const;
export type Mode = typeof modes[number];
export type Interaction = typeof interactions[number];
export type Look = typeof defaults & { opacity: number; emphasis: number };
export type Styles = Record<Mode, Record<Interaction, Look>>;

export function makeStyles(base?: typeof defaults): Styles {
    return buildStyles(base, settingsVersion);
}

function buildStyles(base: typeof defaults | undefined, version: number): Styles {
    const group = (mode: Mode) => {
        const look = (state: Interaction) => ({
            ...defaults,
            shadowAlpha: state === 'pressed' || state === 'disabled' ? 30 : defaults.shadowAlpha,
            textAlpha: state === 'disabled' && version >= 3 ? 28 : defaults.textAlpha,
            ...base,
            opacity: state === 'disabled' ? (version >= 3 ? 90 : 78) : mode === 'inactive' ? 80 : 100,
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
        && [value.strokeColor, value.shadowColor].every(c => c === 'auto' || (typeof c === 'string' && color.test(c)))
        && valid(value.strokeWidth, 0, 30) && valid(value.strokeAlpha, 0, 100)
        && valid(value.shadowX, -10, 10) && valid(value.shadowY, -10, 10)
        && valid(value.shadowBlur, 0, 20) && valid(value.shadowAlpha, 0, 100)
        && valid(value.textAlpha, 0, 100) && valid(value.opacity, 10, 100) && valid(value.emphasis, 0, 100);
}

/** Styles from a saved JSON value (upgrading presets of older editors); the defaults when it is not valid. */
export function parseGlassStyles(saved: any): Styles {
    try {
        if (saved) {
            // Upgrade untouched states from older editors, preserving custom looks.
            const version = saved.version ?? 1;
            const previous = version < settingsVersion ? buildStyles(version === 1 ? legacyDefaults : undefined, version) : null;
            const current = makeStyles();
            for (const mode of modes) for (const state of interactions) {
                const look = saved[mode]?.[state];
                if (!look) continue;
                const restored = { ...legacyEffects, textAlpha: legacyDefaults.textAlpha, ...look };
                const untouched = previous && Object.entries(previous[mode][state])
                    .every(([field, value]) => restored[field] === value);
                saved[mode][state] = untouched ? current[mode][state] : restored;
            }
            if (modes.every(mode => interactions.every(state => validLook(saved[mode]?.[state])))) {
                return { active: saved.active, selected: saved.selected, inactive: saved.inactive };
            }
        }
        // A single saved preset from the original editor applied to every state.
        const legacy = { ...legacyEffects, textAlpha: legacyDefaults.textAlpha, ...saved };
        if (saved && validLook({ ...legacy, opacity: 100, emphasis: 0 })) return makeStyles(legacy);
    } catch { /* Storage may be disabled or corrupt. */ }
    return makeStyles();
}

/** The value to save for `styles` (parseGlassStyles reads it back). */
export function glassStylesValue(styles: Styles) {
    return { ...styles, version: settingsVersion };
}

export function lightText(hex: string) {
    const n = parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) >= 145;
}

export function effectColors(look: Look) {
    return {
        stroke: look.strokeColor === 'auto' ? look.text : look.strokeColor,
        shadow: look.shadowColor === 'auto' ? (lightText(look.text) ? '#000000' : '#ffffff') : look.shadowColor,
    };
}

export function cssEffects(look: Look, alpha = 1) {
    const colors = effectColors(look);
    const tint = (hex: string, percent: number) => hex + Math.round(255 * alpha * percent / 100).toString(16).padStart(2, '0');
    return {
        stroke: look.strokeWidth / 10 + 'px ' + tint(colors.stroke, look.strokeAlpha),
        shadow: [look.shadowX, look.shadowY, look.shadowBlur].map(n => n + 'px').join(' ') + ' ' + tint(colors.shadow, look.shadowAlpha),
    };
}

/** The resting look of a control: the preset the whole glass UI is keyed to. */
export const presetOf = (styles: Styles) => styles.active.normal;
// A large reading surface needs more contrast than a single control.
export const dialogWhiteOf = (preset: Look) => Math.min(80, 38 + preset.white * .55);
export const inkFor = (look: Look) => parseInt(look.text.slice(1), 16);
export const rimStrength = (state: Interaction) => state === 'disabled' ? 0.4 : 1;
export const paneAlpha = (state: Interaction) => state === 'pressed' ? 0.78 : state === 'disabled' ? 0.85 : 1;
export const maskColor = (look: Look) => Math.round(255 * (1 - look.emphasis / 100)) * 0x010101;
