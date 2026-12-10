import { Filter, Graphics, blendTemplateVert } from 'pixi.js';

/**
 * The frosted-glass shader: blurs what was drawn behind it (the back texture) and keeps it only inside its own
 * shape (the shape's alpha). The blur is a Gaussian over a disc of `uRadius` px, sampled along a golden-angle
 * spiral (48 points + the middle: even coverage without a grid's pattern); `uLift` lifts it a little towards
 * white, like frosted glass. WebGL only – on another renderer Pixi skips the filter and the shape shows
 * nothing. Needs the renderer's back buffer (`useBackBuffer: true`, set in `core/Stage`); without it Pixi
 * skips it as well. The filter runs at resolution 1, so its texels are CSS px.
 */
const FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uBackTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uInputClamp;
uniform float uRadius;
uniform float uLift;

const int SAMPLES = 48;
const float GOLDEN_ANGLE = 2.39996323;

void main(void)
{
    float shape = texture(uTexture, vTextureCoord).a;
    if (shape <= 0.0) {
        finalColor = vec4(0.0);
        return;
    }
    vec2 texel = uInputSize.zw;
    float spread = 2.0 * (uRadius * 0.5) * (uRadius * 0.5);
    vec4 sum = texture(uBackTexture, vTextureCoord);
    float total = 1.0;
    for (int i = 0; i < SAMPLES; i++) {
        float r = sqrt((float(i) + 0.5) / float(SAMPLES)) * uRadius;
        float a = float(i) * GOLDEN_ANGLE;
        vec2 at = clamp(vTextureCoord + vec2(cos(a), sin(a)) * r * texel, uInputClamp.xy, uInputClamp.zw);
        float w = exp(-(r * r) / spread);
        sum += texture(uBackTexture, at) * w;
        total += w;
    }
    vec4 color = sum / total;
    // premultiplied: white at this alpha is (a, a, a)
    color.rgb = mix(color.rgb, vec3(color.a), uLift);
    finalColor = color * shape;
}
`;

/** How much the frost lifts the blurred scene towards white. */
const LIFT = 0.06;

const filters = new Map<number, Filter>();

/** One shared filter per blur radius (px). */
function frostFilter(radius: number): Filter {
    let filter = filters.get(radius);
    if (!filter) {
        filter = Filter.from({
            gl: { vertex: blendTemplateVert, fragment: FRAGMENT, name: 'frosted-glass' },
            resources: { frostUniforms: { uRadius: { value: radius, type: 'f32' }, uLift: { value: LIFT, type: 'f32' } } },
            blendRequired: true,
            resolution: 1,
            // the scene this far around the shape is read too, so its edge blurs with what lies next to it
            padding: Math.ceil(radius) + 2,
        });
        filters.set(radius, filter);
    }
    return filter;
}

/**
 * A rounded rectangle that shows the scene behind it blurred (the frosted glass under a glass button): nothing
 * outside the rectangle is touched. `blur` = the blur's radius, px.
 */
export class BackdropBlur extends Graphics {
    constructor(blur: number) {
        super();
        this.label = 'backdrop-blur';
        this.filters = [frostFilter(Math.max(1, blur))];
    }

    /** The shape: `width` × `height` from (0, 0), corners of `radius`. */
    setShape(width: number, height: number, radius: number): void {
        this.clear()
            .roundRect(0, 0, width, height, Math.min(radius, width / 2, height / 2))
            .fill(0xffffff);
    }
}
