import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { samuraiFace } from './SamuraiModel';

const pi = Math.PI;
const joint = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
};
function mesh(parent: T.Object3D, geometry: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geometry, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
}
const ball = new T.SphereGeometry(1, 28, 20);
function oval(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const m = mesh(parent, ball, mat, x, y, z);
    m.scale.set(w, h, d);
    return m;
}
// Elliptical sections run upward. Separate angular ranges carry front and back UVs.
type Profile = [number, number, number][];
function shell(parent: T.Object3D, mat: T.Material, profile: Profile, start = -pi, span = pi * 2, print = false, folds = 0) {
    const positions: number[] = [],
        uv: number[] = [],
        faces: number[] = [];
    const n = 48;
    for (const [r, [y, w, d]] of profile.entries()) {
        for (let j = 0; j <= n; j++) {
            const a = start + (j * span) / n,
                crease =
                    folds *
                    (Math.sin(11 * a + y * 0.004) + 0.45 * Math.sin(19 * a - y * 0.006)) *
                    Math.sin((pi * r) / (profile.length - 1)),
                x = (w + crease) * Math.sin(a),
                z = (d + crease) * Math.cos(a);
            positions.push(x, y, z);
            if (print) uv.push((615 + x * 0.88) / 1254, 1 - (1254 - (y - 144) * 0.94) / 1254);
            else uv.push(j / n, (y - profile[0][0]) / (profile[profile.length - 1][0] - profile[0][0]));
            if (r && j) {
                const p = r * (n + 1) + j;
                faces.push(p - n - 2, p - n - 1, p, p - n - 2, p, p - 1);
            }
        }
    }
    const geo = new T.BufferGeometry();
    geo.setIndex(faces);
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    return mesh(parent, geo, mat);
}
function paint(map: T.Texture, x: number, y: number) {
    const t = map.clone();
    t.repeat.set(0.484, 0.484);
    t.offset.set(x * 0.5 + 0.008, y * 0.5 + 0.008);
    t.needsUpdate = true;
    const lacquer = x === 0 && y === 1;
    return new T.MeshStandardMaterial({
        map: t,
        bumpMap: t,
        bumpScale: lacquer ? 1.8 : 1.1,
        metalness: lacquer ? 0.24 : 0.03,
        roughness: lacquer ? 0.44 : 0.81,
        side: T.DoubleSide,
    });
}
const brass = new T.MeshStandardMaterial({ color: 0xbf8745, metalness: 0.46, roughness: 0.4, side: T.DoubleSide });
const cord = new T.MeshStandardMaterial({ color: 0x68141a, roughness: 0.87, side: T.DoubleSide });
function trim(g: T.Object3D, y: number, w: number, d: number, mat: T.Material = brass, h = 8) {
    shell(g, mat, [
        [y - h, w, d],
        [y, w + 3, d + 3],
        [y + h, w, d],
    ]);
}
// Keep detailed seams and fasteners in one draw per material per rigid joint.
function batch(part: T.Group) {
    const groups = new Map<T.Material, T.Mesh[]>();
    for (const child of part.children) {
        if (!(child instanceof T.Mesh)) continue;
        const list = groups.get(child.material) ?? [];
        list.push(child);
        groups.set(child.material, list);
    }
    for (const [mat, items] of groups) {
        if (items.length < 2) continue;
        const geometry = mergeGeometries(
            items.map((m) => {
                m.updateMatrix();
                return m.geometry.clone().applyMatrix4(m.matrix);
            }),
        );
        part.remove(...items);
        mesh(part, geometry, mat);
    }
}
const stud = new T.SphereGeometry(1, 8, 6);
function rivet(parent: T.Group, x: number, y: number, z: number, r = 7) {
    mesh(parent, stud, brass, x, y, z).scale.set(r, r, r);
}
function lace(parent: T.Group, points: [number, number, number][], radius: number, mat: T.Material = cord) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    mesh(parent, new T.TubeGeometry(path, points.length * 4, radius, 7, false), mat);
}
// Each row is a flared lamella with a rolled edge and paired lacing.
function plates(
    part: T.Group,
    armor: T.Material,
    s: number,
    rows: number,
    top: number,
    step: number,
    w: number,
    d: number,
    flare: number,
) {
    const start = s > 0 ? -1.12 : -2.45;
    for (let i = 0; i < rows; i++) {
        const y = top - step * i,
            a = w + i * flare,
            b = d + i * flare;
        shell(
            part,
            armor,
            [
                [y - step - 7, a + 12, b + 12],
                [y - step + 5, a + 13, b + 13],
                [y, a, b],
            ],
            start,
            3.57,
        );
        shell(
            part,
            brass,
            [
                [y - step - 7, a + 13, b + 13],
                [y - step - 1, a + 15, b + 15],
            ],
            start,
            3.57,
        );
        for (const angle of [-0.86, -0.36, 0.25, 0.89, 1.56, 2.13]) {
            const x = s * Math.sin(angle),
                z = Math.cos(angle);
            rivet(part, x * (a + 8), y - 23, z * (b + 8));
            for (const delta of [-0.05, 0.05]) {
                const u = s * Math.sin(angle + delta),
                    v = Math.cos(angle + delta);
                lace(
                    part,
                    [
                        [u * a, y - 7, v * b],
                        [u * (a + 13), y - 28, v * (b + 13)],
                        [u * (a + 7), y - 48, v * (b + 7)],
                    ],
                    4,
                );
            }
        }
    }
}
function hand(parent: T.Group, hide: T.Material, s: number) {
    const palm = joint(parent, 0, -391);
    oval(palm, hide, 0, -62, 0, 66, 95, 38);
    const fingers: T.Group[] = [];
    for (let i = 0; i < 4; i++) {
        const digit = joint(palm, s * (i - 1.5) * 29, -116, 0);
        fingers.push(digit);
        digit.rotation.z = s * (i - 1.5) * 0.11;
        const l = [48, 56, 52, 43][i];
        oval(digit, hide, 0, -l * 0.43, 0, 15, l * 0.72, 19);
        oval(digit, hide, 0, -l * 1.35, 12, 14, l * 0.63, 16).rotation.x = -0.44;
        oval(digit, brass, 0, -5, -16, 11, 15, 7);
    }
    oval(palm, hide, -s * 65, -69, 9, 24, 66, 26).rotation.z = -s * 0.64;
    oval(palm, hide, -s * 106, -123, 15, 19, 45, 19).rotation.z = -s * 0.44;
    oval(palm, brass, 0, -62, -36, 28, 28, 6);
    // Mirror the glove depth so the palms and curled digits face the thighs.
    palm.scale.set(1.13, 1.21, -1.16);
    return { wrist: palm, fingers };
}
function limb(body: T.Group, hips: T.Group, s: number, cloth: T.Material, armor: T.Material, hide: T.Material) {
    const shoulder = joint(body, s * 334, 715),
        elbow = joint(shoulder, 0, -475);
    oval(shoulder, cloth, 0, -168, 0, 124, 234, 130);
    shell(shoulder, cloth, [
        [-496, 84, 86],
        [-449, 119, 124],
        [-397, 106, 108],
        [-371, 136, 127],
        [-326, 116, 123],
        [-260, 143, 135],
        [-50, 131, 136],
    ]);
    const guard = joint(shoulder, s * 12, 0);
    shell(guard, armor, [
        [-97, 146, 164],
        [0, 146, 156],
        [53, 122, 128],
        [83, 69, 82],
        [93, 0, 0],
    ]);
    plates(guard, armor, s, 4, -21, 68, 146, 160, 6);
    oval(guard, hide, 0, -57, 0, 145, 81, 151);
    batch(guard);
    oval(elbow, hide, 0, 0, 0, 106, 106, 108);
    shell(elbow, armor, [
        [-403, 66, 63],
        [-370, 72, 72],
        [-185, 97, 96],
        [-102, 110, 109],
        [-61, 101, 103],
    ]);
    trim(elbow, -379, 74, 73);
    trim(elbow, -91, 111, 113);
    trim(elbow, -312, 85, 85, cord, 12);
    const { wrist, fingers } = hand(elbow, hide, s);
    const hip = joint(hips, s * 165, 0),
        knee = joint(hip, 0, -675),
        ankle = joint(knee, 0, -675);
    // The leg and its haidate share the same local axis, even at full flexion.
    // Keep the folded cloth within the lining and taper it into the knee.
    shell(
        hip,
        cloth,
        [
            [-680, 107, 99],
            [-609, 123, 128],
            [-573, 146, 142],
            [-543, 127, 136],
            [-506, 142, 146],
            [-425, 139, 145],
            [-245, 134, 148],
            [-56, 128, 142],
            [30, 110, 114],
        ],
        -pi,
        2 * pi,
        false,
        7,
    );
    shell(hip, hide, [
        [-519, 164, 169],
        [-388, 164, 166],
        [-120, 154, 166],
        [0, 152, 162],
    ]);
    plates(hip, armor, s, 6, -36, 77, 157, 166, 2);
    batch(hip);
    oval(knee, hide, 0, 0, 0, 128, 139, 138);
    oval(knee, armor, 0, 0, 106, 111, 105, 61);
    shell(knee, hide, [
        [-721, 94, 105],
        [-582, 84, 96],
        [-293, 124, 145],
        [-95, 100, 118],
        [0, 104, 121],
    ]);
    shell(
        knee,
        armor,
        [
            [-569, 87, 105],
            [-270, 134, 152],
            [-114, 114, 142],
        ],
        -1.29,
        2.58,
    );
    for (const [y, w, d] of [
        [-550, 94, 110],
        [-440, 112, 132],
        [-205, 127, 154],
        [-125, 118, 146],
    ])
        trim(knee, y, w, d, y === -440 ? cord : brass, 8);
    oval(ankle, hide, 0, -24, 0, 95, 114, 111);
    oval(ankle, hide, 0, -68, 97, 106, 78, 211);
    const sole = shell(ankle, hide, [
        [-150, 95, 205],
        [-143, 107, 219],
        [-117, 109, 220],
        [-102, 105, 212],
    ]);
    sole.position.z = 90;
    oval(ankle, hide, 0, -141, 90, 101, 9, 214);
    for (const side of [-1, 1])
        lace(
            ankle,
            [
                [side * 84, -107, 208],
                [side * 74, -42, 164],
                [0, -5, 121],
                [-side * 80, -32, 47],
                [-side * 98, -88, 16],
            ],
            10,
            hide,
        );
    for (const x of [-65, 0, 65])
        lace(
            knee,
            [
                [x, -143, 151 - 0.004 * x * x],
                [x, -270, 158 - 0.004 * x * x],
                [x * 0.73, -538, 116 - 0.004 * x * x],
            ],
            5,
            hide,
        );
    batch(knee);
    for (const z of [120, 169])
        lace(
            ankle,
            [
                [-98, -106, z],
                [-79, -42, z],
                [0, 11, z],
                [79, -42, z],
                [98, -106, z],
            ],
            9,
            cord,
        );
    batch(ankle);
    batch(shoulder);
    batch(elbow);
    return { s, hip, knee, ankle, shoulder, elbow, wrist, fingers, guard };
}
export function buildGuardian(atlas: T.Texture, weave: T.Texture) {
    const root = new T.Group(),
        hips = joint(root),
        body = joint(hips),
        head = joint(body, 0, 843, 13);
    const armor = paint(weave, 0, 1),
        cloth = paint(weave, 1, 1),
        hide = paint(weave, 0, 0),
        hair = paint(weave, 1, 0);
    const front = new T.MeshStandardMaterial({ map: atlas, roughness: 0.76, alphaTest: 0.3 });
    const face = samuraiFace(atlas.image);
    head.add(face);
    head.scale.set(0.87, 0.89, 0.95);
    oval(head, hair, 2, 258, -20, 169, 197, 169);
    oval(head, hair, 2, 372, 9, 133, 71, 121);
    const skin = new T.MeshStandardMaterial({ color: 0x9b593c, roughness: 0.85 });
    oval(head, skin, 0, 202, 67, 133, 145, 98);
    oval(head, skin, -15, 124, 75, 111, 85, 81);
    oval(head, hair, -19, 91, 92, 95, 58, 66);
    oval(head, skin, 0, 50, 5, 97, 96, 98);
    for (const s of [-1, 1]) {
        oval(head, skin, s * 146, 198, 29, 25, 46, 24).rotation.z = -s * 0.19;
        oval(head, hide, s * 164, 202, 31, 8, 26, 10);
    }
    oval(head, hair, 7, 432, -86, 62, 57, 91).rotation.x = -0.42;
    for (let i = 0; i < 4; i++) trim(head, 403 + i * 6, 55, 62, hide, 4);
    oval(head, hair, 0, 138, -36, 132, 100, 118);
    oval(head, cloth, 0, 10, 0, 113, 146, 118);
    const torso: Profile = [
        [119, 275, 197],
        [273, 287, 194],
        [514, 318, 222],
        [663, 328, 223],
        [743, 319, 204],
        [786, 230, 179],
        [832, 126, 133],
    ];
    shell(body, front, torso, -pi / 2, pi, true);
    shell(body, armor, torso, pi / 2, pi);
    oval(body, cloth, 0, 710, 0, 352, 135, 176);
    oval(hips, cloth, 0, 12, 0, 322, 230, 226);
    shell(hips, hide, [
        [4, 315, 226],
        [118, 299, 218],
        [180, 284, 203],
    ]);
    // Crossed padded collar, laced chest and layered silk sash.
    for (const sign of [-1, 1]) {
        lace(
            body,
            [
                [sign * 133, 829, -49],
                [sign * 148, 805, 88],
                [sign * 114, 764, 182],
                [-sign * 54, 649, 233],
            ],
            26,
            hide,
        );
        lace(
            body,
            [
                [sign * 157, 827, -24],
                [sign * 167, 798, 106],
                [sign * 128, 755, 186],
                [-sign * 43, 639, 237],
            ],
            6,
            brass,
        );
        for (let i = 0; i < 6; i++) rivet(body, sign * (250 + i * 5), 240 + i * 66, 110, 9);
    }
    for (let i = 0; i < 4; i++) trim(body, 224 + i * 65, 291 + i * 6, 199 + i * 7, hide, 6);
    for (let i = 0; i < 5; i++) {
        const wrap = joint(hips, 0, 30 + i * 28);
        wrap.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.065;
        trim(wrap, 0, 320 - i * 4, 235 - i * 3, cord, 22);
    }
    trim(hips, 88, 327, 246, hide, 16);
    for (const side of [-1, 1]) {
        lace(
            hips,
            [
                [0, 93, 260],
                [side * 82, 127, 242],
                [side * 112, 94, 246],
                [side * 39, 71, 271],
                [side * 89, 12, 264],
                [side * 123, -96, 281],
            ],
            15,
        );
    }
    oval(hips, hide, 0, 92, 266, 47, 44, 21);
    oval(hips, brass, 0, 92, 284, 32, 31, 9);
    for (let i = 0; i < 8; i++) rivet(hips, 22 * Math.sin((pi * i) / 4), 92 + 22 * Math.cos((pi * i) / 4), 292, 5);
    const apron = joint(hips, 0, 40, 258);
    // Folded leather between the sash and the moving plate covers the hinge.
    const gusset = oval(joint(hips), hide, 0, 40, 230, 134, 56, 70);
    for (const [side, width, depth, rows] of [
        [1, 148, 65, 5],
        [-1, 396, 269, 5],
    ]) {
        const panel = side === 1 ? apron : joint(hips, 0, 8, 0);
        if (side < 0) panel.rotation.y = pi;
        const offset = side === 1 ? -55 : 0;
        for (let i = 0; i < rows; i++) {
            const y = -78 * i,
                w = width + i * 8,
                d = depth + i * 12;
            const layer = shell(
                panel,
                side > 0 ? hide : armor,
                [
                    [y - 89, w + 13, d + 21],
                    [y - 65, w + 8, d + 14],
                    [y, w, d],
                ],
                -1.08,
                2.16,
            );
            layer.position.z = offset;
            const edge = shell(
                panel,
                i === rows - 1 ? brass : cord,
                [
                    [y - 90, w + 15, d + 22],
                    [y - 81, w + 15, d + 22],
                ],
                -1.08,
                2.16,
            );
            edge.position.z = offset;
            for (const a of [-0.88, -0.66, 0.66, 0.88])
                rivet(panel, (w + 8) * Math.sin(a), y - 46, (d + 15) * Math.cos(a) + offset, 6);
        }
        batch(panel);
    }
    batch(hips);
    batch(body);
    batch(head);
    const limbs = [-1, 1].map((s) => limb(body, hips, s, cloth, armor, hide));
    return { root, hips, body, head, limbs, apron, gusset };
}
export const durations = { idle: 6, big: 3.8, free: 2.65 };
export type Clip = keyof typeof durations;
const smooth = T.MathUtils.smoothstep;
function windowed(t: number, a: number, b: number, c: number, d: number) {
    return smooth(t, a, b) * (1 - smooth(t, c, d));
}
export function pose(rig: ReturnType<typeof buildGuardian>, clip: Clip, t: number) {
    const { root, hips, body, head, limbs, apron, gusset } = rig;
    const phase = (2 * pi * t) / durations[clip],
        breath = Math.sin(phase * 2);
    const big = clip === 'big',
        jump = clip === 'free';
    const gather = big ? windowed(t, 0.16, 0.94, 1.08, 1.62) : 0;
    const cheer = big ? windowed(t, 1.02, 1.9, 2.4, 3.54) : 0;
    // Approximately 1600 model units per metre. Ballistic flight with matched
    // vertical speed on the last push and first landing compression.
    const takeoff = 0.86,
        airborne = 0.61,
        touchdown = takeoff + airborne;
    const flight = jump ? T.MathUtils.clamp((t - takeoff) / airborne, 0, 1) : 0;
    const arc = 4 * flight * (1 - flight),
        peak = 0.5 * 9.81 * 1600 * (airborne / 2) ** 2;
    const push = (2 * 291) / ((4 * peak) / airborne),
        absorb = (2 * 228) / ((4 * peak) / airborne);
    const load = jump ? smooth(t, 0.12, takeoff - push) * (1 - T.MathUtils.clamp((t - takeoff + push) / push, 0, 1) ** 2) : 0;
    const land = jump
        ? (1 - T.MathUtils.clamp((touchdown + absorb - t) / absorb, 0, 1) ** 2) * (1 - smooth(t, touchdown + absorb, 2.25))
        : 0;
    const tuck = windowed(flight, 0, 0.32, 0.62, 1);
    const spin = jump ? windowed(t, 0.56, 0.91, 1.42, 1.96) : 0;
    const turn = 2 * pi * (flight * 0.28 + 0.72 * smooth(flight, 0, 1));
    const compress = 291 * load + 228 * land + 65 * gather;
    const base = 1451 + breath * 4 - compress;
    const sway = Math.sin(phase),
        shift = clip === 'idle' ? 43 * sway : 18 * sway * (1 - spin);
    const retreat = 108 * load + 83 * land + 26 * gather;
    root.rotation.y = turn;
    hips.position.set(shift, base + peak * arc, -retreat);
    body.rotation.set(
        0.034 + 0.013 * breath + 0.43 * load + 0.28 * land + 0.15 * gather - 0.111 * cheer,
        0.033 * Math.sin(phase) + 0.36 * (load - land) + 0.13 * gather - 0.23 * spin,
        0.035 * cheer + shift / 1560,
    );
    head.rotation.set(
        0.02 - 0.015 * breath + 0.115 * gather - 0.16 * cheer - 0.2 * load,
        0.162 * Math.sin(phase) + 0.11 - 0.32 * spin,
        0.026 * breath,
    );
    for (const { s, hip, knee, ankle, shoulder, elbow, wrist, fingers, guard } of limbs) {
        // Solve the two equal leg segments for a fixed stance, then fold them for flight.
        const height = base - 150;
        const lateral = s * 157 - shift;
        const spread = Math.atan2(lateral, height);
        const reach = Math.hypot(height, lateral);
        const forward = retreat + s * 74;
        const bend = Math.acos(Math.min(1, Math.hypot(reach, forward) / 1350));
        const fold = tuck * (s === 1 ? 0.68 : 0.51);
        hip.rotation.set(
            -bend - Math.atan2(forward, reach) - fold - (s === 1 ? 0.28 : -0.17) * tuck,
            0,
            spread + s * 0.12 * tuck,
            'ZXY',
        );
        knee.rotation.x = 2 * (bend + fold);
        ankle.quaternion.copy(knee.quaternion).invert().multiply(new T.Quaternion().copy(hip.quaternion).invert());
        ankle.rotateY(s * 0.16);
        ankle.rotateX(0.48 * arc);
        const lift = cheer * (1 + 0.085 * s * Math.sin(phase * 3));
        shoulder.rotation.set(
            0.14 + s * 0.117 + 0.031 * Math.sin(phase - 0.46) - 0.29 * gather + 0.64 * load - 0.21 * cheer,
            -s * (0.12 + 1.01 * gather - 0.47 * cheer),
            s * (0.187 + 0.014 * breath + s * 0.023 + 0.13 * gather + 1.64 * lift + spin * (1.46 - 0.97 * tuck) + 0.47 * land),
            'ZXY',
        );
        elbow.rotation.x = -0.48 - s * 0.155 - 0.029 * Math.sin(2 * phase - 0.33) - 1.62 * gather - 0.36 * lift - tuck * 1.38;
        wrist.rotation.set(0.095 - 0.35 * gather, s * (1.32 - 0.86 * cheer - 0.5 * tuck), s * 0.17 * lift);
        fingers.forEach((finger, i) => {
            finger.rotation.x = -(0.43 + 0.12 * i + 0.59 * tuck + 0.17 * load - 0.32 * lift + 0.034 * breath);
        });
        guard.rotation.z = -s * (0.24 * lift + 0.23 * spin);
    }
    // A central pendant rides on the higher of the two leg guards.
    const flex = Math.max(...limbs.map((l) => -l.hip.rotation.x));
    apron.rotation.x = -Math.max(0, flex - 0.16);
    apron.position.z = 258 + 72 * smooth(flex, 0.42, 1.21);
    apron.position.y = 40 + 66 * smooth(flex, 0.55, 1.21);
    gusset.position.y = apron.position.y - 14;
    gusset.scale.z = apron.position.z - 201;
    return { arc, cheer, gather, land, spin };
}
