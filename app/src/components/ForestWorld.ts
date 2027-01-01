import { bridgeAt, floorAt } from './sprintTrack';
import { ForestModels } from './ForestModels';
import { slidePose } from './slidePose';
import * as T from 'three';
import type { SprintState } from './SprintView';

const rand = (i: number) => {
    const a = Math.sin(i * 173.91 + 84) * 43758;
    return a - Math.floor(a);
};

const lane = 2.35;

// Turn a hand-drawn silhouette around its vertical axis, with soft edges between rings.
function profile(points: [number, number][], sides = 12) {
    return new T.LatheGeometry(
        points.map(([r, y]) => new T.Vector2(r, y)),
        sides,
    );
}

/** A plump heart, one metre wide. */
function heart() {
    const line = new T.Shape().moveTo(0, -0.46).bezierCurveTo(-0.78, 0.04, -0.46, 0.62, 0, 0.24).bezierCurveTo(0.46, 0.62, 0.78, 0.04, 0, -0.46);
    return new T.ExtrudeGeometry(line, { depth: 0.14, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -0.07);
}

function shadowMask() {
    const size = 64;
    const pixels = new Uint8Array(size * size * 4).fill(255);
    for (let i = 0; i < size * size; i++) {
        const radius = Math.hypot((i % size) - 31.5, Math.floor(i / size) - 31.5) / 32;
        pixels[i * 4 + 3] = 255 * (1 - T.MathUtils.smoothstep(radius, 0.44, 1));
    }
    const mask = new T.DataTexture(pixels, size, size);
    mask.magFilter = T.LinearFilter;
    mask.needsUpdate = true;
    return mask;
}

function brush() {
    const mesh = profile(
        [
            [0, 0],
            [0.14, 0.04],
            [0.23, 0.32],
            [0.34, 0.65],
            [0.38, 0.88],
            [0.36, 1.04],
            [0.3, 1.2],
            [0.19, 1.38],
            [0.09, 1.5],
            [0, 1.65],
        ],
        20,
    );
    const p = mesh.getAttribute('position');
    const colors = [];
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i),
            angle = Math.atan2(p.getX(i), p.getZ(i));
        const tuft = Math.cos(5 * angle);
        const edge = y > 1 && y < 1.1;
        p.setXYZ(i, p.getX(i) + 0.29 * y * y, y + (edge ? 0.1 * tuft : 0), p.getZ(i) + 0.22 * Math.sin(3 * y));
        colors.push(...new T.Color(y >= 1.04 ? 0xfff2ce : y > 0.7 ? 0xff8616 : 0xed4509).toArray());
    }
    mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    mesh.computeVertexNormals();
    return mesh;
}

