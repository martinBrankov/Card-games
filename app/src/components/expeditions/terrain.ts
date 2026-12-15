import * as T from 'three';
import { Batch, type V } from '../wild/mesh';
import { box } from './models';
import { land, roadDistance, type Mode } from './world';
// Zenith, horizon, ground, distance silhouettes.
export const palette = {
    dragon: [0x489dd9, 0xffdb9c, 0x80b657, 0x837ca6],
    dino: [0x1699ab, 0xffdf93, 0x79a746, 0x607167],
    island: [0x0096e7, 0xa7fbff, 0xffdf98, 0x35a0a9],
    pirate: [0x2989e3, 0xffdd9b, 0x068fb9, 0x499595],
    kingdom: [0x568bde, 0xffe6c6, 0x97be58, 0x838fb6],
    jeep: [0x1d7bc2, 0xffd480, 0xcd7246, 0xad5947],
    city: [0x110e31, 0xb35e8c, 0x35314a, 0x302a4b],
    west: [0x419ee9, 0xffcc88, 0xe49251, 0xa14a39],
    lion: [0xf17c41, 0xffde87, 0xdeb14b, 0x8c5841],
    eagle: [0x368fcb, 0xe1eaff, 0x168694, 0x456d84],
    space: [0x050723, 0x382865, 0x111028, 0x413b8c],
    shark: [0x39dfec, 0x06518a, 0x278baa, 0x177584],
} satisfies Record<Mode, number[]>;
export function terrain(scene: T.Scene, mat: T.Material, m: Mode) {
    let seed = 437;
    const rnd = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const [, horizon, soil, rock] = palette[m],
        sea = m === 'pirate' || m === 'eagle',
        desert = m === 'jeep' || m === 'west',
        sky = new T.CanvasTexture(document.createElement('canvas'));
    const c = sky.image.getContext('2d')!;
    c.canvas.height = 512;
    c.canvas.width = 512;
    const gradient = c.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, '#' + palette[m][0].toString(16).padStart(6, '0'));
    gradient.addColorStop(0.52, '#' + horizon.toString(16).padStart(6, '0'));
    gradient.addColorStop(1, '#0b112e');
    c.fillStyle = gradient;
    c.fillRect(0, 0, 512, 512);
    if (m === 'space' || m === 'city') {
        c.fillStyle = '#fffbec';
        for (let j = 0; j < 800; j++) {
            const v = rnd() ** 5 * 1.6 + 0.26;
            c.fillRect(rnd() * 512, rnd() * 512, v, v);
        }
    } else if (m !== 'shark') {
        const sun = c.createRadialGradient(355, 95, 21, 355, 95, 83);
        sun.addColorStop(0, '#ffffdf');
        sun.addColorStop(0.03, '#fffaaf92');
        sun.addColorStop(1, '#fff9af00');
        c.fillStyle = sun;
        c.fillRect(0, 0, 512, 512);
    }
    sky.colorSpace = T.SRGBColorSpace;
    scene.background = sky;
    scene.fog = new T.FogExp2(horizon, m === 'space' ? 0.004 : m === 'shark' ? 0.03 : 0.014);
    const b = new Batch(),
        r = b.rod.bind(b);
    if (m !== 'space') {
        const step = sea ? 4 : 2;
        for (let x = -90; x < 90; x += step)
            for (let z = -90; z < 90; z += step) {
                const p = (a: number, v: number): V => [a, land(m, a, v), v],
                    a = p(x, z),
                    d = p(x + step, z + step);
                const color =
                    m === 'lion' && Math.hypot(x + 22, z + 32) < 7
                        ? 0x399db6
                        : m === 'jeep' && roadDistance(x + 1, z + 1) < 4.3
                          ? 0xffbe71
                          : m === 'island' && Math.hypot(x, z) > 56
                            ? 0x108cb3
                            : m === 'city' && (x % 12 === 0 || z % 12 === 0)
                              ? 0x454360
                              : soil;
                const l = 0.8 + rnd() * 0.16;
                b.tri(a, p(x, z + step), d, color, l);
                b.tri(d, p(x + step, z), a, color, l + rnd() * 0.08);
            }
        if (m === 'island') box(b, 0, -0.64, 0, 220, 0.2, 220, 0x13b7c8);
        for (let i = 0; i < 48; i++) {
            const a = (i / 48) * 6.28,
                d = 73 + rnd() * 18,
                x = d * Math.cos(a),
                z = d * Math.sin(a),
                h = 8 + rnd() * 25;
            if (m === 'city') box(b, x, h / 2, z, 12, h, 11, rock);
            else {
                const mesa = desert || m === 'lion',
                    peak = mesa ? 6 : 1;
                r([x, -6, z], [x, h, z], 18, peak, rock, 7);
                if (!mesa && !sea && m !== 'island' && m !== 'shark')
                    r([x, h * 0.67, z], [x, h + 0.55, z], 7, 0.55, m === 'dino' ? 0xe76530 : 0xfffaff, 7);
            }
        }
    }
    // Separate scenery so the camera can fade foreground trees and buildings.
    b.add(scene, mat);
    const props = new Batch(),
        branch = props.rod.bind(props),
        crown = props.oval.bind(props);
    for (let i = 0; i < (m === 'city' ? 62 : sea ? 50 : 178); i++) {
        const x = rnd() * 144 - 72,
            z = rnd() * 144 - 72,
            y = land(m, x, z),
            h = 2 + rnd() * 4,
            d = Math.hypot(x, z);
        if (m === 'space') {
            crown(x, rnd() * 65 - 29, z, h * 0.18, h * 0.16, h * 0.2, rock, 5);
            continue;
        }
        if ((Math.abs(x) < 6 && z > 0) || (m === 'jeep' && roadDistance(x, z) < 7)) continue;
        if (m === 'city') {
            if (d < 34 || Math.abs(x) < 9) continue;
            box(props, x, h * 1.65, z, 5, h * 3.3, 5, rock);
            for (let j = 1; j < h * 3; j += 1.75)
                for (const u of [-1, 1]) box(props, x + u, j, z + 2.52, 1, 0.77, 0.1, rnd() > 0.6 ? 0xffac55 : 0x575070);
        } else if (m === 'shark') {
            crown(x, y, z, 1.3, 0.8, 1, rock, 5);
            const col = rnd() < 0.5 ? 0xff6457 : 0xa958e5;
            for (let j = -2; j < 3; j++) {
                branch([x, y, z], [x + j * 0.33, y + h * 0.42, z + 0.3], 0.15, 0.087, col);
                crown(x + j * 0.33, y + h * 0.42, z + 0.3, 0.18, 0.23, 0.18, 0xffbd66, 5);
            }
        } else if (desert) {
            if (i % 4 === 0) crown(x, y, z, 1.4, 1.08, 1.24, rock, 5);
            else {
                for (const u of [-1, 1]) {
                    branch([x, y + 0.6, z], [x + u * 0.58, y + 0.97, z], 0.145, 0.144, 0x228772);
                    branch([x + u * 0.58, y + 0.97, z], [x + u * 0.58, y + 1.35 + rnd(), z], 0.15, 0.126, 0x278a60);
                }
                branch([x, y - 0.1, z], [x, y + h * 0.64, z], 0.26, 0.196, 0x29865b);
            }
        } else {
            if (sea) {
                if (d < 43) continue;
                crown(x, -0.51, z, 5, 1.53, 4, m === 'pirate' ? 0xffd683 : 0x558743);
            }
            if (m === 'island' && d > 52) continue;
            branch([x, y - 0.19, z], [x, y + h, z], 0.31, 0.146, 0x74422f);
            if (m === 'island' || m === 'pirate' || m === 'dino') {
                for (let j = 0; j < 7; j++) {
                    const u = Math.cos(0.898 * j),
                        v = Math.sin(0.898 * j);
                    const tip: V = [x + u * 2.7, y + h - 0.57, z + v * 2.7],
                        mid: V = [x + u * 1.23, y + h + 0.55, z + v * 1.23];
                    for (const k of [-1, 1]) {
                        const edge: V = [mid[0] + k * 0.58 * v, mid[1] - 0.35, mid[2] - k * 0.58 * u];
                        props.tri([x, y + h, z], mid, edge, 0x209356);
                        props.tri(mid, edge, tip, 0x6bb435);
                    }
                }
            } else if (m === 'lion' || m === 'kingdom') {
                crown(x, y + h, z, m === 'lion' ? 3.74 : 2, m === 'lion' ? 0.83 : 1.9, 2.4, m === 'lion' ? 0x7d862a : 0x4d973d);
            } else
                for (let j = 0; j < 3; j++)
                    branch(
                        [x, y + h * (0.2 + 0.22 * j), z],
                        [x, y + h * (0.88 + j * 0.23), z],
                        h * (0.41 - j * 0.065),
                        0.03,
                        j === 0 ? 0x165b48 : 0x2d8460,
                        7,
                    );
        }
    }
    const foliage = mat.clone();
    foliage.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <clipping_planes_fragment>',
            `
 #include <clipping_planes_fragment>
 float distanceToView = 1.0 / gl_FragCoord.w;
 float fade = smoothstep(2., 4.8, distanceToView);
 if (fade < fract(sin(dot(gl_FragCoord.xy, vec2(12.99,78.233))) * 43758.54)) discard;
 `,
        );
    };
    props.add(scene, foliage);
    const grass = new Batch();
    for (let i = 0; i < 1650; i++) {
        const x = rnd() * 135 - 67,
            z = rnd() * 135 - 67,
            y = land(m, x, z) + 0.04;
        if (sea) grass.tri([x, y, z], [x + 1.42, y, z + 0.08], [x + 0.98, y, z - 0.11], 0x7ae2e2);
        else if (m === 'space' || m === 'shark') {
            const h = m === 'space' ? rnd() * 86 - 41 : rnd() * 19;
            grass.oval(x, h, z, 0.047, 0.048, 0.045, 0x9fe5ff, 4);
        } else if (m !== 'city' && (m !== 'jeep' || roadDistance(x, z) > 5) && y > -0.5) {
            for (let j = -1; j < 2; j++)
                grass.tri(
                    [x - 0.08, y - 0.09, z],
                    [x + 0.08, y - 0.09, z],
                    [x + j * 0.3, y + 0.15 + rnd() * 0.34, z + 0.09],
                    desert || m === 'lion' ? 0xffce52 : i % 7 ? 0x599539 : 0xffb837,
                );
        }
    }
    grass.add(scene, mat);
}
