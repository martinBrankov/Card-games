import * as T from 'three';
import type { Mode } from './world';

const art = './asset-packs/adventures/art/';

// One full turn per painting. The last two numbers are the opening bearing
// in turns and the height of the ground/water line measured from the top.
const settings = {
    eagle:   [0x1669bd, 0.155, 200],
    lion:    [0x8c332b, 0.177, 198],
    west:    [0x075cbb, 0.088, 188],
    jeep:    [0x196ec1, 0.137, 175],
    island:  [0x0872c7, 0.137, 206],
    pirate:  [0x096bbb, 0.117, 187],
    shark:   [0x06abd3, 0.144, 191],
    city:    [0x52254e, 0.096, 199],
    kingdom: [0x3273b3, 0.165, 201],
    dragon:  [0x266cc2, 0.164, 212],
    dino:    [0x326dc5, 0.154, 213],
    space:   [0x03051a, 0.136, 114],
} as const satisfies Record<Mode, readonly [number, number, number]>;

// Individual landmarks occupy a single place on the map. No mirrored copies.
// The lake has real wooded islets instead of a second painted shoreline.
type Landmark = [image: string, angle: number, radius: number, width: number];
const details: Partial<Record<Mode, Landmark[]>> = {
    lion: [['grove', -0.44, 99, 32], ['plateau', 2.98, 137, 54]],
    city: [['ruins', 0.29, 130, 45], ['factory', -1.86, 101, 28]],
    west: [['mesa', -0.33, 143, 49]],
    jeep: [['mesa', 2.35, 136, 56]],
    island: [['palms', -0.32, 99, 36], ['ferns', 1.94, 122, 35]],
    pirate: [['palms', 2.37, 127, 37]],
    dino: [['ferns', 0.42, 103, 34]],
    kingdom: [['hamlet', -0.38, 118, 45], ['tower', 2.31, 134, 43]],
    dragon: [['tower', -0.36, 124, 48]],
    shark: [['coral', -0.35, 98, 38], ['shelf', 2.37, 128, 45]],
};

/** Intersect the actual view ray with one continuous cylinder. The joined
 * artwork is already cyclic. RepeatWrapping filters across its last texel
 * and textureGrad avoids a mip discontinuity at the atan branch cut. */
function sky(map: T.Texture, mode: Mode, deep?: T.Texture) {
    const [zenith, heading, line] = settings[mode];
    const space = mode === 'space';
    map.wrapS = T.RepeatWrapping;
    const material = new T.ShaderMaterial({
        uniforms: {
            panorama: { value: map }, zenith: { value: new T.Color(zenith) },
            stars: { value: deep ?? null },
            heading: { value: heading }, horizon: { value: 1 - line / 232 },
            height: { value: space ? 0.39 : mode === 'dragon' ? 0.32 : 0.274 },
            radius: { value: space ? 0 : mode === 'eagle' ? 230 : mode === 'dragon' ? 172 : 245 },
        },
        depthTest: false,
        depthWrite: false,
        vertexShader: `
            varying vec3 ray;
            void main() {
                vec2 scale = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
                ray = vec3(position.xy / scale, -1.) * mat3(viewMatrix);
                gl_Position = vec4(position.xy, 1., 1.);
            }`,
        fragmentShader: `
            uniform sampler2D panorama, stars;
            uniform vec3 zenith;
            uniform float heading, height, horizon, radius;
            varying vec3 ray;
            void main() {
                vec2 d = normalize(ray.xz);
                float rise = ray.y / length(ray.xz);
                if (radius > 0.) {
                    vec2 p = cameraPosition.xz;
                    float b = dot(p, d);
                    float t = sqrt(b*b + radius*radius - dot(p,p)) - b;
                    d = (p + d * t) / radius;
                    rise = (cameraPosition.y + t * rise) / radius;
                } else {
                    rise += .06 + .085 * d.x;
                }
                float u = atan(d.x, -d.y) / 6.28318530718 + heading;
                float v = horizon + atan(rise) / height;
                // Keep the bottom of the painting under the terrain's fade
                // even at maximum altitude. Never paint sky below the ground.
                if (radius > 0. && v < horizon) v = horizon * exp((v-horizon)/horizon);
                vec2 slope = vec2(-d.y, d.x) / 6.28318530718;
                vec2 dx = vec2(dot(slope, dFdx(d)), dFdx(v));
                vec2 dy = vec2(dot(slope, dFdy(d)), dFdy(v));
                vec3 rgb = textureGrad(panorama, vec2(u, v), dx, dy).rgb;
                float mask = 1. - smoothstep(.895, 1., v);
                vec3 base = zenith;
                if (radius == 0.) {
                    // Project the star field onto the lower hemisphere once.
                    vec3 dir = normalize(ray);
                    vec2 uv = .5 + .49 * dir.xz / (1. - min(dir.y, 0.));
                    base += texture2D(stars, uv).rgb * .45 * (1. - smoothstep(-.05, .09, dir.y));
                    mask *= smoothstep(0., .24, v);
                }
                gl_FragColor = vec4(mix(base, rgb, mask), 1.);
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -20;
    return mesh;
}

function landmark(map: T.Texture, [, angle, radius, width]: Landmark) {
    const height = width * map.image.height / map.image.width;
    const geometry = new T.PlaneGeometry(width, height, 24, 8);
    const pos = geometry.attributes.position;
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
        const u = geometry.attributes.uv.getX(i), v = geometry.attributes.uv.getY(i);
        const a = angle + pos.getX(i) / radius;
        const edge = T.MathUtils.smoothstep(Math.min(u, 1 - u), 0.02, 0.15);
        const y = height * (v - 0.27) - Math.max(0, 0.27 - v) * 55;
        pos.setXYZ(i, radius * Math.sin(a), y, -radius * Math.cos(a));
        colors.push(1, 1, 1, edge * T.MathUtils.smoothstep(v, 0.12, 0.33));
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({
        map, vertexColors: true, fog: false, transparent: true, depthWrite: false,
    }));
    mesh.renderOrder = -8;
    return mesh;
}

export class Horizon {
    private layers: T.Mesh<T.BufferGeometry, T.Material>[] = [];
    private maps: T.Texture[] = [];
    private dead = false;
    constructor(private scene: T.Scene, mode: Mode, invalidate: () => void) {
        const loader = new T.TextureLoader();
        scene.background = new T.Color(settings[mode][0]);
        const add = (file: string, build: (map: T.Texture) => T.Mesh<T.BufferGeometry, T.Material>) => {
            loader.load(file, map => {
                if (this.dead) return map.dispose();
                map.colorSpace = T.SRGBColorSpace;
                map.anisotropy = 4;
                const layer = build(map);
                this.maps.push(map);
                this.layers.push(layer);
                scene.add(layer);
                invalidate();
            });
        };
        let deep: T.Texture | undefined;
        if (mode === 'space') {
            deep = loader.load(art + 'depth/nebula.webp', () => { if (!this.dead) invalidate(); });
            deep.colorSpace = T.SRGBColorSpace;
            this.maps.push(deep);
        }
        add(art + 'orbit/' + mode + '.webp', map => sky(map, mode, deep));
        for (const point of details[mode] ?? []) {
            add(art + 'depth/' + point[0] + '.webp', map => landmark(map, point));
        }
    }
    destroy() {
        this.dead = true;
        this.maps.forEach(map => map.dispose());
        for (const layer of this.layers) {
            this.scene.remove(layer);
            layer.geometry.dispose();
            layer.material.dispose();
        }
    }
}
