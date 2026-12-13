import * as T from 'three';
import type { SprintState } from './SprintView';

const rand = (i: number) => {
    const a = Math.sin(i * 173.91 + 84) * 43758;
    return a - Math.floor(a);
};

const lane = 2.35;

// A handful of instanced draws for the entire forest. All transforms are local to the camera.
export class ForestWorld {
    private readonly renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    private readonly scene = new T.Scene();
    private readonly sky = new T.DataTexture(new Uint8Array([255, 232, 181, 255, 158, 230, 250, 255, 72, 177, 243, 255]), 1, 3);
    private readonly camera = new T.PerspectiveCamera(60, 1, 0.08, 135);
    private readonly matrix = new T.Object3D();
    private readonly colour = new T.Color();
    private readonly material = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.88 });
    private readonly light = new T.MeshBasicMaterial();
    private readonly shadow = new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false });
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
    private box = this.batch(new T.BoxGeometry(), 1024);
    private gem = this.batch(new T.DodecahedronGeometry(0.5), 850);
    private cone = this.batch(new T.ConeGeometry(0.5, 1, 7), 700);
    private tube = this.batch(new T.CylinderGeometry(0.5, 0.5, 1, 10), 350);
    private glow = this.batch(new T.IcosahedronGeometry(0.5, 1), 250, this.light);
    private shade = this.batch(new T.CircleGeometry(0.5, 14), 260, this.shadow);
    private rig = new T.Object3D();
    get canvas() {
        return this.renderer.domElement;
    }
    constructor() {
        this.sky.colorSpace = T.SRGBColorSpace;
        this.sky.magFilter = T.LinearFilter;
        this.sky.needsUpdate = true;
        this.scene.background = this.sky;
        this.scene.fog = new T.FogExp2(0xbde9ed, 0.02);
        this.scene.add(new T.HemisphereLight(0xfffaff, 0xedb7b3, 1.32));
        const sun = new T.DirectionalLight(0xfff1cc, 2.33);
        sun.position.set(-6, 10, 4);
        this.scene.add(sun);
    }
    resize(w: number, h: number) {
        const scale = Math.min(devicePixelRatio, 1.6, Math.sqrt(1200000 / (w * h)));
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
    private groundShadow(x: number, z: number, w: number, d: number) {
        this.put(this.shade, 0x331627, x, 0.025, z, w, d, 1, -Math.PI / 2);
    }
    private fox(s: SprintState, t: number) {
        const ready = s.phase === 'ready',
            duck = s.slide > 0 && s.y === 0,
            air = s.y > 0;
        const stride = s.distance * 1.95,
            run = !ready && !air && !duck;
        this.groundShadow(s.x * lane, 0, 1.25 - s.y * 0.22, 1.87 - s.y * 0.36);
        const bob = ready ? 0.036 * Math.sin(t * 3) : run ? 0.07 * Math.cos(stride * 2) : 0;
        this.rig.position.set(s.x * lane, s.y + bob, 0);
        const turn = Math.min(1, s.time * 3);
        this.rig.rotation.set(
            air ? Math.max(-0.25, Math.min(0.25, s.vy * 0.035)) : 0,
            Math.PI * (1 - turn) - 0.35 * (s.lane - s.x),
            -0.17 * (s.lane - s.x),
            'YXZ',
        );
        this.rig.scale.setScalar(ready ? 1.45 : 1);
        if (duck) this.rig.scale.y = 0.48;
        this.rig.updateMatrix();
        const part = (m: T.InstancedMesh, c: number, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) =>
            this.put(m, c, x, y, z, w, h, d, rx, ry, rz, this.rig.matrix);
        const orange = 0xff6818,
            cream = 0xfff2d5,
            brown = 0x392136;
        part(this.gem, orange, 0, 0.68, 0, 0.97, 0.95, 1.64);
        part(this.gem, cream, 0, 0.62, -0.38, 0.88, 0.84, 0.83);
        for (const side of [-1, 1]) {
            for (const end of [-1, 1]) {
                const a = air ? end * 0.92 : run ? 0.83 * Math.sin(stride + side * 0.55 + end * 1.57) : 0;
                const z = end * 0.45;
                part(this.gem, orange, side * 0.26, 0.48, z - 0.18 * Math.sin(a), 0.38, 0.63, 0.42, a);
                part(this.gem, brown, side * 0.27, 0.21 + 0.23 * (1 - Math.cos(a)), z - 0.43 * Math.sin(a), 0.245, 0.43, 0.27, a);
                part(this.gem, brown, side * 0.27, 0.11 + 0.42 * (1 - Math.cos(a)), z - 0.51 * Math.sin(a) - 0.05, 0.29, 0.24, 0.39, a * 0.5);
            }
        }
        part(this.gem, orange, 0, 1.18, -0.56, 1.32, 1.13, 1.12);
        for (const side of [-1, 1]) {
            part(this.gem, cream, side * 0.31, 1.02, -0.88, 0.69, 0.52, 0.52);
            part(this.cone, brown, side * 0.41, 1.69, -0.54, 0.56, 0.81, 0.45, 0, 0, -side * 0.27);
            part(this.cone, orange, side * 0.41, 1.61, -0.58, 0.59, 0.65, 0.49, 0, 0, -side * 0.27);
            part(this.cone, 0xffad81, side * 0.42, 1.62, -0.73, 0.34, 0.47, 0.23, 0, 0, -side * 0.27);
            part(this.gem, 0x1d1528, side * 0.255, 1.26, -1.017, 0.19, 0.275, 0.14);
            part(this.glow, 0xffffff, side * 0.255 + 0.024, 1.32, -1.08, 0.063, 0.078, 0.05);
        }
        part(this.gem, cream, 0, 1.025, -1.09, 0.57, 0.41, 0.42);
        part(this.gem, brown, 0, 1.1, -1.292, 0.21, 0.15, 0.13);
        part(this.tube, 0xe72020, 0, 0.91, -0.44, 1.14, 0.21, 0.98, 0.14);
        part(this.box, 0xff3420, 0.45, 0.94, 0.04, 0.27, 0.12, 1.15, 0.12 + Math.sin(t * 10) * 0.08, 0.26);
        // Segmented, tapered tail with a white brush.
        let x = 0,
            y = 0.65,
            z = 0.47;
        for (let i = 0; i < 8; i++) {
            const a = 0.5 * Math.sin(t * 4 - i * 0.38) + 0.42;
            x += Math.sin(a) * 0.18;
            y += 0.062 * Math.sin(i * 0.65 + t * 4) + 0.04;
            z += 0.16 * Math.cos(a);
            const r = 0.26 + 0.36 * Math.sin(i * 0.44);
            part(this.gem, i >= 5 ? cream : orange, x, y, z, r, r, 0.5, 0, a);
        }
    }
    draw(s: SprintState, t: number) {
        for (const m of this.batches) m.count = 0;
        const dist = s.distance,
            aspect = this.camera.aspect;
        const fov = (this.camera.fov * Math.PI) / 180;
        const behind = Math.max(6.65, 3.24 / Math.tan(fov / 2), 2.42 / (aspect * Math.tan(fov / 2)));
        const high = 4.25 + 0.32 * s.y;
        this.camera.position.set(s.x * lane * 0.62, high, behind);
        this.camera.rotation.x = -Math.atan2(high - 0.78, behind) + fov * 0.184;
        const curve = (d: number) => Math.sin((dist + d * 0.32) * 0.041) * Math.min(1, (d * d) / 1300) * 6;
        const pi = Math.PI;
        for (let i = -6; i <= 6; i++) {
            const h = 12 + rand(i) * 19;
            this.put(this.cone, 0x256095, i * 11, h * 0.31, -64, 30, h, 26);
            this.put(this.cone, 0xe2fcff, i * 11, h * 0.705, -64, 6.45, h * 0.213, 5.6);
        }
        this.put(this.glow, 0xfff9c4, 10, 13, -56, 8, 8, 8);
        this.put(this.box, 0x779739, 0, -0.52, -39, 140, 0.55, 115);
        for (let i = Math.floor(dist / 2) - 5; i < dist / 2 + 45; i++) {
            const d = i * 2 - dist,
                z = -d,
                x = curve(d),
                a = -(curve(d + 1) - curve(d - 1)) * 0.5;
            this.put(this.box, 0x925c45, x, -0.22, z, 7.56, 0.37, 2.28, 0, a);
            for (const l of [-1, 0, 1]) {
                const col = [0xeaae68, 0xf1ba77, 0xe8a763, 0xf6c783][Math.floor(rand(i * 3 + l) * 4)];
                this.put(this.box, col, x + l * lane, -0.105, z + l * lane * -a, 2.32, 0.21, 2.015, 0, a);
                const dx = rand(i * 13 + l) - 0.5;
                this.put(this.box, 0xd78f52, x + l * lane + dx, 0.004, z + dx, 0.22, 0.009, 0.08, 0, a);
            }
            for (const sign of [-1, 1]) {
                this.put(this.box, 0xffedb5, x + sign * 1.175, 0.012, z - sign * 1.175 * a, 0.094, 0.012, 1.1, 0, a);
                this.put(this.box, i % 2 ? 0xa35e3a : 0xc88147, x + sign * 3.65, 0.015, z - sign * 3.65 * a, 0.32, 0.27, 2.18, 0, a);
                const j = i * 47 + sign * 91;
                const side = x + sign * (4.35 + rand(j) * 1.3);
                this.put(this.gem, i % 3 ? 0x87ac30 : 0xff9920, side, 0.13, z, 2.35, 1.2, 2.8);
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
                    this.put(this.tube, 0x804127, tx, h * 0.24, z, 0.77, h * 0.6, 0.77);
                    this.put(this.shade, 0x603452, x + sign * 3.86, 0.017, z, 2.5 + rand(j) * 3, 1.15, 1, -Math.PI / 2, 0.32);
                    this.put(this.shade, 0x603452, x + sign * 3.24, 0.018, z + 0.31, 1.65, 1.38, 1, -Math.PI / 2);
                    if (rand(j + 2) < 0.45) {
                        for (let k = 0; k < 3; k++)
                            this.put(
                                this.gem,
                                [0xe74014, 0xff7910, 0xffb512][k],
                                tx + Math.sin(j + k) * 1.25,
                                h * 0.56 + k * 1.15,
                                z,
                                5 - k * 0.4,
                                4.5 - k * 0.45,
                                4.5,
                            );
                    } else {
                        for (let k = 0; k < 3; k++)
                            this.put(this.cone, [0x075952, 0x07846a, 0x39ae68][k], tx, h * (0.42 + 0.17 * k), z, 5 - k, h * 0.54, 5 - k);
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

        for (const o of s.objects) {
            const d = o.at - dist;
            if (d > 73 || d < -1.4) continue;
            const x = curve(d) + o.lane * lane,
                z = -d;
            if (o.kind === 'nut') {
                const y = o.height + 0.07 * Math.sin(t * 5 + o.at);
                this.groundShadow(x, z, 0.49, 0.5);
                this.put(this.glow, 0xffcf0c, x, y, z, 0.58, 0.67, 0.58);
                this.put(this.gem, 0x04dbbf, x, y + 0.23, z, 0.71, 0.37, 0.71, 0, t);
                this.put(this.tube, 0x612c18, x + 0.04, y + 0.44, z, 0.084, 0.2, 0.08, 0, 0, -0.4);
                this.put(this.glow, 0xfffeae, x - 0.12, y + 0.065, z + 0.25, 0.091, 0.156, 0.085);
                const sparkle = 0.04 + 0.035 * Math.sin(t * 7 + o.at);
                this.put(this.glow, 0xfffbe0, x + 0.28, y + 0.17, z + 0.08, sparkle, sparkle * 3, sparkle);
                this.put(this.glow, 0xfffbe0, x + 0.28, y + 0.17, z + 0.08, sparkle * 3, sparkle, sparkle);
                continue;
            }
            this.groundShadow(x, z, 2.4, 1.3);
            if (o.kind === 'rock') {
                this.put(this.gem, 0x4c5064, x, 1, z, 2.66, 3.55, 2.19, 0, o.at);
                this.put(this.gem, 0x779324, x, 2.45, z, 2, 1.03, 1.64);
                for (const sign of [-1, 1]) this.put(this.box, 0xff5634, x, 1.29, z + 1.04, 0.18, 1.18, 0.12, 0, 0, sign * 0.77);
            } else {
                const gate = o.kind === 'gate',
                    y = gate ? 1.77 : 0.53;
                if (gate) for (const sign of [-1, 1]) this.put(this.box, 0x602717, x + sign * 0.99, 1.29, z, 0.18, 2.58, 0.32);
                this.put(this.tube, 0x803b1e, x, y, z, 1.04, 2.27, 1.04, 0, 0, pi / 2);
                for (const sign of [-1, 1]) {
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
        for (const m of this.batches) {
            m.geometry.dispose();
            m.dispose();
        }
        this.sky.dispose();
        this.material.dispose();
        this.light.dispose();
        this.shadow.dispose();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
    }
}
