import { defaultFilterVert, Filter, GlProgram, Graphics, Texture } from 'pixi.js';

// Lab prototype. The only source of chroma is the scene already drawn behind the lens.
export function neutralGlass() {
    const pane = new Graphics();
    const filter = new Filter({
        blendRequired: true, antialias: 'on', resolution: 'inherit',
        resources: {
            uBackTexture: Texture.EMPTY,
            lens: {
                uBlur: { value: 12, type: 'f32' },
                uWhite: { value: 0.47, type: 'f32' },
                uRadius: { value: 11, type: 'f32' },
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
                void main() {
                    vec2 halfSize = uOutputFrame.zw * .5;
                    vec2 p = vTextureCoord * uInputSize.xy - halfSize;
                    vec2 q = abs(p) - halfSize + uRadius;
                    float edge = uRadius - length(max(q,0.)) - min(max(q.x,q.y),0.);
                    vec2 uv = vTextureCoord - p / halfSize * exp(-max(edge,0.)*.29) * 3. * uInputSize.zw;
                    vec3 scene = vec3(0.);
                    for (int i = 0; i < 48; ++i) {
                        float angle = float(i) * 2.399963;
                        vec2 offset = vec2(cos(angle),sin(angle)) * sqrt(float(i)/48.) * uBlur;
                        scene += texture(uBackTexture, clamp(uv + offset * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)).rgb;
                    }
                    float y = p.y / halfSize.y;
                    vec3 glass = mix(scene / 48., vec3(1.), uWhite);
                    float rim = .49 * exp(-max(edge,0.)*.33) + .38 * (1.-smoothstep(.5,1.5,edge));
                    float sheen = .25 * pow(max(-y,0.),2.) + .13 * pow(max(y,0.),3.);
                    float mask = texture(uTexture,vTextureCoord).a;
                    finalColor = vec4(mix(glass,vec3(1.),min(.96,rim+sheen))*mask,mask);
                }`,
        }),
    });
    pane.filters = [filter];
    return {
        pane,
        set(width: number, height: number, blur: number, white: number, radius: number) {
            Object.assign(filter.resources.lens.uniforms, { uBlur: blur, uWhite: white, uRadius: radius });
            pane.clear().roundRect(0, 0, width, height, radius).fill(0xffffff);
        },
    };
}
