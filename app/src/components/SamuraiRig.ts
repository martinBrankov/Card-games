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
function shell(parent: T.Object3D, mat: T.Material, profile: Profile, start = -pi, span = pi * 2, print = false) {
    const positions: number[] = [],
        uv: number[] = [],
        faces: number[] = [];
    const n = 48;
    for (const [r, [y, w, d]] of profile.entries()) {
        for (let j = 0; j <= n; j++) {
            const a = start + (j * span) / n,
                x = w * Math.sin(a),
                z = d * Math.cos(a);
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
    return new T.MeshStandardMaterial({ map: t, roughness: 0.72, side: T.DoubleSide });
}
const brass = new T.MeshStandardMaterial({ color: 0xe9aa51, metalness: 0.46, roughness: 0.4, side: T.DoubleSide });
const cord = new T.MeshStandardMaterial({ color: 0x811718, roughness: 0.87, side: T.DoubleSide });
function trim(g: T.Object3D, y: number, w: number, d: number, mat: T.Material = brass, h = 8) {
    shell(g, mat, [
        [y - h, w, d],
        [y, w + 3, d + 3],
        [y + h, w, d],
    ]);
}
function hand(parent: T.Group, hide: T.Material, s: number) {
    const palm = joint(parent, 0, -391);
    oval(palm, hide, 0, -62, 0, 66, 95, 38);
    for (let i = 0; i < 4; i++) {
        const digit = joint(palm, s * (i - 1.5) * 29, -116, 0);
        digit.rotation.z = s * (i - 1.5) * 0.11;
        const l = [48, 56, 52, 43][i];
        oval(digit, hide, 0, -l * 0.43, 0, 15, l * 0.72, 19);
        oval(digit, hide, 0, -l * 1.35, 12, 14, l * 0.63, 16).rotation.x = -0.44;
        oval(digit, brass, 0, -5, -16, 11, 15, 7);
    }
    oval(palm, hide, -s * 65, -69, 9, 24, 66, 26).rotation.z = -s * 0.64;
    oval(palm, hide, -s * 106, -123, 15, 19, 45, 19).rotation.z = -s * 0.44;
    oval(palm, brass, 0, -62, -36, 28, 28, 6);
    return palm;
}
function limb(body: T.Group, hips: T.Group, s: number, cloth: T.Material, armor: T.Material, hide: T.Material) {
    const shoulder = joint(body, s * 357, 720),
        elbow = joint(shoulder, 0, -449);
    oval(shoulder, cloth, 0, -151, 0, 134, 264, 139);
    shell(shoulder, cloth, [
        [-496, 84, 86],
        [-449, 119, 124],
        [-397, 106, 108],
        [-371, 136, 127],
        [-326, 116, 123],
        [-260, 143, 135],
        [-50, 131, 136],
    ]);
    const guard = joint(shoulder, s * 37, -10);
    shell(guard, armor, [
        [-278, 164, 188],
        [-195, 162, 183],
        [-104, 158, 181],
        [-18, 155, 169],
        [45, 128, 157],
        [81, 72, 112],
        [90, 0, 0],
    ]);
    for (const [y, w, d] of [
        [-278, 165, 190],
        [-194, 163, 185],
        [-105, 160, 183],
        [-20, 157, 171],
    ])
        trim(guard, y, w, d, brass, 4);
    for (const sign of [-1, 1]) for (let i = 0; i < 4; i++) oval(guard, brass, sign * 83, -48 - 68 * i, 151, 12, 13, 9);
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
    const wrist = hand(elbow, hide, s);
    const hip = joint(hips, s * 165, 0),
        knee = joint(hip, 0, -675),
        ankle = joint(knee, 0, -675);
    shell(hip, cloth, [
        [-675, 121, 114],
        [-565, 145, 151],
        [-510, 181, 173],
        [-420, 171, 173],
        [-357, 184, 190],
        [-86, 156, 163],
        [50, 118, 128],
    ]);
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
    oval(ankle, hide, 0, -114, 90, 111, 36, 224);
    oval(ankle, cord, 0, -71, 143, 110, 60, 30).rotation.x = 0.32;
    return { s, hip, knee, ankle, shoulder, elbow, wrist, guard };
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
    oval(head, hair, 2, 258, -20, 169, 197, 169);
    oval(head, hair, 2, 372, 31, 134, 74, 114);
    const skin = new T.MeshStandardMaterial({ color: 0x9b593c, roughness: 0.85 });
    oval(head, skin, 0, 202, 67, 133, 145, 98);
    for (const s of [-1, 1]) {
        oval(head, skin, s * 146, 198, 29, 25, 46, 24).rotation.z = -s * 0.19;
        oval(head, hide, s * 164, 202, 31, 8, 26, 10);
    }
    oval(head, hair, 12, 443, -44, 80, 64, 74);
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
    for (let i = 0; i < 4; i++) trim(hips, 32 + 35 * i, 315 - i * 4, 231 - i * 3, cord, 17);
    oval(hips, brass, 0, 85, 238, 63, 58, 18);
    const skirts: T.Group[] = [];
    for (let i = 0; i < 10; i++) {
        const pivot = joint(hips, 0, 8);
        pivot.rotation.y = (i * pi) / 5;
        const flap = joint(pivot, 0, 0, 214);
        skirts.push(flap);
        const panel = shell(
            flap,
            armor,
            [
                [-458, 484, 345],
                [-305, 453, 309],
                [-153, 401, 277],
                [0, 340, 237],
            ],
            -0.295,
            0.59,
        );
        panel.position.z = -214;
        const hem = shell(
            flap,
            brass,
            [
                [-463, 485, 348],
                [-451, 485, 348],
            ],
            -0.296,
            0.592,
        );
        hem.position.z = -214;
    }
    const limbs = [-1, 1].map((s) => limb(body, hips, s, cloth, armor, hide));
    return { root, hips, body, head, limbs, skirts };
}
export const durations = { idle: 6, big: 3.8, free: 3.3 };
export type Clip = keyof typeof durations;
const smooth = T.MathUtils.smoothstep;
function windowed(t: number, a: number, b: number, c: number, d: number) {
    return smooth(t, a, b) * (1 - smooth(t, c, d));
}
export function pose(rig: ReturnType<typeof buildGuardian>, clip: Clip, t: number) {
    const { root, hips, body, head, limbs, skirts } = rig;
    const phase = (2 * pi * t) / durations[clip],
        breath = Math.sin(phase * 2);
    const big = clip === 'big',
        jump = clip === 'free';
    const gather = big ? windowed(t, 0.16, 0.94, 1.08, 1.62) : 0;
    const cheer = big ? windowed(t, 1.02, 1.9, 2.4, 3.54) : 0;
    const load = jump ? windowed(t, 0.14, 0.56, 0.58, 0.785) : 0;
    const land = jump ? windowed(t, 2.105, 2.32, 2.34, 2.84) : 0;
    const flight = jump ? T.MathUtils.clamp((t - 0.785) / 1.32, 0, 1) : 0;
    const arc = 4 * flight * (1 - flight),
        tuck = windowed(flight, 0.035, 0.31, 0.69, 0.97);
    const spin = jump ? windowed(t, 0.55, 0.91, 1.94, 2.55) : 0;
    const turn = 2 * pi * (flight * 0.58 + 0.42 * smooth(flight, 0, 1));
    const compress = 275 * load + 204 * land + 65 * gather;
    const base = 1470 + breath * 6 - compress;
    root.rotation.y = turn;
    hips.position.y = base + 854 * arc;
    body.rotation.set(
        0.034 + 0.013 * breath + 0.43 * load + 0.28 * land + 0.15 * gather - 0.111 * cheer,
        0.033 * Math.sin(phase) + 0.36 * (load - land) + 0.13 * gather - 0.23 * spin,
        0.035 * cheer,
    );
    head.rotation.set(
        0.02 - 0.015 * breath + 0.115 * gather - 0.16 * cheer - 0.2 * load,
        0.162 * Math.sin(phase) + 0.11 - 0.32 * spin,
        0.026 * breath,
    );
    for (const { s, hip, knee, ankle, shoulder, elbow, wrist, guard } of limbs) {
        // Solve the two equal leg segments for a fixed stance, then fold them for flight.
        const height = base - 150;
        const spread = Math.atan2(157, height);
        const bend = Math.acos(Math.hypot(height, 157) / 1350);
        const fold = tuck * (s === 1 ? 0.79 : 0.59);
        hip.rotation.set(-bend - fold - (s === 1 ? 0.37 : -0.13) * tuck, 0, s * (spread + 0.15 * tuck), 'ZXY');
        knee.rotation.x = 2 * (bend + fold);
        ankle.quaternion.copy(knee.quaternion).invert().multiply(new T.Quaternion().copy(hip.quaternion).invert());
        ankle.rotateY(s * 0.16);
        ankle.rotateX(0.48 * arc);
        const lift = cheer * (1 + 0.085 * s * Math.sin(phase * 3));
        shoulder.rotation.set(
            0.08 - 0.29 * gather + 0.64 * load - 0.21 * cheer,
            -s * (0.12 + 1.01 * gather - 0.47 * cheer),
            s * (0.25 + 0.023 * breath + 0.13 * gather + 1.64 * lift + spin * (1.46 - 0.97 * tuck) + 0.47 * land),
            'ZXY',
        );
        elbow.rotation.x = -0.27 - 0.022 * breath - 1.62 * gather - 0.36 * lift - tuck * 1.38;
        wrist.rotation.set(0.095 - 0.35 * gather, s * (1.27 - 0.86 * cheer - 0.5 * tuck), s * 0.17 * lift);
        guard.rotation.z = -s * (0.24 * lift + 0.23 * spin);
    }
    skirts.forEach((g, i) => {
        g.rotation.x = -(
            0.08 +
            0.04 * Math.cos(i * 1.26) +
            0.26 * (load + land) +
            0.37 * arc +
            (0.79 + 0.29 * Math.sin((i * pi) / 5)) * tuck * Math.max(0, Math.cos((i * pi) / 5)) +
            0.24 * tuck * Math.abs(Math.sin((i * pi) / 5))
        );
        g.rotation.z = 0.16 * spin + 0.021 * breath;
    });
    return { arc, cheer, gather, land, spin };
}
