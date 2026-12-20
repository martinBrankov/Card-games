import { defaultFilterVert, FillGradient, Filter, GlProgram, Graphics, Texture } from 'pixi.js';
import { belotGlass } from '../../../../shared/gameSkin';
import type { ControlState } from './theme';

export const ink = 0x14151a;
export type Material = 'clear' | 'gold' | 'danger';

// Sample the already-rendered scene only inside the rounded glass. Backdrop UVs
// share the filter input's padded texture. Keep the text outside this pass.
let frost: Filter | undefined;
export function frostSurface(surface: Graphics) {
    frost ??= new Filter({
        blendRequired: true,
        resolution: 'inherit',
        antialias: 'on',
        resources: { uBackTexture: Texture.EMPTY },
        glProgram: GlProgram.from({
            vertex: defaultFilterVert,
            fragment: `
                in vec2 vTextureCoord;
                out vec4 finalColor;
                uniform sampler2D uTexture;
                uniform sampler2D uBackTexture;
                uniform highp vec4 uInputSize;
                uniform vec4 uInputClamp;
                void main() {
                    vec4 face = texture(uTexture, vTextureCoord);
                    vec3 scene = vec3(0.);
                    for (int i = 0; i < 16; ++i) {
                        float a = float(i) * 2.399963;
                        vec2 d = vec2(cos(a), sin(a)) * sqrt(float(i)) * 2.2 * uInputSize.zw;
                        scene += texture(uBackTexture, clamp(vTextureCoord + d, uInputClamp.xy, uInputClamp.zw)).rgb;
                    }
                    float cover = max(face.a, smoothstep(0., .52, face.a));
                    finalColor = vec4(face.rgb + scene * (cover - face.a) / 16., cover);
                }`,
        }),
    });
    surface.filters = [frost];
}

let gloss: FillGradient | undefined;

/** Reusable vector finish, also usable on controls drawn into a larger HUD. */
export function glassFace(g: Graphics, x: number, y: number, w: number, h: number,
    material: Material = 'clear', state: ControlState = 'normal', selected = false) {
    if (w < 2 || h < 2) return;
    if (belotGlass) return tableGlass(g, x, y, w, h, material, state, selected);
    const r = Math.min(12, w / 2, h / 2);
    const pressed = state === 'pressed';
    const color = material === 'gold' ? 0xffbd42 : material === 'danger' ? 0xff998f : 0xffffff;
    const alpha = material === 'clear' ? (pressed ? 0.51 : state === 'hover' ? 0.78 : 0.65) : 0.94;
    g.roundRect(x, y, w, h, r).fill({ color, alpha });
    gloss ??= new FillGradient({
        type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
        colorStops: ['#ffffff80', '#ffffff25', '#ffffff00', '#ffffff06', '#ffffff38']
            .map((color, i) => ({ color, offset: [0, 0.23, 0.5, 0.85, 1][i] })),
    });
    if (!pressed) g.roundRect(x, y, w, h, r).fill(gloss);
    for (let i = 0; i < 5; i++) {
        const d = 0.6 + i;
        if (d >= r) break;
        g.roundRect(x + d, y + d, w - 2 * d, h - 2 * d, r - d)
            .stroke({ color: pressed ? 0x473b32 : 0xffffff, alpha: i ? 0.22 / i : 0.9, width: 1.15 });
    }
    const top = pressed ? y + h - 1 : y + 1;
    g.moveTo(x + r, top).lineTo(x + w - r, top).stroke({ width: 1.4, color: 0xffffff, alpha: 0.88 });
    if (selected) g.roundRect(x + 2, y + 2, w - 4, h - 4, r - 2).stroke({ width: 2, color: 0xae6510 });
}

// The felt is almost black near the rail. Lift the transmitted green while
// leaving the blurred background visible through the centre of each lens.
let reflection: FillGradient | undefined;
function tableGlass(g: Graphics, x: number, y: number, w: number, h: number,
    material: Material, state: ControlState, selected: boolean) {
    const radius = Math.min(11, h * 0.29, w * 0.215);
    const pressed = state === 'pressed';
    const gold = material === 'gold';
    const color = gold ? 0xffb400 : material === 'danger' ? 0xff9689 : 0xc0ffd3;
    const alpha = gold ? 0.97 : state === 'hover' ? 0.71 : pressed ? 0.49 : 0.565;
    g.roundRect(x, y, w, h, radius).fill({ color, alpha });
    reflection ??= new FillGradient({
        type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
        colorStops: ['#ffffffa1', '#ffffff32', '#ffffff00', '#ffffff1a', '#ffffff78']
            .map((color, i) => ({ color, offset: [0, 0.23, 0.54, 0.81, 1][i] })),
    });
    if (!pressed) g.roundRect(x, y, w, h, radius).fill(reflection);
    // Graduated internal reflections, including the corners and side edges.
    for (let i = 0; i < 9 && i + 1 < radius; i++) {
        const d = i + 0.65;
        g.roundRect(x + d, y + d, w - 2 * d, h - 2 * d, radius - d)
            .stroke({ color: pressed && i ? 0x254930 : gold ? 0xfff6cd : 0xf6fff9,
                alpha: i ? 0.34 * Math.exp(-i / 4.2) : 0.84, width: i ? 1.1 : 1.28 });
    }
    if (selected) g.roundRect(x + 2, y + 2, w - 4, h - 4, radius - 2).stroke({ width: 2, color: 0xae6510 });
}
