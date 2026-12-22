import * as T from 'three';
import type { Mode } from './world';

const art = './asset-packs/adventures/art/';
const tau = Math.PI * 2;

// The two nearer silhouettes sit outside the playable 60 m disc. The final
// two values are the sky colour above the painting and its initial heading.
const landscapes = {
    lion:    ['plateau', 'grove',   0xb14826, 0.79],
    west:    ['mesa',    'arch',    0x1465b4, 0.48],
    city:    ['ruins',   'factory', 0x572451, 0.43],
    eagle:   ['falls',   'lake',    0x207ec7, 0.54],
    jeep:    ['arch',    'mesa',    0x2184d7, 0.64],
    kingdom: ['palace',  'hamlet',  0x4090d5, 0.65],
    island:  ['karst',   'palms',   0x0d73bf, 0.50],
    shark:   ['shelf',   'coral',   0x0ca5c3, 0.47],
    dino:    ['volcano', 'ferns',   0x449aca, 0.54],
    dragon:  ['alpine',  'tower',   0x2d80c5, 0.52],
    pirate:  ['karst',   'palms',   0x0d65bb, 0.56],
    space:   ['',        '',        0x08051b, 0.55],
} as const satisfies Record<Mode, readonly [string, string, number, number]>;

/**
 * The sky surrounds the camera. Project a world ray per pixel instead of stretching
 * a screen rectangle. Overlap the two edges, with continuous derivatives so
 * that the wrap at ±π cannot select the coarsest mip level for one column.
 */
function sky(map: T.Texture, mode: Mode) {
    const [, , zenith, heading] = landscapes[mode];
    const space = mode === 'space', sea = mode === 'pirate';
    const material = new T.ShaderMaterial({
        uniforms: {
            panorama: { value: map }, zenith: { value: new T.Color(zenith) },
            turns: { value: sea ? 4 : 6 }, heading: { value: heading },
            height: { value: space ? 1.16 : sea ? 0.52 : 0.298 },
            parallax: { value: sea || space ? 0 : 1 / 152 },
            horizon: { value: space ? 0.69 : sea ? 0.065 : mode === 'dragon' ? 0.42 : 0.31 },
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
            uniform sampler2D panorama;
            uniform vec3 zenith;
            uniform float turns, heading, height, horizon, parallax;
            varying vec3 ray;
            void main() {
                vec2 d = normalize(ray.xz);
                float u = atan(d.x, -d.y) * turns / 6.28318530718;
                float elevation = atan(ray.y, length(ray.xz)) + atan(cameraPosition.y * parallax);
                float v = elevation / height + horizon;
                float x = fract(u + heading) * .92;
                vec2 slope = vec2(-d.y, d.x) * (.92 * turns / 6.28318530718);
                vec2 dx = vec2(dot(slope, dFdx(d)), dFdx(v));
                vec2 dy = vec2(dot(slope, dFdy(d)), dFdy(v));
                vec3 rgb = textureGrad(panorama, vec2(x, v), dx, dy).rgb;
                if (x < .08) {
                    vec3 edge = textureGrad(panorama, vec2(x + .92, v), dx, dy).rgb;
                    rgb = mix(edge, rgb, smoothstep(0., .08, x));
                }
                // Outside the painted band use sky colour, never a streaked edge texel.
                rgb = mix(zenith, rgb, smoothstep(0., .075, v) * (1. - smoothstep(.87, 1., v)));
                gl_FragColor = vec4(rgb, 1.);
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -20;
    return mesh;
}

/** One draw per depth. Curved panels stay anchored to the map when the
 * player moves, climbs or orbits. Empty gaps expose the farther scenery. */
function ridge(map: T.Texture, near: boolean, mode: Mode) {
    const radius = near ? 103 : 156;
    const count = near ? 10 : 8;
    const colors: number[] = [];
    const rows = [0, 0.12, 0.21, 0.32, 1];
    const positions: number[] = [], uvs: number[] = [], faces: number[] = [];
    const size = mode === 'eagle' || mode === 'pirate' ? 0.74 : mode === 'city' || mode === 'shark' ? 1.13 : 1;
    for (let i = 0; i < count; i++) {
        const heading = tau * i / count + (near ? -0.242 : 0.308);
        const span = (near ? 0.315 : 0.46) * (1 + 0.16 * Math.sin(i * 7.72));
        const height = radius * span * (map.image.height / map.image.width) * size * (1 + 0.14 * Math.cos(i * 2.82));
        // Sink the foot into the terrain. Only the bottom strip descends
        // below the surface, even when seen from high above the valley.
        const base = mode === 'eagle' || mode === 'pirate' || mode === 'island' ? 0.16 : 0.28;
        for (let j = 0; j <= 24; j++) {
            const u = j / 24;
            const angle = heading + (u - 0.5) * span;
            const x = radius * Math.sin(angle), z = -radius * Math.cos(angle);
            const edge = T.MathUtils.smoothstep(Math.min(u, 1 - u), 0.02, 0.15);
            for (const v of rows) {
                const k = positions.length / 3;
                const y = (v - base) * height - Math.max(base - v, 0) * (near ? 42 : 88);
                positions.push(x, y - (1 - edge) * height * 0.15, z);
                uvs.push(i % 2 ? 1 - u : u, v);
                colors.push(1, 1, 1, edge * T.MathUtils.smoothstep(v, 0.115, 0.32));
                const prev = k - rows.length;
                if (j && v) faces.push(prev - 1, k - 1, prev, prev, k - 1, k);
            }
        }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
    geo.setIndex(faces);
    const mat = new T.MeshBasicMaterial({
        map, vertexColors: true, fog: false, transparent: true, depthWrite: false,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.renderOrder = near ? -8 : -9;
    return mesh;
}

export class Horizon {
    private layers: T.Mesh<T.BufferGeometry, T.Material>[] = [];
    private maps: T.Texture[] = [];
    private dead = false;
    constructor(private scene: T.Scene, mode: Mode, invalidate: () => void) {
        const loader = new T.TextureLoader();
        const [middle, close, color] = landscapes[mode];
        scene.background = new T.Color(color);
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
        const file = mode === 'pirate' ? './asset-packs/gold/games/pirate-seas/horizon.webp'
            : art + (mode === 'space' ? 'depth/nebula' : mode) + '.webp';
        add(file, map => sky(map, mode));
        if (middle) add(art + 'depth/' + middle + '.webp', map => ridge(map, false, mode));
        if (close) add(art + 'depth/' + close + '.webp', map => ridge(map, true, mode));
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
