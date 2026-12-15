import * as T from 'three';
import { Batch, type V } from '../wild/mesh';
const gold = 0xffb629,
    cream = 0xffefd0,
    black = 0x1b2031,
    wood = 0x88442b,
    red = 0xe23632,
    blue = 0x15689b,
    cyan = 0x44edf8;
export function box(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number, col: number) {
    const pts: V[] = [];
    for (const a of [-1, 1]) for (const v of [-1, 1]) for (const j of [-1, 1]) pts.push([x + (a * w) / 2, y + (v * h) / 2, z + (j * d) / 2]);
    for (const [a, v, j, k] of [
        [0, 1, 3, 2],
        [4, 6, 7, 5],
        [0, 4, 5, 1],
        [2, 3, 7, 6],
        [1, 5, 7, 3],
        [0, 2, 6, 4],
    ]) {
        b.tri(pts[a], pts[v], pts[j], col);
        b.tri(pts[a], pts[j], pts[k], col);
    }
}
export function model(kind: string, mat: T.Material) {
    const root = new T.Group(),
        b = new Batch(),
        o = b.oval.bind(b),
        r = b.rod.bind(b),
        cube = box.bind(null, b),
        sides = [-1, 1];
    function bone(batch: Batch, name: string, x: number, y: number, z: number) {
        const mesh = batch.add(root, mat);
        mesh.position.set(x, y, z);
        mesh.name = name;
        return mesh;
    }
    function flag(x: number, y: number, z: number, col: number) {
        r([x, y, z], [x, y + 1.6, z], 0.05, 0.04, wood);
        b.tri([x, y + 1.6, z], [x + 1.18, y + 1.24, z + 0.2], [x, y + 0.91, z], col);
    }
    function face(y: number, z: number, w: number) {
        for (const i of sides) {
            o(i * w, y, z, 0.069, 0.076, 0.056, gold);
            o(i * w, y, z - 0.043, 0.039, 0.055, 0.03, black);
        }
    }
    function leg(x: number, y: number, z: number, size: number, col: number, foot: number, sign: number) {
        const l = new Batch();
        l.rod([0, 0, 0], [0, -y * 0.53, 0.07], size, size * 0.68, col);
        l.rod([0, -y * 0.53, 0.07], [0, 0.09 - y, 0], size * 0.68, size * 0.51, col);
        l.oval(0, 0.1 - y, -0.035, size * 0.86, 0.11, size * 1.24, foot);
        bone(l, sign < 0 ? 'legL' : 'legR', x, y, z);
    }
    function human(y: number, shirt: number) {
        r([0, y + 0.68, 0], [0, y + 1.44, 0], 0.28, 0.37, shirt, 8);
        o(0, y + 1.71, 0, 0.276, 0.319, 0.276, kind === 'ghoul' ? 0x92be86 : 0xd89960);
        r([0, y + 1.82, 0], [0, y + 2, 0], 0.304, 0.24, black, 9);
        face(y + 1.7, -0.258, 0.11);
        for (const i of sides) {
            r([i * 0.31, y + 1.34, 0], [i * 0.445, y + 1, kind === 'ghoul' ? -0.59 : -0.17], 0.14, 0.095, shirt);
            o(i * 0.445, y + 0.94, kind === 'ghoul' ? -0.62 : -0.2, 0.102, 0.127, 0.1, 0xd89960);
            if (!y) leg(i * 0.162, 0.82, 0, 0.146, black, wood, i);
        }
        if (kind === 'kingdom') {
            r([0, 1.9, 0], [0, 2.1, 0], 0.31, 0.33, gold, 9);
            for (let j = 0; j < 7; j++) {
                const x = 0.28 * Math.cos(j * 0.898),
                    z = 0.28 * Math.sin(j * 0.898);
                r([x, 2, z], [x, 2.34, z], 0.12, 0, gold);
            }
            r([0, 0.36, 0.33], [0, 1.46, 0.17], 0.51, 0.3, red);
            cube(0, 1.39, 0.26, 0.7, 0.13, 0.43, cream);
        } else if (kind === 'west') {
            r([0, y + 1.88, 0], [0, y + 1.94, 0], 0.55, 0.56, wood, 12);
            r([0, y + 1.95, 0], [0, y + 2.18, 0], 0.33, 0.266, wood);
        } else {
            cube(0, y + 1.13, 0.3, 0.53, 0.63, 0.24, black);
            cube(0, y + 1.12, 0.444, 0.43, 0.31, 0.06, shirt);
            cube(0, y + 1.26, 0.49, 0.35, 0.055, 0.035, cream);
        }
    }
    const bird = kind === 'eagle',
        winged = bird || kind === 'dragon' || kind === 'wyvern';
    if (winged || ['dino', 'raptor', 'rex'].includes(kind)) {
        const col = bird
            ? 0x633822
            : kind === 'wyvern'
              ? 0x574187
              : winged
                ? 0xb42b22
                : kind === 'raptor'
                  ? 0xe08923
                  : kind === 'rex'
                    ? 0x9d3030
                    : 0x419469;
        const belly = bird ? 0xd29352 : winged ? 0xf88122 : 0xdacf7b;
        const y = winged ? 0 : 1.35;
        b.coat(
            [
                [-1.28, y + 0.29, 0.18, 0.18],
                [-0.76, y + 0.13, 0.45, 0.5],
                [0.09, y, 0.53, 0.55],
                [0.79, y - 0.06, 0.34, 0.31],
                [1.39, y, 0.135, 0.12],
                [bird ? 1.54 : 2.33, y + 0.16, 0.018, 0.02],
            ],
            [col, col, col, belly, belly],
        );
        const hy = y + (bird ? 0.23 : winged ? 0.78 : 0.86),
            hz = bird ? -1.07 : -1.55;
        r([0, y + 0.1, -0.71], [0, hy, hz + 0.11], 0.39, 0.27, bird ? cream : col);
        o(0, hy, hz, bird ? 0.31 : 0.4, bird ? 0.32 : 0.43, bird ? 0.43 : 0.56, bird ? cream : col);
        o(0, hy - 0.1, hz - 0.42, bird ? 0.14 : 0.33, 0.17, bird ? 0.28 : 0.49, bird ? gold : col);
        if (!bird) {
            o(0, hy - 0.28, hz - 0.41, 0.31, 0.12, 0.43, belly);
            for (let j = 0; j < 10; j++) {
                const z = -0.82 + j * 0.3,
                    h = y + 0.53 - 0.16 * z - 0.1 * z * z;
                r([0, h - 0.13, z], [0, h + 0.25, z + 0.15], 0.143, 0, winged ? gold : 0x164637);
            }
        }
        face(hy + 0.045, hz - 0.355, bird ? 0.205 : 0.283);
        for (const i of sides) {
            if (winged && !bird) r([i * 0.22, hy + 0.2, hz], [i * 0.47, hy + 0.64, hz + 0.58], 0.137, 0, cream);
            if (winged) {
                const l = new Batch();
                if (bird) {
                    l.rod([0, 0, 0], [i * 1.4, 0.13, -0.27], 0.35, 0.27, col);
                    for (let j = 0; j < 10; j++) {
                        const u = j / 9;
                        l.rod(
                            [i * (0.18 + u * 1.22), 0.09, -0.24],
                            [i * (0.36 + u * 1.77), -0.13, 0.92 - 0.64 * u],
                            0.173,
                            0.072,
                            j < 4 ? 0x895032 : 0x362029,
                        );
                        l.rod([i * (0.14 + u * 1.23), 0.19, -0.25], [i * (0.29 + u * 1.32), 0.127, 0.38 - 0.42 * u], 0.16, 0.101, 0x754028);
                    }
                    for (let j = 0; j < 3; j++) r([0, 0, 0.74], [i * (0.1 + 0.14 * j), -0.084, 1.59], 0.19, 0.079, cream);
                } else {
                    const elbow: V = [i * 0.89, 0.41, -0.04],
                        tip: V = [i * 1.56, 0.84, -0.64];
                    l.rod([0, 0, 0], elbow, 0.215, 0.131, col);
                    l.rod(elbow, tip, 0.131, 0.105, col);
                    const edge: V[] = [
                        [0, -0.08, 0.87],
                        [i * 0.78, 0, 1.28],
                        [i * 1.16, 0.01, 0.77],
                        [i * 1.82, 0.05, 1.07],
                        [i * 2.08, 0.21, 0.56],
                        [i * 2.79, 0.18, 0.54],
                        [i * 2.51, 0.39, 0.01],
                        [i * 2.84, 0.5, -0.37],
                        tip,
                    ];
                    for (let j = 1; j < edge.length; j++) {
                        l.tri(tip, edge[j - 1], edge[j], j % 2 ? 0xef501e : 0xf78229);
                        if (j % 2) l.rod(tip, edge[j], 0.084, 0.017, col);
                    }
                    l.tri(tip, [0, 0, 0], edge[0], red);
                    l.tri(tip, [0, 0, 0], elbow, col);
                    l.rod(tip, [i * 1.68, 1.13, -0.91], 0.084, 0, cream);
                    r([i * 0.27, -0.16, 0.26], [i * 0.49, -0.49, 0.95], 0.19, 0.085, col);
                }
                bone(l, i < 0 ? 'wingL' : 'wingR', i * 0.26, 0.16, -0.32);
            } else {
                leg(i * 0.357, 1.37, 0.15, 0.336, col, belly, i);
                r([i * 0.32, 1.54, -0.74], [i * 0.47, 1.28, -1.23], 0.133, 0.06, col);
            }
        }
    } else if (kind === 'shark' || kind === 'fish') {
        const fish = kind === 'fish',
            body = fish ? 0xff932d : 0x35689b;
        b.coat(
            [
                [-2, 0.01, 0.036, 0.03],
                [-1.38, 0.05, 0.444, 0.34],
                [-0.48, 0.01, 0.58, 0.54],
                [0.46, 0, 0.43, 0.45],
                [1.46, 0, 0.1, 0.13],
            ],
            [body, body, body, 0x82c9dc, cream],
        );
        b.tri([0, 0.31, -0.5], [0, 1.27, 0.26], [0, 0.34, 0.4], body);
        for (const i of sides) {
            b.tri([i * 0.31, 0, -0.7], [i * 1.51, -0.22, 0.46], [i * 0.32, 0, 0.1], body);
            o(i * 0.438, 0.106, -1.22, 0.064, 0.08, 0.096, black);
        }
        const tail = new Batch();
        for (const i of sides) tail.tri([0, 0, 0], [0, i * 0.8, 1], [0, 0, 0.56], body);
        bone(tail, 'tail', 0, 0, 1.36);
        if (fish) root.scale.setScalar(0.41);
    } else if (['lion', 'lioness', 'rival', 'gazelle', 'west', 'mustang'].includes(kind)) {
        const horse = kind === 'west' || kind === 'mustang',
            deer = kind === 'gazelle',
            male = kind === 'lion' || kind === 'rival';
        const fur = kind === 'west' ? 0x984427 : kind === 'mustang' ? 0xf0cd91 : kind === 'rival' ? 0xa14827 : 0xd68a32;
        const y = horse ? 1.28 : deer ? 0.96 : 0.92;
        o(0, y, 0, 0.43, 0.49, 1.09, fur);
        r([0, y, -0.55], [0, y + (horse ? 0.8 : 0.46), -0.91], 0.365, 0.29, fur);
        const h = y + (horse ? 0.91 : 0.45);
        if (male) {
            o(0, h, -0.83, 0.71, 0.76, 0.635, 0x793117);
            for (let j = 0; j < 11; j++) o(0.525 * Math.cos(j * 0.57), h + 0.542 * Math.sin(j * 0.57), -1, 0.21, 0.25, 0.33, 0x9e431a);
        }
        if (horse) r([0, y + 0.33, -0.44], [0, h + 0.14, -0.94], 0.14, 0.18, 0x422718);
        o(0, h, -1.18, 0.356, 0.346, 0.46, fur);
        o(0, h - 0.14, -1.52, 0.25, 0.187, 0.246, cream);
        o(0, h - 0.105, -1.714, 0.123, 0.1, 0.08, black);
        face(h + 0.06, -1.509, 0.196);
        for (const i of sides) {
            r([i * 0.21, h + 0.14, -1.04], [i * 0.34, h + 0.49, -1.08], 0.125, 0.023, fur);
            if (deer) r([i * 0.13, h + 0.22, -1.14], [i * 0.26, h + 0.93, -0.95], 0.055, 0.012, black);
            for (const j of sides) leg(i * 0.242, y, j * 0.618, deer ? 0.107 : 0.192, fur, horse ? black : fur, i * j);
        }
        const tail = new Batch();
        tail.rod([0, 0, 0], [0, -y * 0.5, 0.48], horse ? 0.135 : 0.05, 0.056, horse ? black : fur);
        tail.oval(0, -y * 0.53, 0.52, 0.082, 0.14, 0.12, wood);
        bone(tail, 'tail', 0, y + 0.16, 0.8);
        if (kind === 'west') {
            human(1.02, blue);
            for (const i of sides) r([i * 0.19, 1.83, 0], [i * 0.48, 1.06, -0.2], 0.152, 0.1, black);
        }
    } else if (['island', 'kingdom', 'city', 'guest', 'ghoul', 'raider'].includes(kind))
        human(0, kind === 'city' ? 0xff8628 : kind === 'guest' ? cyan : kind === 'ghoul' ? 0x762458 : kind === 'raider' ? red : blue);
    else if (kind === 'jeep') {
        cube(0, 0.55, 0, 1.81, 0.59, 3.12, red);
        cube(0, 1.07, 0.27, 1.59, 0.66, 1.94, 0x233440);
        cube(0, 1.46, 0.27, 1.71, 0.16, 2.03, red);
        for (const i of sides) {
            for (const j of sides) {
                r([i * 0.72, 0.45, j * 1.02], [i * 1.085, 0.45, j * 1.02], 0.46, 0.46, black, 12);
                r([i * 1.09, 0.45, j * 1.02], [i * 1.1, 0.45, j * 1.02], 0.236, 0.236, cream, 8);
                cube(i * 0.766, 1.12, 0.28 + j * 0.922, 0.122, 0.69, 0.113, red);
            }
            cube(i * 0.65, 0.649, 1.575, 0.346, 0.182, 0.06, gold);
            cube(i * 0.65, 0.654, -1.57, 0.344, 0.19, 0.06, cream);
            cube(0, 0.31, i * 1.58, 1.95, 0.18, 0.22, black);
        }
        r([0, 0.91, 1.49], [0, 0.91, 1.78], 0.485, 0.485, black, 14);
        r([0, 0.91, 1.79], [0, 0.91, 1.804], 0.245, 0.245, cream, 10);
    } else if (kind === 'space') {
        b.coat(
            [
                [-2.15, 0, 0.01, 0.01],
                [-0.64, 0, 0.58, 0.33],
                [0.82, 0, 0.621, 0.42],
                [1.43, 0, 0.53, 0.33],
            ],
            [cream, cream, 0x668299, black],
        );
        o(0, 0.3, -0.24, 0.405, 0.38, 0.785, blue);
        for (const i of sides) {
            b.tri([i * 0.21, 0, -1.66], [i * 2.32, 0, 1.32], [i * 0.33, 0, 0.8], cream);
            b.tri([i * 0.71, 0.03, -0.74], [i * 2.33, 0.03, 1.32], [i * 1.67, 0.03, 1.07], red);
            r([i * 0.84, 0, -0.7], [i * 0.84, 0, 1.46], 0.14, 0.28, black);
            r([i * 0.84, 0, 1.47], [i * 0.84, 0, 2.31], 0.21, 0, cyan);
            b.tri([i * 0.32, 0.24, 0.14], [i * 0.64, 1.01, 1.43], [i * 0.41, 0.24, 1.4], red);
        }
    } else if (kind === 'pirate' || kind === 'corsair') {
        const cloth = kind === 'pirate' ? cream : black;
        b.coat(
            [
                [-2.29, 0.59, 0.05, 0.12],
                [-1, 0.32, 0.89, 0.56],
                [0.8, 0.31, 0.99, 0.61],
                [1.65, 0.58, 0.81, 0.53],
                [1.68, 0.58, 0, 0],
            ],
            [wood, wood, 0x552835, black],
        );
        cube(0, 0.85, 0.19, 1.7, 0.14, 2.73, wood);
        cube(0, 0.84, 1.57, 1.5, 0.15, 0.12, gold);
        for (const i of sides) {
            r([i * 0.8, 0.92, 1.57], [i * 0.8, 0.92, -1.22], 0.07, 0.07, gold);
            r([i * 0.8, 0.94, 1.51], [0, 3.3, 0], 0.022, 0.022, wood);
        }
        r([0, 0.85, 0], [0, 3.88, 0], 0.091, 0.055, wood);
        for (let j = 0; j < 2; j++) {
            const y = 1.1 + 1.4 * j,
                w = 1.42 - 0.35 * j;
            r([-w, y + 1.23, 0], [w, y + 1.23, 0], 0.061, 0.061, wood);
            for (let k = 0; k < 6; k++) {
                const a = w * (k / 3 - 1),
                    d = a + w / 3;
                const col = k === 0 || k === 5 ? red : cloth;
                for (let f = 0; f < 2; f++) {
                    const h = y + f * 0.61,
                        u = f ? -0.361 : 0,
                        v = f ? 0 : -0.361;
                    b.tri([a, h, u], [d, h, u], [a, h + 0.61, v], col);
                    b.tri([a, h + 0.61, v], [d, h, u], [d, h + 0.61, v], col);
                }
            }
        }
        flag(0, 3.21, 0, red);
    } else if (['fort', 'keep', 'captured', 'house', 'dock', 'shelter'].includes(kind)) {
        const fort = ['fort', 'keep', 'captured'].includes(kind),
            roof = kind === 'captured' ? gold : fort ? blue : red;
        cube(0, 1.22, 0, 4, 2.52, 3.2, cream);
        r([0, 2.5, 0], [0, 4.4, 0], 3.02, 0, roof, 4);
        cube(0, 0.89, 1.62, 1, 1.78, 0.18, wood);
        flag(0, 4.11, 0, kind === 'captured' ? gold : red);
        for (const i of sides) {
            cube(i * 1.27, 1.65, 1.629, 0.57, 0.72, 0.15, kind === 'shelter' ? cyan : blue);
            if (fort)
                for (const j of sides) {
                    r([i * 2, 0, j * 1.58], [i * 2, 4.43, j * 1.58], 0.94, 0.76, 0xe3c8aa, 9);
                    r([i * 2, 4.43, j * 1.58], [i * 2, 6.42, j * 1.58], 1.09, 0.04, roof, 9);
                }
        }
    } else if (kind === 'gate') {
        for (const i of sides) {
            cube(i * 3.75, 2, 0, 0.36, 5.7, 0.36, red);
            for (let j = 0; j < 5; j++) cube(i * 3.75, j + 0.4, 0, 0.38, 0.43, 0.38, cream);
        }
        cube(0, 4.68, 0, 7.92, 0.68, 0.39, black);
        for (let i = -5; i <= 5; i++) cube(i * 0.67, 4.69, 0.2, 0.39, 0.34, 0.03, gold);
    } else if (kind === 'planet' || kind === 'station') {
        o(0, 0, 0, 2.84, 2.84, 2.84, kind === 'station' ? 0xbbd8e6 : 0x298ac8, 13);
        for (let i = 0; i < 32; i++) {
            const p = (j: number): V => [4 * Math.cos((j * Math.PI) / 16), Math.cos((j * Math.PI) / 16), 4 * Math.sin((j * Math.PI) / 16)];
            r(p(i), p(i + 1), 0.124, 0.124, gold);
        }
    } else if (kind === 'asteroid' || kind === 'ore' || kind === 'hill') {
        o(0, 0.44, 0, 1.42, 1.05, 1.16, 0x79667b);
        o(1, 0.27, 0.54, 0.88, 0.79, 0.78, 0x978383);
    } else if (kind === 'corral' || kind === 'plot') {
        for (const i of sides)
            for (const j of sides) {
                cube(i * 2, 0.68, j * 2, 0.19, 1.53, 0.19, wood);
                cube(i * 2, 0.75 + j * 0.24, 0, 0.15, 0.165, 4.2, wood);
            }
        flag(-2, 1, -2, red);
    } else if (kind === 'logs' || kind === 'camp') {
        for (const i of [-1, 0, 1]) r([-1, 0.4, i * 0.49], [1, 0.4, i * 0.49], 0.32, 0.32, wood);
        if (kind === 'camp') r([0, 0.51, 0], [0, 2.32, 0], 0.68, 0, gold);
    } else if (kind === 'jelly') {
        o(0, 0.36, 0, 0.9, 0.72, 0.9, 0xea43c8);
        for (let i = -2; i <= 2; i++) r([i * 0.317, 0.11, 0], [i * 0.319, -1.09, 0.22], 0.092, 0.043, 0xfcb4ed);
    } else if (kind === 'nest') {
        r([0, 0, 0], [0, 2.27, 0], 2.41, 1.81, 0x786355);
        r([0, 2.22, 0], [0, 2.73, 0], 1.41, 1.8, wood);
        for (const i of sides) o(i * 0.47, 2.77, 0, 0.38, 0.57, 0.38, cream);
    } else {
        cube(0, 0.64, 0, 2, 1.17, 1.41, wood);
        for (const i of sides) cube(i * 0.66, 0.63, 0, 0.17, 1.26, 1.47, gold);
        cube(0, 0.74, 0, 2.07, 0.12, 1.49, gold);
    }
    b.add(root, mat);
    return root;
}
