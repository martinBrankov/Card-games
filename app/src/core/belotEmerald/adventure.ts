import { FillGradient, Texture } from 'pixi.js';
import type { Colours } from '../../elements/base/look';

// Night sky, reflected light and the two ends of the enamel button gradient.
const tones: Record<string, [number, number, number, number]> = {
    'star-voyage': [0x100f32, 0x7deaff, 0x2269ae, 0x16205c],
    'pirate-seas': [0x041f30, 0x7ef6e6, 0x167f89, 0x064057],
    'sky-bridges': [0x102536, 0x83f6f2, 0x267d98, 0x153753],
    'dragon-rider': [0x280f1b, 0xffb05c, 0xbb4522, 0x61132a],
    'dino-valley': [0x092822, 0xc3ee69, 0x50852d, 0x104633],
    'reef-hunter': [0x031f38, 0x55efea, 0x007e9f, 0x083b6e],
    'lost-island': [0x052a2c, 0x85f3cb, 0x138769, 0x09464b],
    'my-kingdom': [0x151633, 0xffda86, 0x5e4d9b, 0x26245c],
    'ridge-rally': [0x23151b, 0xffb35d, 0xb54a19, 0x6a201a],
    'eagle-flight': [0x092138, 0x90f4ed, 0x277c9b, 0x0d355e],
    'last-light': [0x21142b, 0xffb189, 0xaf4934, 0x5c223f],
    'wild-west': [0x291813, 0xffce81, 0x9c5321, 0x572316],
    'super-rabbit': [0x0c2a24, 0xc9f26b, 0x4f9a2f, 0x14502f],
    savanna: [0x281a11, 0xffdc86, 0xa6641b, 0x5c2810],
};

function gradient(colors: number[]) {
    return new FillGradient({
        type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
        colorStops: colors.map((color, i) => ({ color, offset: i / (colors.length - 1) })),
    });
}

/** Games without a 2:1 panorama yet (samurai's is 8:3): their dialogs have no picture, and none is asked for (a 404). */
export const NO_PANORAMA: readonly string[] = ['arrow-cube', 'samurai'];

/** The wide picture of a game for its menu (also Belot's own HTML one). */
export const panoramaOf = (id: string) => './lobby/banners/small/' + id + '-panorama.webp';

/** Prepare just this game's 2:1 banner once. Its lower edge fades into the panel behind the heading. */
export async function adventureTheme(id: string, world?: Colours['world']) {
    const [night, accent, light, dark] = world ?? tones[id] ?? tones['pirate-seas'];
    const art = new Image();
    const has = !NO_PANORAMA.includes(id);
    if (has) art.src = panoramaOf(id);
    const loaded = has && (await art.decode().then(() => true, () => false));
    let panorama: Texture | undefined;
    if (loaded) {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const c = canvas.getContext('2d')!;
        c.drawImage(art, 0, 0, 1024, 512);
        const fade = c.createLinearGradient(0, 0, 0, 512);
        fade.addColorStop(.38, '#fff');
        fade.addColorStop(.55, '#ffffffcf');
        fade.addColorStop(.78, '#ffffff25');
        fade.addColorStop(1, '#ffffff00');
        c.globalCompositeOperation = 'destination-in';
        c.fillStyle = fade;
        c.fillRect(0, 0, 1024, 512);
        panorama = Texture.from(canvas, true);
        panorama.source.autoGenerateMipmaps = true;
    }
    return {
        dialog: gradient([dark, night, world ? 0x0a0a0c : 0x060e1a]),
        adventure: { panorama, accent, action: gradient([light, dark]) },
    };
}
