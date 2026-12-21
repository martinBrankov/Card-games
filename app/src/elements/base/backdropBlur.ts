import { Filter, GlProgram, Texture, defaultFilterVert } from 'pixi.js';

const SAMPLES = 40;

/**
 * The scene behind a shape, blurred and tinted: a bar over a game's picture stays readable while the picture still
 * shows through (Martin: „зад лентата горе … сложи блър, така че да се размаже бекграунда“). Draw the shape filled
 * with any opaque colour; the filter replaces it with the blurred back buffer mixed with `color` at `alpha`. Needs the
 * renderer's back buffer (`useBackBuffer`) and WebGL, like the glass panes (`neutralGlass.ts`).
 */
export function backdropBlur(color: number, alpha: number, blur = 12): Filter {
    const tint = [(color >> 16) & 255, (color >> 8) & 255, color & 255].map((c) => c / 255);
    return new Filter({
        blendRequired: true,
        resolution: 'inherit',
        resources: {
            uBackTexture: Texture.EMPTY,
            veil: {
                uTint: { value: new Float32Array([...tint, alpha]), type: 'vec4<f32>' },
                uBlur: { value: blur, type: 'f32' },
            },
        },
        glProgram: GlProgram.from({
            vertex: defaultFilterVert,
            fragment: `
                in vec2 vTextureCoord;
                out vec4 finalColor;
                uniform sampler2D uTexture;
                uniform sampler2D uBackTexture;
                uniform highp vec4 uInputSize;
                uniform vec4 uInputClamp;
                uniform vec4 uTint;
                uniform float uBlur;
                void main() {
                    vec3 scene = vec3(0.);
                    for (int i = 0; i < ${SAMPLES}; ++i) {
                        float angle = float(i) * 2.399963;
                        vec2 offset = vec2(cos(angle), sin(angle)) * sqrt(float(i) / ${SAMPLES}.) * uBlur;
                        scene += texture(uBackTexture, clamp(vTextureCoord + offset * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)).rgb;
                    }
                    float mask = texture(uTexture, vTextureCoord).a;
                    finalColor = vec4(mix(scene / ${SAMPLES}., uTint.rgb, uTint.a) * mask, mask);
                }`,
        }),
    });
}