// A handful of instanced draws for the entire forest. All transforms are local to the camera.
export class ForestWorld {
    private readonly renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    private readonly scene = new T.Scene();
    private readonly models: ForestModels;
    private readonly sky = new T.DataTexture(new Uint8Array([255, 232, 181, 255, 158, 230, 250, 255, 72, 177, 243, 255]), 1, 3);
    private readonly camera = new T.PerspectiveCamera(60, 1, 0.08, 135);
    private readonly matrix = new T.Object3D();
    private readonly colour = new T.Color();
    private readonly material = new T.MeshStandardMaterial({ roughness: 0.74 });
    private readonly fur = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 });
    private readonly light = new T.MeshBasicMaterial();
    private readonly shadow = new T.MeshBasicMaterial({ map: shadowMask(), transparent: true, opacity: 0.42, depthWrite: false });
    private batches: T.InstancedMesh[] = [];
    private batch(geo: T.BufferGeometry, capacity: number, mat: T.Material = this.material) {
        const m = new T.InstancedMesh(geo, mat, capacity);
        m.frustumCulled = false;
        m.count = 0;
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        this.batches.push(m);
        this.scene.add(m);
        return m;
    }
    private readonly mint = new T.MeshBasicMaterial({ transparent: false, alphaTest: 0.45 });
    private readonly coins = this.batch(new T.CircleGeometry(0.5, 32), 64, this.mint);
    private box = this.batch(new T.BoxGeometry(), 2350);
    private gem = this.batch(new T.DodecahedronGeometry(0.5), 850);
    private cone = this.batch(new T.ConeGeometry(0.5, 1, 7), 700);
    private tube = this.batch(new T.CylinderGeometry(0.5, 0.5, 1, 14), 480);
    private glow = this.batch(new T.IcosahedronGeometry(0.5, 1), 250, this.light);
    private readonly halo = this.batch(new T.CircleGeometry(0.5, 16), 64,
        new T.MeshBasicMaterial({ map: this.shadow.map, transparent: true, opacity: 0.23, fog: false, depthWrite: false, blending: T.AdditiveBlending }));
    private shade = this.batch(new T.CircleGeometry(0.5, 14), 260, this.shadow);
    private ball = this.batch(new T.SphereGeometry(0.5, 20, 14), 90);
    private crown = this.batch(new T.IcosahedronGeometry(0.5, 1), 520);
    private tuft = this.batch(
        profile(
            [
                [0, -0.5],
                [0.38, -0.46],
                [0.5, -0.29],
                [0.46, -0.08],
                [0.3, 0.19],
                [0.08, 0.46],
                [0, 0.5],
            ],
            16,
        ),
        50,
    );
    private pine = this.batch(
        profile(
            [
                [0, -0.49],
                [0.41, -0.49],
                [0.5, -0.41],
                [0.48, -0.33],
                [0.27, -0.02],
                [0.04, 0.46],
                [0, 0.5],
            ],
            10,
        ),
        180,
    );
    private readonly heart = this.batch(heart(), 12);
    private tail = this.batch(brush(), 1, this.fur);
    private rig = new T.Object3D();
    private head = new T.Matrix4();
    private pivot = new T.Matrix4();
    get canvas() {
        return this.renderer.domElement;
    }
    /** @param models the forest-sprint pack's address (`host.packUrl`); '' = the drawn shapes only */
    constructor(models = '') {
        if (models) {
            this.mint.map = new T.TextureLoader().load(models + '../gold/games/forest-sprint/coin@2x.webp');
            this.mint.map.colorSpace = T.SRGBColorSpace;
        }
        this.models = new ForestModels(this.scene, models);
        this.sky.colorSpace = T.SRGBColorSpace;
        this.sky.magFilter = T.LinearFilter;
        this.sky.needsUpdate = true;
        this.scene.background = this.sky;
        this.scene.fog = new T.FogExp2(0xaddce6, 0.017);
        this.scene.add(new T.HemisphereLight(0xfffaff, 0xf2ab99, 1.55));
        const sun = new T.DirectionalLight(0xfff1cc, 2.33);
        sun.position.set(-6, 10, 4);
        const rim = new T.DirectionalLight(0xffdf96, 1.75);
        rim.position.set(3, 4, -7);
        this.scene.add(sun, rim);
    }
    resize(w: number, h: number) {
        const scale = Math.min(devicePixelRatio, 1.6, Math.sqrt(800000 / (w * h)));
        this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
        this.camera.aspect = w / h;
        this.camera.fov = T.MathUtils.clamp(60 / Math.sqrt(this.camera.aspect), 48, 72);
        this.camera.updateProjectionMatrix();
    }
    private put(
        m: T.InstancedMesh,
        c: number,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        rx = 0,
        ry = 0,
        rz = 0,
        parent?: T.Matrix4,
    ) {
        const o = this.matrix;
        o.position.set(x, y, z);
        o.scale.set(w, h, d);
        o.rotation.set(rx, ry, rz, 'YXZ');
        o.updateMatrix();
        if (parent) o.matrix.premultiply(parent);
        m.setMatrixAt(m.count, o.matrix);
        m.setColorAt(m.count++, this.colour.setHex(c));
    }
    /** Where a thing of the track is on the picture (parts of its width and height), and how big a metre is there. */
    project(s: SprintState, at: number, l: number, height: number) {
        const d = at - s.distance;
        const x = Math.sin((s.distance + d * 0.32) * 0.041) * Math.min(1, (d * d) / 1300) * 6 + l * lane;
        const on = (px: number) => new T.Vector3(px, height, -d).project(this.camera);
        const p = on(x);
        return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, unit: (on(x + 1).x - p.x) / 2 };
    }
    private groundShadow(x: number, z: number, w: number, d: number, floor = 0, slope = 0) {
        this.put(this.shade, 0x44213b, x, floor + 0.035, z, w, d, 1, -Math.PI / 2 + Math.atan(slope));
    }
    private fox(s: SprintState, t: number) {
        const ready = s.phase === 'ready',
            slide = slidePose(s.time - s.slideSince, s.slide),
            air = s.y > 0;
        const stride = s.distance * 1.95,
            run = !ready && !air;
        const slope = s.floor ? bridgeAt(s.distance)!.slope : 0;
        this.groundShadow(s.x * lane, 0, 0.94 - s.y * 0.18, 1.32 - s.y * 0.27, s.floor, slope);
        this.groundShadow(s.x * lane, 0, 1.55 - s.y * 0.22, 1.87 - s.y * 0.36, s.floor, slope);
        const bob = ready ? 0.036 * Math.sin(t * 3) : run ? 0.07 * Math.cos(stride * 2) * (1 - slide) : 0;
        this.rig.position.set(s.x * lane, s.floor + s.y + bob, 0);
        const turn = Math.min(1, s.time * 3);
        this.rig.rotation.set(
            air ? Math.max(-0.25, Math.min(0.25, s.vy * 0.035)) : Math.atan(slope),
            Math.PI * (1 - turn) - 0.35 * (s.lane - s.x),
            -0.17 * (s.lane - s.x),
            'YXZ',
        );
        this.rig.scale.setScalar(ready ? 1.36 : 1);
        this.rig.updateMatrix();
        if (this.models.fox) {
            this.models.fox.draw(this.rig, s, t, slide);
            if (slide) this.dust(s, slide);
            return;
        }
        let parent = this.rig.matrix;
        const part = (m: T.InstancedMesh, c: number, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) =>
            this.put(m, c, x, y, z, w, h, d, rx, ry, rz, parent);
        const orange = 0xff6818,
            cream = 0xfff2d5,
            brown = 0x392136;
        part(this.ball, orange, 0, 0.68 - 0.19 * slide, 0, 0.97, 0.95, 1.64);
        part(this.ball, cream, 0, 0.62 - 0.19 * slide, -0.38, 0.88, 0.84, 0.83);
        for (const side of [-1, 1]) {
            for (const end of [-1, 1]) {
                const swing = air ? end * 0.92 : run ? 0.83 * Math.sin(stride + side * 0.55 + end * 1.57) : 0;
                // Hind legs trail behind, front paws reach forward along the track.
                const a = swing * (1 - slide) - end * 1.35 * slide;
                const z = end * 0.45;
                const spread = side * 0.15 * slide;
                part(this.ball, orange, side * 0.26 + spread, 0.48 - 0.19 * slide, z - 0.18 * Math.sin(a), 0.38, 0.63, 0.42, a);
                part(
                    this.ball,
                    brown,
                    side * 0.27 + spread,
                    0.21 + 0.23 * (1 - Math.cos(swing)) * (1 - slide),
                    z - 0.43 * Math.sin(a),
                    0.245,
                    0.43,
                    0.27,
                    a,
                );
                part(
                    this.ball,
                    brown,
                    side * 0.27 + spread,
                    0.11 + 0.42 * (1 - Math.cos(swing)) * (1 - slide),
                    z - 0.51 * Math.sin(a) - 0.05,
                    0.29,
                    0.24,
                    0.39,
                    swing * 0.5 * (1 - slide),
                );
            }
        }
        // Rotate the entire face about the neck. Each feature keeps its original volume.
        this.head
            .makeTranslation(0, 1.24 - 0.63 * slide, -0.56 - 0.55 * slide)
            .multiply(this.pivot.makeRotationX(-0.18 * slide))
            .multiply(this.pivot.makeTranslation(0, -1.24, 0.56))
            .premultiply(this.rig.matrix);
        parent = this.head;
        // Broad cheeks, dark ear tips and a swept fringe keep the silhouette readable from behind.
        const blink = ready && t % 3.8 < 0.12 ? 0.13 : 1;
        part(this.ball, orange, 0, 1.24, -0.56, 1.49, 1.19, 1.23);
        for (const side of [-1, 1]) {
            const x = side * 0.46;
            part(this.tuft, brown, x, 1.76 - 0.18 * slide, -0.48 + 0.29 * slide, 0.67, 0.99, 0.47, 1.24 * slide, 0, -side * 0.37);
            part(this.tuft, orange, x, 1.66 - 0.18 * slide, -0.49 + 0.29 * slide, 0.71, 0.83, 0.5, 1.24 * slide, 0, -side * 0.37);
            part(this.tuft, 0x842142, x, 1.73 - 0.18 * slide, -0.665 + 0.29 * slide, 0.46, 0.68, 0.19, 1.24 * slide, 0, -side * 0.37);
            part(this.tuft, 0xffad81, x, 1.68 - 0.18 * slide, -0.712 + 0.29 * slide, 0.35, 0.47, 0.16, 1.24 * slide, 0, -side * 0.37);
            part(this.ball, cream, side * 0.33, 1.085, -0.91, 0.73, 0.5, 0.56, 0, 0, side * 0.19);
            for (let k = 0; k < 2; k++) {
                part(this.tuft, k ? 0xff8a15 : cream, side * (0.57 + 0.035 * k), 1.04 + 0.14 * k, -0.64, 0.38, 0.55, 0.49, 0, 0, -side * 1.14);
            }
            part(this.ball, 0x42192c, side * 0.291, 1.39, -1.099, 0.267, 0.35 * blink, 0.153, 0, -side * 0.26);
            if (blink === 1) {
                part(this.ball, 0x994212, side * 0.29, 1.365, -1.128, 0.223, 0.275, 0.145);
                part(this.ball, 0x221529, side * 0.28, 1.395, -1.15, 0.188, 0.252, 0.137);
                part(this.glow, 0xffffff, side * 0.28 + 0.034, 1.45, -1.214, 0.073, 0.082, 0.046);
                part(this.glow, 0xffe491, side * 0.28 - 0.036, 1.34, -1.208, 0.033, 0.033, 0.023);
            }
            part(this.ball, 0x9c3218, side * 0.32, 1.593, -1.002, 0.237, 0.073, 0.115, 0, 0, -side * 0.22);
            part(this.ball, 0xff9167, side * 0.47, 1.185, -1.15, 0.185, 0.075, 0.05);
            part(this.ball, 0x5c2142, side * 0.094, 1.064, -1.283, 0.228, 0.064, 0.083, 0, 0, side * 0.22);
            for (const toe of [-1, 1]) if (ready) part(this.ball, 0x613337, side * 0.27 + toe * 0.06, 0.102, -0.64, 0.12, 0.13, 0.116);
        }
        for (let i = -1; i <= 1; i++)
            part(
                this.tuft,
                i === 0 ? 0xffac20 : 0xff8616,
                i * 0.14,
                1.803 - 0.075 * slide,
                -0.63 + 0.09 * slide,
                0.24,
                0.46 - 0.09 * Math.abs(i),
                0.42,
                -0.57 + 1.85 * slide,
                0,
                -0.55,
            );
        part(this.ball, cream, 0, 1.151, -1.104, 0.562, 0.343, 0.468);
        part(this.ball, brown, 0, 1.207, -1.331, 0.255, 0.164, 0.149);
        part(this.glow, 0xffe2cf, 0.045, 1.242, -1.393, 0.074, 0.032, 0.035);
        parent = this.rig.matrix;
        // Rolled red kerchief, brass clasp and two streaming ends.
        part(this.ball, 0x8c1414, 0, 0.89 - 0.31 * slide, -0.39 - 0.1 * slide, 1.25, 0.44, 1.18, 0.16);
        part(this.ball, 0xf22718, 0, 0.957 - 0.31 * slide, -0.39 - 0.1 * slide, 1.29, 0.389, 1.21, 0.17);
        part(this.ball, 0xffb211, 0, 0.83 - 0.31 * slide, -0.975 - 0.1 * slide, 0.31, 0.31, 0.147);
        part(this.ball, 0x00dedd, 0, 0.835 - 0.31 * slide, -1.041 - 0.1 * slide, 0.19, 0.19, 0.096);
        part(this.ball, 0xb41513, -0.455, 1.046 - 0.31 * slide, 0.043 - 0.1 * slide, 0.382, 0.37, 0.352);
        for (const i of [0, 1]) {
            const angle = 0.13 + Math.sin(t * 9 + i) * 0.13;
            part(
                this.tuft,
                i ? 0xb51817 : 0xff3323,
                -0.6 - i * 0.12,
                1.018 - 0.31 * slide - angle * 0.47,
                0.45 - i * 0.12,
                0.34,
                1.21 - i * 0.26,
                0.109,
                Math.PI / 2 + angle,
                -0.3 - i * 0.36,
            );
        }
        part(
            this.tail,
            0xffffff,
            0,
            0.65 - 0.17 * slide,
            0.44,
            1,
            1,
            1,
            1.4 + 0.22 * slide + 0.16 * Math.sin(t * 5) * (1 - slide),
            0.39 * Math.sin(t * 4) + 0.09 + 0.28 * slide,
        );
        if (slide) this.dust(s, slide);
    }
    private dust(s: SprintState, slide: number) {
        for (let i = 0; i < 10; i++) {
            const phase = (s.time * 3 + i * 0.31) % 1;
            const size = slide * (1 - phase) * 0.235;
            this.put(this.crown, 0xffdb9c, (i % 2 ? 1 : -1) * (0.46 + phase * 0.54), 0.09 + 0.18 * phase, 0.55 + phase * 1.65, size, size, size, 0, 0, 0, this.rig.matrix);
        }
    }
    private watchtower(x: number, z: number, t: number) {
        const pi = Math.PI;
        this.put(this.tube, 0x806579, x, 2.13, z, 3.33, 4.84, 3.33);
        for (let row = 0; row < 5; row++) {
            for (let i = 0; i < 5; i++) {
                const a = ((i - 2 + (row % 2) * 0.5) * pi) / 5;
                this.put(
                    this.box,
                    (i + row) % 3 ? 0xffd697 : 0xf4b572,
                    x + 1.53 * Math.sin(a),
                    0.42 + row * 0.88,
                    z + 1.53 * Math.cos(a),
                    1.04,
                    0.83,
                    0.47,
                    0,
                    a,
                );
            }
        }
        for (const y of [0.51, 4.32]) this.put(this.tube, 0x91452a, x, y, z, 4, 0.42, 4);
        this.put(this.tube, 0xffac20, x, 4.58, z, 4.05, 0.2, 4.05);
        for (const side of [-1, 0, 1]) {
            const a = (side * pi) / 3;
            const windowPart = (m: T.InstancedMesh, c: number, y: number, w: number, h: number, r: number) =>
                this.put(m, c, x + r * Math.sin(a), y, z + r * Math.cos(a), w, h, 0.22, 0, a);
            windowPart(this.box, 0x432538, 2.61, 0.85, 1.16, 1.825);
            windowPart(this.crown, 0x432538, 3.18, 0.86, 0.88, 1.824);
            windowPart(this.box, 0xff9111, 2.64, 0.52, 0.97, 1.88);
            windowPart(this.crown, 0xffbb29, 3.12, 0.52, 0.57, 1.9);
            windowPart(this.box, 0x7d3822, 2, 0.99, 0.2, 1.93);
        }
        for (let i = 0; i < 3; i++) {
            const size = 5.1 - 1.21 * i;
            this.put(this.pine, [0x152997, 0x1756d1, 0x218eff][i], x, 5.64 + i * 0.75, z, size, 2.45, size);
        }
        this.put(this.tube, 0xffa51b, x, 8.48, z, 0.15, 2.55, 0.15);
        this.put(this.crown, 0xffbd18, x, 9.78, z, 0.41, 0.41, 0.41);
        for (let i = 0; i < 6; i++)
            this.put(
                this.box,
                i === 1 ? 0xffb207 : 0xf72d36,
                x + 0.16 + i * 0.3,
                9 + 0.13 * Math.sin(t * 4 - i * 0.82),
                z,
                0.34,
                1 - i * 0.125,
                0.09,
            );
    }
    draw(s: SprintState, t: number) {
        this.models.begin();
        for (const m of this.batches) m.count = 0;
        const dist = s.distance,
            aspect = this.camera.aspect;
        const fov = (this.camera.fov * Math.PI) / 180;
        const behind = Math.max(6.65, 3.24 / Math.tan(fov / 2), 2.42 / (aspect * Math.tan(fov / 2)));
        const high = 4.25 + 0.32 * (s.y + s.floor - s.cameraFloor);
        this.camera.position.set(s.x * lane * 0.62, high + s.cameraFloor, behind);
        this.camera.rotation.x = -Math.atan2(high - 0.78, behind) + fov * (0.184 - 0.027 * (1 - Math.min(1, s.time * 3)));
        const curve = (d: number) => Math.sin((dist + d * 0.32) * 0.041) * Math.min(1, (d * d) / 1300) * 6;
        const pi = Math.PI;
        for (let i = -6; i <= 6; i++) {
            const h = 12 + rand(i) * 19;
            this.put(this.cone, 0x28657d, i * 11, h * 0.31, -64, 30, h, 26);
            this.put(this.cone, 0xe2fcff, i * 11, h * 0.705, -64, 6.45, h * 0.213, 5.6);
        }
        this.put(this.glow, 0xfff9c4, 10, 13, -56, 8, 8, 8);
        this.put(this.box, 0x779739, 0, -0.52, -39, 140, 0.55, 115);
        for (let i = Math.floor(dist / 2) - 5; i < dist / 2 + 45; i++) {
            const d = i * 2 - dist,
                z = -d,
                x = curve(d),
                a = -(curve(d + 1) - curve(d - 1)) * 0.5;
            this.put(this.box, 0xa1653a, x, -0.22, z, 7.56, 0.37, 2.28, 0, a);
            for (const l of [-1, 0, 1]) {
                const col = [0xeaae68, 0xf1ba77, 0xe8a763, 0xf6c783][Math.floor(rand(i * 3 + l) * 4)];
                this.put(this.box, col, x + l * lane, -0.105, z - l * lane * a, 2.23, 0.21, 1.975, 0, a);
                if (d < 37) {
                    for (const side of [-1, 1]) {
                        const offset = l * lane + side * 0.91;
                        this.put(this.box, i % 2 ? 0xf2b56c : 0xe7a461, x + offset, -0.08, z - offset * a, 0.37, 0.18, 1.94, 0, a);
                        this.put(this.box, 0xffd294, x + offset, 0.012, z - offset * a - 0.95, 0.36, 0.01, 0.047, 0, a);
                    }
                }
                const dx = rand(i * 13 + l) - 0.5;
                this.put(this.box, 0xd78f52, x + l * lane + dx, 0.004, z + dx, 0.22, 0.009, 0.08, 0, a);
            }
            for (const sign of [-1, 1]) {
                const edge = x + sign * 1.175;
                this.put(this.box, 0x7d9940, edge, -0.024, z - sign * 1.175 * a, 0.14, 0.042, 2.04, 0, a);
                if (d < 26) {
                    const seed = i * 31 + sign * 55;
                    this.put(this.cone, 0x86bd25, edge, 0.028, z + rand(seed), 0.085, 0.22, 0.09, 0, 0, sign * 0.28);
                    this.put(this.cone, 0xb7d439, edge, 0.031, z + rand(seed) + 0.046, 0.08, 0.16, 0.09, 0, 0, -sign * 0.29);
                }
                this.put(this.box, i % 2 ? 0xa35e3a : 0xc88147, x + sign * 3.65, 0.015, z - sign * 3.65 * a, 0.32, 0.27, 2.18, 0, a);
                const j = i * 47 + sign * 91;
                const side = x + sign * (4.35 + rand(j) * 1.3);
                this.put(this.crown, i % 3 ? 0x65c223 : 0xff9920, side, 0.13, z, 2.35, 1.2, 2.8);
                if (!this.models.place('rock', side + sign * 0.8, -0.36, z, 2.4, 1.4 + rand(j) * 1.6, 2.2, j))
                    this.put(this.gem, 0x596378, side + sign * 0.8, 0.18, z, 2, 1.5, 2);
                for (let k = 0; k < 3; k++) {
                    this.put(
                        this.cone,
                        k === 0 ? 0xffbe2e : 0xb6d930,
                        x + sign * (3.92 + rand(j + k) * 0.5),
                        0.3,
                        z + k * 0.29,
                        0.36,
                        0.91,
                        0.27,
                        0,
                        0,
                        sign * (k - 1) * 0.52,
                    );
                }
                if (i % 2 === 0) {
                    const tx = side + sign * (1.15 + rand(j + 1) * 3),
                        h = 5 + rand(j) * 7;
                    const tower = i > 12 && Math.abs(i % 12) === (sign === 1 ? 4 : 8);
                    const maple = rand(j + 2) < 0.48;
                    const width = maple ? Math.min(h * 0.86, 6.6) : h * 0.54;
                    const tree = !tower && this.models.place(maple ? 'maple' : 'fir', tx, -0.38, z, width, h, width, j);
                    if (!tower && !tree) this.put(this.tube, 0x804127, tx, h * 0.24, z, 0.77, h * 0.6, 0.77);
                    this.put(this.shade, 0x603452, x + sign * 3.86, 0.017, z, 2.5 + rand(j) * 3, 1.15, 1, -Math.PI / 2, 0.32);
                    this.put(this.shade, 0x603452, x + sign * 3.24, 0.018, z + 0.31, 1.65, 1.38, 1, -Math.PI / 2);
                    if (tower) {
                        this.watchtower(tx, z, t);
                    } else if (!tree && maple) {
                        for (let k = 0; k < 3; k++)
                            this.put(
                                this.crown,
                                [0xde3913, 0xff7510, 0xffbb12][k],
                                tx + Math.sin(j + k) * 1.25,
                                h * 0.56 + k * 1.15,
                                z,
                                5 - k * 0.4,
                                4.5 - k * 0.45,
                                4.5,
                            );
                    } else if (!tree) {
                        for (let k = 0; k < 3; k++)
                            this.put(this.pine, [0x00614b, 0x00a057, 0x77d832][k], tx, h * (0.42 + 0.17 * k), z, 5 - k, h * 0.54, 5 - k);
                    }
                    this.put(this.cone, 0x11615d, tx + sign * 6, 5, z, 8, 14 + rand(j + 4) * 7, 9);
                }
                if (i % 3 === 0) {
                    const px = x + sign * 3.99;
                    this.put(this.box, 0x723422, px, 0.54, z, 0.23, 1.42, 0.23);
                    this.put(this.box, 0xffce70, px, 1.27, z, 0.31, 0.16, 0.31);
                    this.put(this.box, 0xac5d32, x + sign * 4, 0.69, z, 0.13, 0.2, 6.25, 0, a);
                }
            }
            if (i % 3 === 0) {
                const x0 = x + (rand(i) * 2 - 1) * 3.1;
                this.put(this.box, 0xe66a16, x0, 0.027, z + 0.2, 0.19, 0.035, 0.28, 0, i * 0.8);
                this.put(this.box, 0xffc122, x0 + 0.15, 0.032, z + 0.35, 0.24, 0.036, 0.34, 0, i * 0.6);
            }
            const leaf = rand(i * 19);
            this.put(this.box, i % 2 ? 0xffd12b : 0xde4a12, x + 6 * (leaf - 0.5), 0.025, z, 0.21, 0.02, 0.28, 0, i);
            this.put(
                this.box,
                0xffbb1d,
                x + 8 * (rand(i) - 0.5),
                0.6 + ((((40 + leaf * 5 - t * 0.6) % 5) + 5) % 5),
                z,
                0.16,
                0.03,
                0.13,
                t + i,
                i,
                t,
            );
        }

        // Planks, golden stringers, cross-braced supports and painted uphill chevrons.
        for (let at = Math.floor(dist) - 7; at < dist + 74; at++) {
            const b = bridgeAt(at + 0.5);
            if (!b) continue;
            const d = at + 0.5 - dist, x = curve(d) + b.lane * lane, z = -d;
            const dx = curve(d + 0.5) - curve(d - 0.5);
            const yaw = -Math.atan(dx), pitch = Math.atan(b.slope);
            const length = Math.hypot(1, dx, b.slope);
            this.put(this.box, at % 2 ? 0xae5727 : 0xc97436, x, b.height - 0.115, z, 2.26, 0.22, length - 0.012, pitch, yaw);
            for (const sign of [-1, 1]) {
                const edge = x + sign * 1.05;
                this.put(this.box, 0xffb523, edge, b.height - 0.05, z, 0.16, 0.2, length + 0.09, pitch, yaw);
                if (at % 4 === 0 && b.height > 0.6) {
                    this.put(this.box, 0x713420, edge, b.height / 2, z, 0.21, b.height, 0.23);
                    this.put(this.box, 0x934724, edge, b.height - 0.64, z, 0.14, 0.16, 1.42, 0.77);
                    this.put(this.box, 0xffdc77, edge, b.height + 0.07, z, 0.22, 0.1, 0.23);
                }
                if (b.slope > 0 && at % 3 === 0)
                    this.put(this.box, 0xffef88, x + sign * 0.34, b.height + 0.025, z, 0.8, 0.035, 0.16, pitch, -sign * 0.5, -sign * 0.12);
            }
        }
        // The title tableau echoes the lobby illustration. Its side logs never enter the simulation.
        if (s.phase === 'ready') {
            for (const side of [-1, 1]) {
                const x = side * lane;
                const z = side > 0 ? -6.5 : -5.7;
                if (this.models.place('log', x, 0, z, 2.18, 0.85, 0.86, side * 0.11))
                    this.groundShadow(x, z, 2.3, 1.18);
            }
        }
        for (const o of s.objects) {
            const d = o.at - dist;
            if (d > 73 || d < -1.4) continue;
            const intro = o.kind === 'coin' && o.at < 18 ? 1 - T.MathUtils.smoothstep(s.time, 0, 0.27) : 0;
            const x = curve(d) + T.MathUtils.lerp(o.lane, 1, intro) * lane,
                z = -d;
            if (o.kind === 'heart') {
                const y = o.height + 0.07 * Math.sin(t * 5 + o.at);
                const size = 0.86 + 0.07 * Math.sin(t * 7);
                if (d < 26) this.put(this.halo, 0xff4460, x, y, z, 1.7, 1.7, 1, -0.25);
                this.groundShadow(x, z, 0.6, 0.5);
                this.put(this.heart, 0xff2f4d, x, y, z, size, size, size, 0, 0.5 * Math.sin(t * 2.4));
                continue;
            }
            if (o.kind === 'coin') {
                const y = o.height + 0.07 * Math.sin(t * 5 + o.at) + intro * (1.3 + 0.82 * Math.sin(d * 0.25 - 0.45));
                const scale = 1 + intro * 0.25;
                if (d < 26) this.put(this.halo, 0xffac12, x, y, z, 1.52 * scale, 1.52 * scale, 1, -0.25);
                const floor = floorAt(o.at, o.lane);
                this.groundShadow(x, z, 0.55, 0.44, floor, floor ? bridgeAt(o.at)!.slope : 0);
                const yaw = Math.sin(t * 3 + o.at * 0.21) * 0.85;
                this.put(this.tube, 0xf19b13, x, y, z, scale, 0.14 * scale, scale, pi / 2, yaw);
                this.put(this.coins, this.mint.map ? 0xffffff : 0xffdb40, x + Math.sin(yaw) * 0.08 * scale, y,
                    z + Math.cos(yaw) * 0.08 * scale, scale, scale, 1, 0, yaw);
                const sparkle = 0.04 + 0.035 * Math.sin(t * 7 + o.at);
                this.put(this.glow, 0xfffbe0, x + 0.28, y + 0.17, z + 0.08, sparkle, sparkle * 3, sparkle);
                this.put(this.glow, 0xfffbe0, x + 0.28, y + 0.17, z + 0.08, sparkle * 3, sparkle, sparkle);
                continue;
            }
            this.groundShadow(x, z, 2.4, 1.3);
            if (o.kind === 'rock') {
                if (!this.models.place('rock', x, -0.06, z, 2.25, 2.68, 1.9)) {
                    this.put(this.gem, 0x4c5064, x, 1, z, 2.66, 3.55, 2.19, 0, o.at);
                    this.put(this.crown, 0x7bb617, x, 2.45, z, 2, 0.83, 1.64);
                    for (const sign of [-1, 1]) {
                        this.put(this.gem, 0x63688d, x + sign * 0.82, 0.36, z + 0.32, 0.94, 1.41, 1.24, 0, sign);
                        this.put(this.crown, 0x50ac1a, x + sign * 0.58, 2.34, z + 0.4, 0.84, 0.68, 0.88);
                    }
                }
                this.put(this.tube, 0x351e33, x, 1.29, z + 1.02, 1.07, 0.17, 1.07, pi / 2);
                for (const sign of [-1, 1]) this.put(this.box, 0xff5634, x, 1.29, z + 1.158, 0.16, 0.89, 0.12, 0, 0, sign * 0.77);
            } else {
                const gate = o.kind === 'gate',
                    y = gate ? 1.77 : 0.53;
                if (gate) for (const sign of [-1, 1]) this.put(this.box, 0x602717, x + sign * 0.99, 1.29, z, 0.18, 2.58, 0.32);
                if (gate ? this.models.place('sign', x, 1.25, z, 2.29, 1.04, 0.46)
                    : this.models.place('log', x, 0, z, 2.24, 1.03, 1.05)) continue;
                this.put(this.tube, 0x803b1e, x, y, z, 1.04, 2.27, 1.04, 0, 0, pi / 2);
                for (const sign of [-1, 1]) {
                    this.put(this.tube, 0x45223a, x + sign * 0.91, y, z, 1.09, 0.29, 1.09, 0, 0, pi / 2);
                    this.put(this.crown, 0xffdc62, x + sign * 0.91, y, z + 0.564, 0.169, 0.169, 0.141);
                    this.put(this.tube, 0xf5ae55, x + sign * 1.14, y, z, 0.85, 0.042, 0.85, 0, 0, pi / 2);
                    this.put(this.tube, 0xffc15e, x + sign * 0.91, y, z, 1.1, 0.12, 1.1, 0, 0, pi / 2);
                    this.put(this.box, 0xffef99, x + sign * 0.206, y, z + 0.545, 0.61, 0.163, 0.08, 0, 0, (gate ? 1 : -1) * sign * 0.63);
                }
            }
        }
        if (s.phase === 'over' || !s.safe || Math.floor(s.safe * 10) % 2 === 0) this.fox(s, t);
        for (const m of this.batches) {
            m.instanceMatrix.needsUpdate = true;
            if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        this.renderer.render(this.scene, this.camera);
    }
    destroy() {
        this.models.destroy();
        for (const m of this.batches) {
            m.geometry.dispose();
            m.dispose();
        }
        this.mint.map?.dispose();
        this.mint.dispose();
        this.sky.dispose();
        this.material.dispose();
        this.fur.dispose();
        this.light.dispose();
        this.shadow.map?.dispose();
        this.shadow.dispose();
        (this.halo.material as T.Material).dispose();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
    }
}
