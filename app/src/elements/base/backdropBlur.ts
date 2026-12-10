import { Filter, Graphics, blendTemplateVert } from 'pixi.js';

/**
 * Blurs what is behind it, inside its own shape: a weighted 7 × 7 sample of the back texture (what was drawn
 * before), `spread` texels apart, kept only where the shape is (its alpha). WebGL only – on another renderer
 * Pixi skips the filter and the shape shows nothing. Needs the renderer's back buffer (`useBackBuffer: true`,
 * set in `core/Stage`); without it Pixi skips it as well.
 */
const FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uBackTexture;
uniform highp vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uSpread;

void main(void)
{
    float shape = texture(uTexture, vTextureCoord).a;
    if (shape <= 0.0) {
        finalColor = vec4(0.0);
        return;
    }
    vec2 texel = uInputSize.zw * uSpread;
    vec4 sum = vec4(0.0);
    float total = 0.0;
    for (int x = -3; x <= 3; x++) {
        for (int y = -3; y <= 3; y++) {
            float w = exp(-float(x * x + y * y) / 5.0);
            vec2 at = clamp(vTextureCoord + vec2(float(x), float(y)) * texel, uInputClamp.xy, uInputClamp.zw);
            sum += texture(uBackTexture, at) * w;
            total += w;
        }
    }
    finalColor = (sum / total) * shape;
}
`;

const filters = new Map<number, Filter>();

/** One shared filter per spread (texels between samples). */
function backdropFilter(spread: number): Filter {
    let filter = filters.get(spread);
    if (!filter) {
        filter = Filter.from({
            gl: { vertex: blendTemplateVert, fragment: FRAGMENT, name: 'backdrop-blur' },
            resources: { backdropUniforms: { uSpread: { value: spread, type: 'f32' } } },
            blendRequired: true,
            padding: Math.ceil(spread * 3),
        });
        filters.set(spread, filter);
    }
    return filter;
}

/**
 * A rounded rectangle that shows the scene behind it blurred (the frosted glass under a glass button): nothing
 * outside the rectangle is touched. `blur` = the reach of the blur, px (on a 2× screen twice as many texels).
 */
export class BackdropBlur extends Graphics {
    constructor(blur: number) {
        super();
        this.label = 'backdrop-blur';
        this.filters = [backdropFilter(Math.max(0.5, blur / 3))];
    }

    /** The shape: `width` × `height` from (0, 0), corners of `radius`. */
    setShape(width: number, height: number, radius: number): void {
        this.clear()
            .roundRect(0, 0, width, height, Math.min(radius, width / 2, height / 2))
            .fill(0xffffff);
    }
}
