export const defaults = { blur: 6, white: 30, radius: 5, text: '#101013' };
const key = 'gamuko.glassSettings';
const color = /^#[0-9a-f]{6}$/i;

export function readGlass() {
    try {
        const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
        const valid = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
        if (saved && valid(saved.blur, 0, 24) && valid(saved.white, 0, 85) && valid(saved.radius, 2, 24)
            && typeof saved.text === 'string' && color.test(saved.text)) return saved as typeof defaults;
    } catch { /* Storage may be disabled or corrupt. */ }
    return defaults;
}

export function saveGlass(settings: typeof defaults) {
    localStorage.setItem(key, JSON.stringify(settings));
}

export function lightText(hex: string) {
    const n = parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) >= 145;
}

// Each game loads the last explicitly applied preset once at startup.
export const preset = readGlass();
export const shadow = lightText(preset.text) ? 0x000000 : 0xffffff;
