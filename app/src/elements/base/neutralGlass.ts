import { maskColor, rimStrength, type Interaction, type Look } from './glassStyles';
import { defaultFilterVert, Filter, GlProgram, Graphics, Texture } from 'pixi.js';

// Shared by the preview and live controls. The only source of chroma is the scene already drawn behind the lens.
export function glassFilter(look: Look, dialog?: 'light' | 'smoke', state: Interaction = 'normal') {
    // Dialogs already have a blurred scene underneath. Keep large passes inexpensive.
    const samples = dialog ? 12 : 48;
    return new Filter({
        blendRequired: true, antialias: 'on', resolution: 'inherit',
        resources: {
            uBackTexture: Texture.EMPTY,
            lens: {
                uBlur: { value: look.blur, type: 'f32' },
                uWhite: { value: look.white / 100, type: 'f32' },
                uRim: { value: rimStrength(state), type: 'f32' },
                uRadius: { value: look.radius, type: 'f32' },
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
                uniform highp vec4 uOutputFrame;
                uniform float uBlur;
                uniform float uWhite;
                uniform float uRadius;
                uniform float uRim;
                void main() {
                    vec2 halfSize = uOutputFrame.zw * .5;
                    vec2 p = vTextureCoord * uInputSize.xy - halfSize;
                    float radius = min(uRadius, min(halfSize.x, halfSize.y));
                    vec2 q = abs(p) - halfSize + radius;
                    float edge = radius - length(max(q,0.)) - min(max(q.x,q.y),0.);
                    vec2 uv = vTextureCoord - p / halfSize * exp(-max(edge,0.)*.29) * 3. * uInputSize.zw;
                    vec3 scene = vec3(0.);
                    for (int i = 0; i < ${samples}; ++i) {
                        float angle = float(i) * 2.399963;
                        vec2 offset = vec2(cos(angle),sin(angle)) * sqrt(float(i)/${samples}.) * uBlur;
                        scene += texture(uBackTexture, clamp(uv + offset * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)).rgb;
                    }
                    float y = p.y / halfSize.y;
                    vec3 glass = mix(scene / ${samples}., vec3(1.), uWhite);
                    ${dialog === 'smoke' ? 'glass *= .32;' : ''}
                    float rim = .49 * exp(-max(edge,0.)*.33) + .38 * (1.-smoothstep(.5,1.5,edge));
                    float sheen = .25 * pow(max(-y,0.),2.) + .13 * pow(max(y,0.),3.);
                    ${dialog ? 'sheen *= .58; rim *= .78;' : ''}
                    vec4 shape = texture(uTexture,vTextureCoord);
                    float mask = shape.a;
                    float emphasis = mask - shape.r;
                    rim += emphasis * (.18 + .6 * (1.-smoothstep(2.,3.,edge)));
                    finalColor = vec4(mix(glass,vec3(1.),min(.96,rim*uRim+sheen))*mask,mask);
                }`,
        }),
    });
}

/** A pane with its own glass filter (Glass Lab, the page's controls); `set` gives it a size and a look. */
export function neutralGlass(look: Look) {
    const pane = new Graphics();
    const filter = glassFilter(look);
    pane.filters = [filter];
    return {
        pane,
        set(width: number, height: number, look: Look, state: Interaction) {
            const { blur, white, radius } = look;
            Object.assign(filter.resources.lens.uniforms, { uBlur: blur, uWhite: white / 100, uRadius: radius, uRim: rimStrength(state) });
            pane.clear().roundRect(0, 0, width, height, radius).fill(maskColor(look));
        },
    };
}
