import * as T from 'three';
import { RenderContainer } from 'pixi.js';
import { SharedThreePass } from './SharedThreePass';
import type { TankFrame } from './TankArena';

const turn = Math.PI / 2;
const steel = 0x48576c,
    tyre = 0x191d29,
    trim = 0x323642,
    gold = 0xffac16;
const shapes = () => ({
    box: new T.BoxGeometry(),
    drum: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    armour: new T.CylinderGeometry(0.39, 0.5, 1, 8),
    crown: new T.IcosahedronGeometry(0.5),
    lamp: new T.BoxGeometry(),
    shade: new T.BoxGeometry(),
});
type Shape = keyof ReturnType<typeof shapes>;

/** One instance batch per shape, including all treads, masonry and armour. */
export class TankCorridor {
    readonly view: RenderContainer;
    private scene = new T.Scene();
    private camera = new T.PerspectiveCamera(72, 13 / 15, 0.035, 50);
    private pass = new SharedThreePass(this.scene, this.camera);
    private batches = new Map<Shape, T.InstancedMesh<T.BufferGeometry, T.Material>>();
    private matrix = new T.Object3D();
    private color = new T.Color();
    private sky: T.Texture;
    private width = 0;
    private height = 0;
    private yaw = 0;
    private last = -1;

    constructor(image: HTMLImageElement | ImageBitmap, failed: () => void) {
        // Normalise ImageBitmap and HTML image orientation before upload.
        const skyCanvas = document.createElement('canvas');
        skyCanvas.width = image.width;
        skyCanvas.height = image.height;
        skyCanvas.getContext('2d')!.drawImage(image, 0, 0);
        this.sky = new T.CanvasTexture(skyCanvas);
        this.sky.colorSpace = T.SRGBColorSpace;
        this.sky.needsUpdate = true;
        this.scene.background = this.sky;
        this.scene.fog = new T.Fog(0xf6a781, 4, 19);
        const sun = new T.DirectionalLight(0xffdfae, 2.1);
        sun.position.set(-5, 9, -3);
        this.scene.add(sun, new T.HemisphereLight(0xfff1de, 0x8997c2, 1.58));
        const parts = shapes();
        for (const k of Object.keys(parts) as Shape[]) {
            const mat =
                k === 'lamp'
                    ? new T.MeshBasicMaterial()
                    : k === 'shade'
                      ? new T.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false })
                      : new T.MeshStandardMaterial({ roughness: 0.78, metalness: 0.08, flatShading: true });
            const mesh = new T.InstancedMesh<T.BufferGeometry, T.Material>(parts[k], mat, k === 'box' ? 2600 : 320);
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
            this.scene.add(mesh);
            this.batches.set(k, mesh);
        }
        this.view = new RenderContainer((renderer) => {
            if (this.width && !this.pass.render(renderer, this.view.worldTransform, this.width, this.height, 0)) failed();
        });
    }
    destroy() {
        this.pass.destroy();
        this.sky.dispose();
        for (const mesh of this.batches.values()) {
            mesh.geometry.dispose();
            mesh.material.dispose();
            mesh.dispose();
        }
    }
    private part(k: Shape, color: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, pitch = 0) {
        const m = this.matrix,
            b = this.batches.get(k)!;
        m.position.set(x, y, z);
        m.scale.set(w, h, d);
        m.rotation.set(pitch, yaw, 0, 'YXZ');
        m.updateMatrix();
        b.setMatrixAt(b.count, m.matrix);
        b.setColorAt(b.count++, this.color.setHex(color));
    }
    private tank(t: TankFrame['hero'], angle: number, hero: boolean, time: number, shield = false) {
        const body = hero ? gold : t.heavy ? 0x7183a5 : 0xe63429;
        const edge = hero ? 0xffdb55 : t.heavy ? 0xff5946 : 0xff7c49;
        const sn = Math.sin(angle),
            cs = Math.cos(angle);
        const p = (k: Shape, col: number, x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0) =>
            this.part(k, col, t.x + cs * x - sn * z, y, t.y + sn * x + cs * z, w, h, d, -angle, pitch);
        p('shade', 0x090b10, 0, 0.014, 0, 0.79, 0.01, 0.88);
        p('box', trim, 0, 0.18, 0, 0.64, 0.22, 0.71);
        p('box', body, 0, 0.26, 0, 0.57, 0.17, 0.73);
        for (const side of [-1, 1]) {
            p('box', tyre, side * 0.305, 0.143, 0, 0.15, 0.25, 0.79);
            for (let j = 0; j < 10; j++) {
                const z = -0.38 + (j * 0.078 + ((t.x * sn - t.y * cs + 25) % 0.078));
                p('box', steel, side * 0.305, 0.27, z, 0.147, 0.025, 0.048);
            }
            for (let j = 0; j < 4; j++) p('box', steel, side * 0.305, 0.05 + j * 0.06, 0.4, 0.148, 0.026, 0.025);
            p('box', body, side * 0.3, 0.304, 0, 0.15, 0.048, 0.55);
            p('box', edge, side * 0.3, 0.33, 0.15, 0.15, 0.007, 0.06);
            p('box', tyre, side * 0.174, 0.25, 0.371, 0.097, 0.084, 0.03);
            p('lamp', 0xff3011, side * 0.174, 0.25, 0.39, 0.069, 0.042, 0.016);
            p('lamp', 0xffedad, side * 0.185, 0.258, -0.377, 0.08, 0.05, 0.02);
            p('box', trim, side * 0.202, 0.343, 0.215, 0.062, 0.025, 0.185);
        }
        for (let i = 0; i < 5; i++) p('box', trim, 0, 0.35, 0.216 + i * 0.029, 0.22, 0.018, 0.014);
        p('drum', trim, 0, 0.354, -0.035, 0.446, 0.05, 0.446);
        p('armour', body, 0, 0.43, -0.035, 0.53, 0.15, 0.51);
        p('drum', tyre, -0.048, 0.512, 0.005, 0.19, 0.018, 0.19);
        p('drum', edge, -0.048, 0.529, 0.005, 0.16, 0.022, 0.16);
        p('box', trim, 0.109, 0.518, -0.078, 0.09, 0.04, 0.064);
        p('lamp', 0x65efff, 0.109, 0.519, -0.042, 0.065, 0.018, 0.01);
        p('box', tyre, 0.15, 0.558, 0.073, 0.012, 0.19, 0.012);
        p('box', trim, 0, 0.43, -0.262, 0.18, 0.114, 0.13);
        p('drum', edge, 0, 0.438, -0.46, 0.079, 0.35, 0.079, turn);
        p('drum', trim, 0, 0.438, -0.615, 0.106, 0.091, 0.106, turn);
        if (t.flash > 0) p('lamp', 0xffedb5, 0, 0.54, 0, 0.32, 0.022, 0.21);
        if (shield)
            for (let j = 0; j < 24; j++) {
                const a = (j * Math.PI) / 12 + time;
                this.part('lamp', 0x43f8ff, t.x + 0.49 * Math.sin(a), 0.06, t.y + 0.49 * Math.cos(a), 0.09, 0.025, 0.025, a);
            }
    }

    update(b: TankFrame, left: number, top: number, w: number, h: number) {
        this.width = w;
        this.height = h;
        this.view.position.set(left, top + h);
        for (const mesh of this.batches.values()) mesh.count = 0;
        const hero = b.hero,
            target = hero.dir * turn;
        const dt = b.time - this.last;
        if (this.last < 0 || dt < 0 || b.phase !== 'active') this.yaw = target;
        else
            this.yaw += T.MathUtils.clamp(
                Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw)),
                -dt * 11,
                dt * 11,
            );
        this.last = b.time;
        const sn = Math.sin(this.yaw),
            cs = Math.cos(this.yaw);
        this.camera.position.set(hero.x - sn * 1.52, 1.17, hero.y + cs * 1.52);
        this.camera.rotation.set(-0.25, -this.yaw, 0, 'YXZ');
        this.sky.repeat.set(0.51, 2.56);
        this.sky.offset.set(0.36 + 0.07 * sn, -1.56);
        this.part('box', 0x373743, 6, -0.06, 7, 30, 0.1, 30);
        for (let z = -1; z <= 15; z++)
            for (let x = -1; x <= 13; x++) {
                const wall = x < 0 || z < 0 || x >= 13 || z >= 15;
                const v = wall ? 'S' : b.tiles[x + z * 13];
                const depth = (x - hero.x) * sn - (z - hero.y) * cs;
                if (depth < -1.95) continue;
                const seed = (x + 17) * 19 + (z + 5) * 13;
                this.part('box', [0x68636a, 0x70696a, 0x69666b][seed % 3], x, -0.022, z, 0.991, 0.044, 0.991);
                if (depth < -0.48) continue;
                if (v === 'B' || v === 'b' || v === 'S') {
                    this.part('shade', 0x141124, x + 0.03, 0.004, z + 0.05, 1.108, 0.008, 1.12);
                    if (v === 'S') {
                        const height = wall ? 0.64 : 1.04;
                        this.part('box', 0x374155, x, height * 0.5, z, 1, height, 1);
                        this.part('box', 0x788498, x, height * 0.5, z, 1.003, height - 0.16, 1.003);
                        this.part('box', 0x526074, x, height - 0.02, z, 0.961, 0.07, 0.961);
                        for (const k of [-0.4, 0.4]) {
                            this.part('box', steel, x + k, height / 2, z, 0.062, height, 1.012);
                            this.part('box', steel, x, height / 2, z + k, 1.012, height, 0.062);
                        }
                    } else {
                        const rows = v === 'b' ? 2 : 5;
                        this.part('box', 0x63322c, x, rows * 0.114, z, 0.98, rows * 0.228, 0.98);
                        for (let r = 0; r < rows; r++)
                            for (let i = 0; i < 2; i++) {
                                const mid = r % 2 ? 0.63 : 0.37;
                                const a = i ? mid : 0,
                                    d = i ? 1 : mid;
                                this.part(
                                    'box',
                                    [0xc04b31, 0xb03b29, 0xd3653d, 0xc65835, 0xd95837][(seed + r * 3 + i) % 5],
                                    x - 0.5 + (a + d) / 2,
                                    r * 0.23 + 0.115,
                                    z,
                                    d - a - 0.014,
                                    0.211,
                                    1.001,
                                );
                            }
                        for (let j = 0; j < rows; j++) {
                            this.part('box', 0x542a24, x, j * 0.23 + 0.114, z + (j % 2 ? 0.17 : -0.17), 1.004, 0.215, 0.014);
                        }
                        this.part('box', 0xf48a53, x, rows * 0.23, z, 0.993, 0.04, 1.013);
                    }
                } else if (v === 'T' && Math.hypot(x - hero.x, z - hero.y) > 0.9) {
                    for (let j = 0; j < 5; j++)
                        this.part(
                            'crown',
                            [0x26624b, 0x428052, 0x689244][j % 3],
                            x + 0.26 * Math.cos(j * 2.5),
                            0.18,
                            z + 0.26 * Math.sin(j * 2.5),
                            0.62,
                            0.65,
                            0.63,
                            j,
                        );
                } else if (v === 'H') {
                    this.part('box', 0x1558bb, x, 0.32, z, 0.91, 0.64, 0.91);
                    this.part('box', 0x294363, x, 0.66, z, 0.98, 0.12, 0.98);
                    this.part('lamp', 0x57f9ff, x, 0.45, z, 0.93, 0.08, 0.93);
                    this.part('drum', gold, x, 0.89, z, 0.08, 0.53, 0.08);
                    this.part('armour', gold, x, 1.1, z, 0.64, 0.18, 0.64, b.time, 2.3);
                    this.part('lamp', 0xff4a12, x, 1.27, z, 0.08, 0.08, 0.08);
                } else {
                    for (let k = 0; k < 3; k++)
                        this.part(
                            'box',
                            0x514f57,
                            x + ((seed * k + 3) % 13) / 16 - 0.4,
                            0.002,
                            z + ((seed + k * 7) % 11) / 14 - 0.36,
                            0.09,
                            0.006,
                            0.034,
                        );
                }
            }

        if (b.lives) this.tank(hero, this.yaw, true, b.time, b.shield > 0);
        for (const e of b.foes) if ((e.x - hero.x) * sn - (e.y - hero.y) * cs > -0.6) this.tank(e, e.dir * turn, false, b.time);
        if (b.bonus)
            this.part(
                'lamp',
                0x00ffef,
                b.bonus.x,
                0.41 + 0.07 * Math.sin(b.time * 6),
                b.bonus.y,
                0.27,
                0.39,
                0.27,
                b.time * 3,
                0.7,
            );
        for (const s of b.shots) {
            this.part('lamp', s.enemy ? 0xff390c : 0xffbb1d, s.x, 0.438, s.y, 0.102, 0.102, 0.102);
            this.part('lamp', 0xffffdc, s.x, 0.438, s.y, 0.113, 0.055, 0.113);
        }
        for (const e of b.effects) {
            const r = (0.55 - e.age) * (e.points ? 1 : 0.48);
            for (let i = 0; i < 8; i++) {
                const a = i * 2.4;
                this.part(
                    'lamp',
                    i % 2 ? 0xff4821 : 0xffe448,
                    e.x + e.age * Math.cos(a),
                    0.43 + e.age * ((i % 4) - 0.6),
                    e.y + e.age * Math.sin(a),
                    r,
                    r,
                    r,
                    a,
                    a,
                );
            }
        }
        for (const m of this.batches.values()) {
            m.instanceMatrix.needsUpdate = true;
            if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
    }
}
