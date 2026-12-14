import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { portraitHead } from './SamuraiPortrait';

const pi = Math.PI;
const joint = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
};
// The studio exporter promotes only these transforms into pose bones.
function bone(parent: T.Group, name: string, x = 0, y = 0, z = 0) {
    const node = joint(parent, x, y, z);
    node.name = name;
    node.userData.poseBone = true;
    return node;
}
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
const shellSteps = 48;
type Profile = [number, number, number][];
function shell(parent: T.Object3D, mat: T.Material, profile: Profile, start = -pi, span = pi * 2, folds = 0) {
    const positions: number[] = [],
        uv: number[] = [],
        faces: number[] = [];
    const n = shellSteps;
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
            uv.push(j / n, (y - profile[0][0]) / (profile[profile.length - 1][0] - profile[0][0]));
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
// Each course of the costume has its own UV boundaries, ordered from
// bottom to top. Coordinates follow seams as the fabric widens or folds.
type Course = [height: number, width: number, depth: number, sourceY: number, left: number, right: number];
function garment(part: T.Group, material: T.Material, rows: Course[], side = 1, span = pi, folds = 0) {
    const piece = shell(
        part,
        material,
        rows.map(([y, w, d]) => [y, w, d]),
        -span / 2,
        span,
        folds,
    );
    const uv = piece.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
        const [, , , y, l, r] = rows[Math.floor(i / (shellSteps + 1))];
        const fraction = 0.5 + 0.5 * Math.sin((uv.getX(i) - 0.5) * pi);
        const u = T.MathUtils.lerp(l, r, fraction);
        uv.setXY(i, (side < 0 ? 1024 - u : u) / 1024, 1 - y / 1536);
    }
    return piece;
}
function hand(parent: T.Group, hide: T.Material, s: number) {
    const side = s > 0 ? '.L' : '.R';
    const wrist = bone(parent, 'wrist' + side, 0, -391);
    const palm = joint(wrist);
    shell(palm, hide, [
        [-155, 49, 22],
        [-138, 70, 34],
        [-102, 75, 42],
        [-56, 64, 43],
        [-17, 52, 45],
        [8, 51, 43],
    ]);
    oval(palm, hide, 0, -126, 0, 66, 34, 32);
    for (let i = 0; i < 4; i++) {
        const x = s * (i - 1.5) * 33;
        lace(
            palm,
            [
                [x * 0.52, -21, 38],
                [x * 0.81, -78, 40],
                [x, -125, 30],
            ],
            4,
            hide,
        );
    }
    trim(palm, -21, 56, 47, cord, 7);
    batch(palm);
    const fingers = ['Index', 'Middle', 'Ring', 'Little'].map((name, i) => {
        const x = s * (i - 1.5) * 33,
            length = [116, 128, 119, 95][i];
        const base = bone(wrist, name + '1' + side, x, -132 + [0, -4, 0, 10][i], 0);
        const middle = bone(base, name + '2' + side, 0, -length * 0.44);
        const tip = bone(middle, name + '3' + side, 0, -length * 0.31);
        for (const [k, part] of [base, middle, tip].entries()) {
            const radius = 17.6 - k * 1.35 - (i === 3 ? 1 : 0);
            const size = length * [0.44, 0.31, 0.25][k];
            oval(part, hide, 0, -size * 0.49, 0, radius, size * 0.52 + 10, radius * 1.1);
        }
        return { base, middle, tip };
    });
    const thumb = bone(wrist, 'Thumb1' + side, -s * 44, -48, -11);
    const knuckle = bone(thumb, 'Thumb2' + side, 0, -54);
    const pad = bone(knuckle, 'Thumb3' + side, 0, -46);
    oval(thumb, hide, 0, -21, 0, 31, 53, 30);
    oval(knuckle, hide, 0, -22, 0, 22, 36, 22);
    oval(pad, hide, 0, -17, 0, 19, 32, 19);
    return { wrist, fingers, thumb, knuckle, pad };
}
function limb(body: T.Group, hips: T.Group, s: number, cloth: T.Material, armor: T.Material, hide: T.Material, suit: T.Material) {
    const side = s > 0 ? '.L' : '.R';
    const clavicle = bone(body, 'clavicle' + side, s * 72, 450),
        shoulder = bone(clavicle, 'shoulder' + side, s * 262, -15),
        elbow = bone(shoulder, 'elbow' + side, 0, -475),
        forearm = bone(elbow, 'forearm' + side, 0, -68);
    // Outer deltoid and trapezius bridge the jacket and the moving shoulder plate.
    oval(clavicle, cloth, s * 149, -9, -8, 191, 91, 136).rotation.z = -s * 0.12;
    lace(
        clavicle,
        [
            [s * 46, 64, 55],
            [s * 132, 73, 55],
            [s * 221, 57, 79],
            [s * 257, 3, 118],
        ],
        21,
        hide,
    );
    lace(
        clavicle,
        [
            [s * 46, 75, 60],
            [s * 132, 88, 60],
            [s * 221, 72, 86],
            [s * 257, 15, 134],
        ],
        6,
        brass,
    );
    oval(shoulder, cloth, 0, -94, 0, 124, 187, 134);
    shell(
        shoulder,
        cloth,
        [
            [-529, 85, 92],
            [-490, 120, 112],
            [-464, 135, 125],
            [-433, 117, 127],
            [-398, 138, 140],
            [-368, 127, 129],
            [-284, 118, 123],
            [-144, 117, 124],
            [-32, 116, 125],
        ],
        -pi,
        2 * pi,
        10,
    );
    const guard = joint(shoulder, s * 22, 0);
    shell(guard, armor, [
        [-329, 139, 145],
        [-139, 126, 137],
        [0, 116, 133],
        [69, 89, 87],
        [83, 1, 1],
    ]);
    garment(
        guard,
        suit,
        [
            [-334, 150, 155, 482, 728, 794],
            [-298, 150, 158, 456, 723, 787],
            [-256, 147, 153, 436, 718, 782],
            [-224, 146, 153, 408, 711, 776],
            [-214, 139, 148, 404, 711, 772],
            [-155, 139, 150, 375, 704, 765],
            [-144, 134, 144, 370, 703, 760],
            [-79, 135, 145, 336, 693, 748],
            [-70, 129, 142, 330, 689, 744],
            [-11, 124, 140, 302, 677, 732],
            [33, 114, 124, 287, 656, 701],
            [69, 89, 99, 270, 678, 696],
            [86, 1, 2, 267, 687, 690],
        ],
        s,
        3.54,
    ).rotation.y = s * 0.44;
    for (const [y, w, d] of [
        [-331, 152, 158],
        [-224, 148, 155],
        [-155, 141, 152],
        [-79, 137, 147],
        [-12, 126, 142],
    ]) {
        shell(
            guard,
            brass,
            [
                [y - 3, w, d],
                [y, w + 2, d + 2],
                [y + 3, w, d],
            ],
            -1.76,
            3.52,
        ).rotation.y = s * 0.44;
        for (const a of [-0.38, 0.07, 0.57, 1.12, 1.67]) {
            const u = s * Math.sin(a),
                v = Math.cos(a);
            rivet(guard, w * u, y + 15, d * v, 6);
            lace(
                guard,
                [
                    [w * u, y + 34, d * v],
                    [(w + 6) * u, y + 25, (d + 6) * v],
                    [w * u, y + 9, d * v],
                ],
                4,
            );
        }
    }
    batch(guard);
    oval(elbow, cloth, 0, 0, 0, 108, 113, 111);
    const bracer = joint(forearm, 0, 68);
    shell(bracer, hide, [
        [-412, 64, 69],
        [-344, 68, 70],
        [-168, 97, 100],
        [-46, 101, 103],
    ]);
    garment(
        bracer,
        suit,
        [
            [-408, 68, 72, 751, 761, 804],
            [-356, 74, 78, 727, 752, 806],
            [-310, 80, 85, 706, 752, 803],
            [-192, 99, 104, 660, 732, 797],
            [-82, 112, 111, 602, 747, 789],
            [-26, 107, 112, 585, 762, 790],
        ],
        s,
        3.66,
    );
    trim(bracer, -357, 76, 80, hide, 9);
    trim(bracer, -293, 86, 89, brass, 4);
    batch(bracer);
    const { wrist, fingers, thumb, knuckle, pad } = hand(forearm, hide, s);
    wrist.position.y += 68;
    const hip = bone(hips, 'hip' + side, s * 165, 0),
        knee = bone(hip, 'knee' + side, 0, -675),
        ankle = bone(knee, 'ankle' + side, 0, -675);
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
        7,
    );
    shell(hip, hide, [
        [-519, 164, 169],
        [-388, 164, 166],
        [-120, 154, 166],
        [0, 152, 162],
    ]);
    garment(
        hip,
        suit,
        [
            [-602, 191, 201, 1011, 573, 711],
            [-559, 192, 201, 992, 569, 716],
            [-486, 186, 203, 931, 564, 716],
            [-364, 184, 199, 844, 571, 701],
            [-272, 179, 191, 797, 585, 686],
            [-230, 178, 188, 764, 586, 680],
            [-92, 174, 181, 696, 574, 662],
            [0, 164, 179, 657, 570, 648],
        ],
        s,
        3.92,
        4,
    );
    batch(hip);
    oval(knee, cloth, 0, -16, 0, 150, 157, 150);
    shell(
        knee,
        cloth,
        [
            [-219, 95, 96],
            [-196, 122, 121],
            [-165, 134, 128],
            [-149, 123, 128],
            [-104, 162, 165],
            [-61, 163, 165],
            [3, 152, 156],
            [86, 142, 144],
            [142, 122, 132],
        ],
        -pi,
        2 * pi,
        12,
    );
    shell(knee, hide, [
        [-708, 91, 100],
        [-577, 82, 96],
        [-297, 120, 133],
        [-164, 98, 104],
    ]);
    garment(
        knee,
        suit,
        [
            [-646, 85, 98, 1378, 634, 676],
            [-538, 94, 114, 1322, 638, 681],
            [-377, 113, 134, 1241, 624, 682],
            [-287, 124, 142, 1201, 609, 685],
            [-179, 117, 125, 1162, 616, 677],
        ],
        s,
        3.65,
    );
    for (const [y, w, d] of [
        [-538, 97, 116],
        [-288, 126, 145],
    ])
        trim(knee, y, w, d, cord, 7);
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
    batch(knee);
    batch(ankle);
    batch(shoulder);
    batch(clavicle);
    batch(elbow);
    return { s, hip, knee, ankle, clavicle, shoulder, elbow, forearm, wrist, fingers, thumb, knuckle, pad, guard };
}
export function buildGuardian(atlas: T.Texture, weave: T.Texture, portrait: T.Texture, profile: T.Texture) {
    const root = new T.Group(),
        hips = bone(root, 'hips'),
        spine = bone(hips, 'spine', 0, 95),
        body = bone(spine, 'body', 0, 185),
        neck = bone(body, 'neck', 0, 519, 0),
        head = bone(neck, 'head', 0, 44, 13);
    root.name = 'root';
    root.userData.poseBone = true;
    // The armour profile is defined in pelvis coordinates.
    const cuirass = joint(body, 0, -280);
    const armor = paint(weave, 0, 1),
        cloth = paint(weave, 1, 1),
        hide = paint(weave, 0, 0),
        hair = paint(weave, 1, 0);
    const suit = new T.MeshStandardMaterial({
        map: atlas,
        roughness: 0.61,
        metalness: 0.11,
        bumpMap: atlas,
        bumpScale: 0.94,
        side: T.DoubleSide,
    });
    const face = portraitHead(joint(head), portrait, profile);
    const fallback = joint(head);
    fallback.name = 'LegacyKnot';
    oval(fallback, hair, 0, 405, -121, 52, 48, 80).rotation.x = 0.36;
    const tie = joint(fallback, 0, 389, -85);
    tie.rotation.x = -0.85;
    for (let i = 0; i < 4; i++) trim(tie, i * 5, 54, 49, hide, 3);
    // Layered neck wrap encloses the base of the throat through head turns.
    shell(
        neck,
        cloth,
        [
            [-45, 138, 142],
            [-19, 147, 143],
            [12, 138, 129],
            [49, 122, 116],
            [69, 112, 106],
        ],
        -pi,
        2 * pi,
        4,
    );
    for (const s of [-1, 1]) {
        lace(
            neck,
            [
                [s * 126, 22, -34],
                [s * 117, 35, 62],
                [s * 68, 21, 111],
                [-s * 41, -11, 138],
            ],
            15,
            hide,
        );
    }
    batch(neck);
    const torso: Profile = [
        [119, 275, 197],
        [273, 287, 194],
        [514, 318, 222],
        [663, 328, 223],
        [743, 319, 204],
        [786, 230, 179],
        [832, 126, 133],
    ];
    garment(cuirass, suit, [
        [114, 277, 199, 596, 371, 655],
        [194, 283, 197, 557, 367, 655],
        [291, 291, 202, 508, 364, 661],
        [402, 310, 218, 453, 357, 666],
        [472, 319, 226, 418, 357, 666],
        [558, 328, 232, 375, 357, 668],
        [663, 328, 223, 323, 378, 647],
        [743, 319, 204, 296, 405, 622],
        [786, 230, 179, 294, 446, 581],
        [832, 126, 133, 296, 490, 530],
    ]);
    shell(cuirass, armor, torso, pi / 2, pi);
    oval(cuirass, cloth, 0, 710, 0, 352, 135, 176);
    oval(hips, cloth, 0, 12, 0, 322, 230, 226);
    shell(hips, hide, [
        [4, 315, 226],
        [118, 299, 218],
        [180, 284, 203],
    ]);
    garment(
        hips,
        suit,
        [
            [-3, 325, 239, 656, 367, 660],
            [31, 327, 246, 641, 367, 659],
            [80, 325, 248, 620, 366, 658],
            [124, 317, 239, 602, 373, 653],
            [142, 305, 224, 594, 380, 644],
        ],
        1,
        3.62,
        5,
    );
    for (const sign of [-1, 1]) {
        lace(
            cuirass,
            [
                [sign * 133, 833, -72],
                [sign * 152, 811, 79],
                [sign * 104, 776, 165],
                [-sign * 11, 702, 220],
            ],
            24,
            hide,
        );
        lace(
            cuirass,
            [
                [sign * 190, 789, 113],
                [sign * 216, 670, 178],
                [sign * 208, 536, 191],
                [sign * 224, 404, 163],
            ],
            7,
        );
    }
    lace(
        cuirass,
        [
            [-138, 816, 51],
            [-125, 801, 136],
            [7, 699, 220],
            [137, 789, 126],
            [140, 819, 54],
        ],
        31,
        cloth,
    );
    const tassels = [-1, 1].map((side) => {
        const tie = joint(cuirass, side * 217, 593, 182);
        lace(
            tie,
            [
                [0, 0, 0],
                [side * 6, -75, 10],
                [side * 9, -168, 13],
                [side * 10, -211, 6],
            ],
            6,
        );
        oval(tie, brass, side * 10, -211, 6, 13, 16, 13);
        const fringe = shell(
            tie,
            cord,
            [
                [-303, 29, 19],
                [-257, 22, 17],
                [-226, 12, 10],
            ],
            -pi,
            2 * pi,
            3,
        );
        fringe.position.set(side * 10, 0, 6);
        return tie;
    });
    const apron = joint(hips, 0, 40, 258);
    // Folded leather between the sash and the moving plate covers the hinge.
    const gusset = oval(joint(hips), hide, 0, 40, 219, 112, 32, 54);
    for (const [side, width, depth, rows] of [
        [1, 148, 65, 5],
        [-1, 396, 269, 5],
    ]) {
        const panel = side === 1 ? apron : joint(hips, 0, 8, 0);
        if (side < 0) panel.rotation.y = pi;
        if (side === 1) {
            garment(
                panel,
                suit,
                [
                    [-371, 157, 107, 808, 445, 588],
                    [-332, 157, 108, 781, 443, 590],
                    [-246, 153, 98, 743, 443, 590],
                    [-165, 148, 83, 710, 445, 590],
                    [-72, 145, 70, 675, 446, 588],
                    [0, 139, 63, 656, 449, 586],
                ],
                1,
                2.52,
            ).position.z = -51;
            continue;
        }
        const offset = 0;
        for (let i = 0; i < rows; i++) {
            const y = -78 * i,
                w = width + i * 8,
                d = depth + i * 12;
            const layer = shell(
                panel,
                armor,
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
    batch(cuirass);
    batch(head);
    const limbs = [-1, 1].map((s) => limb(body, hips, s, cloth, armor, hide, suit));
    return { root, hips, spine, body, neck, head, face, limbs, apron, gusset, tassels };
}
export const durations = { idle: 6, big: 3.8, free: 2.65 };
export type Clip = keyof typeof durations;
const smooth = T.MathUtils.smoothstep;
function windowed(t: number, a: number, b: number, c: number, d: number) {
    return smooth(t, a, b) * (1 - smooth(t, c, d));
}
export function pose(rig: ReturnType<typeof buildGuardian>, clip: Clip, t: number) {
    const { root, hips, spine, body, neck, head, face, limbs, apron, gusset, tassels } = rig;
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
        0.034 + 0.013 * breath + 0.51 * load + 0.37 * land + 0.15 * gather - 0.111 * cheer,
        0.033 * Math.sin(phase) + 0.45 * (load - land) + 0.13 * gather - 0.23 * spin,
        0.035 * cheer + shift / 1560,
    );
    // Share load across lumbar and thoracic vertebrae; the pelvis shifts
    // back to keep the feet anchored during anticipation and landing.
    spine.rotation.set(body.rotation.x * 0.53, body.rotation.y * 0.36, body.rotation.z * 0.4);
    body.rotation.set(body.rotation.x * 0.47, body.rotation.y * 0.64, body.rotation.z * 0.6);
    head.rotation.set(
        0.02 - 0.015 * breath + 0.115 * gather - 0.16 * cheer - 0.2 * load,
        0.124 * Math.sin(phase) + 0.045 - 0.32 * spin,
        0.026 * breath,
    );
    // Gaze leads the torso. Offset clavicle lift and rib expansion from pelvic motion.
    const gaze = windowed(t, 0.65, 0.84, 1.39, 1.74) - (jump ? 0 : 0.7 * windowed(t, 2.31, 2.54, 3.06, 3.45));
    const inhale = Math.sin(phase * 2 - 0.42) - Math.sin(-0.42);
    body.scale.set(1 + 0.009 * inhale, 1 + 0.006 * inhale, 1 + 0.023 * inhale);
    head.rotation.y +=
        0.18 * gaze + (jump ? 0.39 * windowed(t, 0.68, 0.89, 0.97, 1.22) + 0.28 * windowed(t, 1.26, 1.41, 1.48, 1.75) : 0);
    head.rotation.x += 0.039 * gaze - 0.08 * land;
    neck.rotation.set(head.rotation.x * 0.47, head.rotation.y * 0.4, head.rotation.z * 0.35);
    head.rotation.set(head.rotation.x * 0.53, head.rotation.y * 0.6, head.rotation.z * 0.65);
    const blink =
        windowed(t, 0.55, 0.61, 0.63, 0.735) +
        windowed(t, 2.08, 2.14, 2.15, 2.26) +
        (clip === 'idle' ? windowed(t, 4.52, 4.58, 4.59, 4.72) : 0);
    face.morphTargetInfluences![0] = blink;
    face.morphTargetInfluences![1] = 0.5 * gather + 0.74 * cheer + 0.9 * load + 0.45 * land;
    face.morphTargetInfluences![2] = 0.09 * (1 + inhale) + 0.68 * cheer + 0.42 * spin + 0.31 * land;
    // The hanging ties trail the chest, then settle after impact.
    const impactTime = Math.max(0, t - touchdown);
    const settle = jump ? Math.sin(impactTime * 19) * Math.exp(-impactTime * 5) * (1 - smooth(t, 2.1, 2.58)) : 0;
    tassels.forEach((tie, i) => {
        tie.rotation.x = -0.08 - 0.31 * load - 0.44 * arc - 0.17 * land - 0.14 * settle - 0.024 * inhale;
        tie.rotation.z = (i ? 1 : -1) * (0.29 * arc + 0.09 * cheer) + 0.04 * sway + 0.21 * settle;
    });
    for (const { s, hip, knee, ankle, clavicle, shoulder, elbow, forearm, wrist, fingers, thumb, knuckle, pad, guard } of limbs) {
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
        // The leading arm opens first. Forearm and fingers follow the shoulder.
        const gestureTime = t - 0.048 * s;
        const lift = big ? windowed(gestureTime, 1.08, 1.86, 2.38, 3.54) * (1 + 0.045 * s + 0.028 * Math.sin(phase * 3)) : 0;
        const reachOut = big ? windowed(gestureTime, 1.2, 1.96, 2.45, 3.65) : 0;
        const follow = big ? windowed(gestureTime, 1.31, 2.01, 2.5, 3.7) : 0;
        const shrug = 0.16 * lift + 0.085 * gather + 0.075 * spin + 0.018 * inhale;
        clavicle.rotation.set(0, -s * (0.19 * gather - 0.085 * lift + 0.03 * s * sway), s * shrug + 0.026 * sway);
        shoulder.rotation.set(
            0.14 + s * 0.117 + 0.031 * Math.sin(phase - 0.46) - 0.29 * gather + 0.64 * load - 0.21 * cheer,
            -s * (0.12 + 0.86 * gather - 0.47 * cheer),
            s * (0.213 + 0.014 * breath + s * 0.023 + 0.13 * gather + 1.47 * lift + spin * (1.25 - 0.87 * tuck) + 0.47 * land),
            'ZXY',
        );
        elbow.rotation.x = -0.48 - s * 0.155 - 0.029 * Math.sin(2 * phase - 0.33) - 1.62 * gather - 0.36 * reachOut - tuck * 1.38;
        const twist = s * (0.79 - 0.47 * reachOut - 0.27 * tuck + 0.08 * gather);
        forearm.rotation.y = twist;
        wrist.rotation.set(
            0.095 - 0.35 * gather + 0.14 * settle + 0.07 * sway,
            s * (1.32 - 0.86 * cheer - 0.5 * tuck) - twist,
            s * 0.17 * lift,
        );
        // Grip closes little finger first. Distal flexion follows the middle joint.
        const grip = 0.36 + 0.58 * tuck + 0.24 * load + 0.15 * land - 0.29 * follow + 0.032 * breath;
        fingers.forEach(({ base, middle, tip }, i) => {
            const bend = grip * (0.83 + i * 0.17);
            base.rotation.set(bend * 0.72, 0, s * (i - 1.5) * (0.087 + 0.07 * follow - 0.045 * tuck));
            middle.rotation.x = bend * 1.13;
            tip.rotation.x = bend * 0.73;
        });
        thumb.rotation.set(0.39 + 0.24 * grip, s * 0.22, -s * (0.64 - 0.28 * grip + 0.11 * lift));
        knuckle.rotation.set(0.33 + 0.48 * grip, 0, s * (0.28 + 0.46 * grip));
        pad.rotation.set(0.13 + 0.29 * grip, 0, s * 0.23);
        // Suspend each pauldron above the deltoid instead of twisting it with the biceps.
        const swing = 0.125 * lift + 0.104 * spin + 0.035 * land;
        guard.rotation.set(-0.07 * load, s * (0.16 * gather - 0.08 * lift), -s * swing);
        guard.position.set(s * (16 + 139 * swing), -16 * swing, 18 * lift);
    }
    // A central pendant rides on the higher of the two leg guards.
    const flex = Math.max(...limbs.map((l) => -l.hip.rotation.x));
    apron.rotation.x = -Math.max(0, flex - 0.16);
    apron.position.z = 258 + 72 * smooth(flex, 0.42, 1.21);
    apron.position.y = 40 + 66 * smooth(flex, 0.55, 1.21);
    gusset.position.y = apron.position.y - 14;
    gusset.scale.z = apron.position.z - 228;
    return { arc, cheer, gather, land, spin };
}
