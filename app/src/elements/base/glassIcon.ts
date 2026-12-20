import { effectColors, type Look } from '../../../../shared/glassSettings';
import { Color, defaultFilterVert, Filter, GlProgram, type Container } from 'pixi.js';

const shadows = new WeakMap<Look, Filter>();

// Sample the icon alone. A displaced, softened alpha mask leaves the original
// path and its holes intact, even when the caption has a thick stroke.
function shadowFilter(look: Look) {
    return new Filter({
        resolution: 'inherit', antialias: 'on',
        padding: Math.ceil(Math.max(Math.abs(look.shadowX), Math.abs(look.shadowY)) + look.shadowBlur + 2),
        resources: {
            relief: {
                uOffset: { value: [look.shadowX, look.shadowY], type: 'vec2<f32>' },
                uSoftness: { value: look.shadowBlur, type: 'f32' },
                uStrength: { value: look.shadowAlpha / 100, type: 'f32' },
                uTint: { value: new Color(effectColors(look).shadow).toRgbArray(), type: 'vec3<f32>' },
            },
        },
        glProgram: GlProgram.from({
            vertex: defaultFilterVert,
            fragment: `
                in vec2 vTextureCoord;
                out vec4 finalColor;
                uniform sampler2D uTexture;
                uniform highp vec4 uInputSize;
                uniform vec4 uInputClamp;
                uniform vec2 uOffset;
                uniform float uSoftness;
                uniform float uStrength;
                uniform vec3 uTint;
                float mask(vec2 uv) {
                    return texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw)).a;
                }
                void main() {
                    vec4 icon = texture(uTexture, vTextureCoord);
                    vec2 uv = vTextureCoord - uOffset * uInputSize.zw;
                    vec2 d = uSoftness * .7 * uInputSize.zw;
                    float a = mask(uv) * 4.;
                    a += 2. * (mask(uv + vec2(d.x,0.)) + mask(uv - vec2(d.x,0.))
                             + mask(uv + vec2(0.,d.y)) + mask(uv - vec2(0.,d.y)));
                    a += mask(uv + d) + mask(uv - d) + mask(uv + vec2(d.x,-d.y)) + mask(uv - vec2(d.x,-d.y));
                    finalColor = icon + vec4(uTint, 1.) * (a / 16. * uStrength * (1. - icon.a));
                }`,
        }),
    });
}

export function glassIcon(icon: Container, look?: Look) {
    if (!look?.shadowAlpha) {
        if (icon.filters?.length) icon.filters = null;
        return;
    }
    let filter = shadows.get(look);
    if (!filter) {
        filter = shadowFilter(look);
        shadows.set(look, filter);
    }
    if (icon.filters?.[0] !== filter) icon.filters = [filter];
}
