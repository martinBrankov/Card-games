import { ASSET_PACKS_URL, loadPackManifest } from './game/assetPacks';

/** The pack of the Emerald table: the players' portraits (a role) and the table's fonts (`fonts/`). */
const PACK = 'emerald';
const FONTS = [
    ['EmeraldManrope', 'Manrope_700Bold.woff', '700'],
    ['EmeraldManrope', 'Manrope_400Regular.woff', '400'],
    ['EmeraldLora', 'Lora_700Bold.woff', '700'],
] as const;

/** The sheet of the four players' portraits (2 × 2), as a URL. */
export async function emeraldPortraits(): Promise<string> {
    return (await loadPackManifest(PACK)).urls.emeraldPortraits;
}

/** The portraits are in the browser's cache: a page that shows them with CSS (Belot) waits for this before it is revealed. */
export async function portraitsReady(): Promise<void> {
    const sheet = new Image();
    sheet.src = await emeraldPortraits();
    await sheet.decode();
}

let fonts: Promise<void> | null = null;
/** Load the table's fonts into the page once (a missing font keeps the fallback font). */
export function loadEmeraldFonts(): Promise<void> {
    fonts ??= Promise.all(FONTS.map(async ([family, file, weight]) => {
        const face = new FontFace(family, `url(${ASSET_PACKS_URL}${PACK}/fonts/${file})`, { weight });
        document.fonts.add(await face.load());
    })).then(() => undefined, (error: unknown) => console.warn('Emerald fonts', error));
    return fonts;
}
