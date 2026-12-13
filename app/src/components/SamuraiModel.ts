import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Independent helmet, cuirass, shoulder plates and articulated gauntlet.
export class SamuraiModel {
    private gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    private scene = new T.Scene();
    private camera = new T.OrthographicCamera(-2.6, 2.6, 3, -3, 0.1, 30);
    private chest = new T.Group();
    private helm = new T.Group();
    private arm = new T.Group();
    private eyes = new T.MeshBasicMaterial({ color: 0xff9b19 });
    get canvas() {
        return this.gl.domElement;
    }
    private surface: T.CanvasTexture;
    constructor(portrait: CanvasImageSource) {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 576;
        canvas.getContext('2d')!.drawImage(portrait, 0, 0, 1024, 576);
        this.surface = new T.CanvasTexture(canvas);
        this.surface.colorSpace = T.SRGBColorSpace;
        this.gl.setSize(520, 600, false);
        this.camera.position.z = 10;
        this.scene.add(this.chest, new T.HemisphereLight(0xffe6ce, 0x8292cc, 1.8));
        this.chest.add(this.helm, this.arm);
        this.helm.position.y = 0.95;
        this.arm.position.set(-1.14, -0.85, 0.67);
        for (const [x, y, z, c] of [
            [-5, 6, 6, 0xffddb5],
            [4, 2, 1, 0x7ccaff],
            [1, 4, -3, 0xff3d0c],
        ]) {
            const key = new T.DirectionalLight(c, 3.8);
            key.position.set(x, y, z);
            this.scene.add(key);
        }
        const metal = (color: number, m = 0.5) => new T.MeshStandardMaterial({ color, metalness: m, roughness: 0.36 });
        const iron = metal(0x282133),
            black = metal(0x100d18, 0.1),
            gold = metal(0xf4a738, 0.65),
            red = metal(0x9e1118),
            silk = metal(0xe32612, 0.15);
        const ball = new T.SphereGeometry(0.5, 32, 20),
            plate = new RoundedBoxGeometry(1, 1, 1, 2, 0.1),
            tip = new T.ConeGeometry(0.5, 1, 16);
        function add(
            parent: T.Group,
            shape: T.BufferGeometry,
            mat: T.Material,
            x: number,
            y: number,
            z: number,
            w: number,
            h: number,
            d: number,
            angle = 0,
        ) {
            const mesh = new T.Mesh(shape, mat);
            mesh.scale.set(w, h, d);
            mesh.position.set(x, y, z);
            mesh.rotation.z = angle;
            parent.add(mesh);
            return mesh;
        }
        // UV-map the lacquer and forged iron details onto curved armor, in portrait space.
        const enamel = new T.MeshStandardMaterial({ map: this.surface, roughness: 0.48, metalness: 0.22 });
        function patch(x: number, y: number, width: number, height: number, depth: number, face = false) {
            const geo = new T.PlaneGeometry(1, 1, 44, 32);
            const pos = geo.getAttribute('position'),
                uv = geo.getAttribute('uv');
            for (let i = 0; i < pos.count; i++) {
                const u = pos.getX(i) * 2,
                    v = pos.getY(i) * 2;
                const ridge = face ? 0.18 * Math.exp(-32 * u * u - 5 * v * v) : 0;
                const taper = face ? 1 - 0.3 * Math.max(0, -v) ** 2 : 1;
                pos.setXYZ(i, u * 0.5 * taper, v * 0.5, depth * (1 - u * u) - 0.062 * v * v + ridge);
                uv.setXY(i, x + (width * (u + 1)) / 2, 1 - y - (height * (1 - v)) / 2);
            }
            geo.computeVertexNormals();
            return geo;
        }
        const head = this.helm,
            body = this.chest;
        add(body, ball, black, 0, -1.7, 0, 3.12, 3.8, 1.8);
        for (let i = 0; i < 8; i++) {
            const y = -0.54 - i * 0.38;
            add(body, plate, i % 2 ? iron : red, 0, y, 0.7, 2.64, 0.42, 0.48);
            add(body, plate, gold, 0, y + 0.15, 0.96, 2.6, 0.035, 0.038);
            for (let k = -4; k <= 4; k++) add(body, plate, k % 2 ? silk : gold, k * 0.267, y, 0.98, 0.061, 0.17, 0.078, 0.35);
        }
        add(head, ball, black, 0, -0.25, 0, 1.65, 2.05, 1.61);
        add(head, ball, red, 0, 0.5, 0, 2.04, 1.68, 1.91);
        add(head, ball, iron, 0, 0.29, 0.26, 2.44, 0.32, 2.1);
        add(head, ball, gold, 0, 0.27, 0.3, 2.47, 0.12, 2.11);
        add(head, patch(0.367, 0.426, 0.266, 0.39, 0.455, true), enamel, 0, -0.55, 0.59, 1.66, 1.52, 1);
        add(body, patch(0.347, 0.815, 0.306, 0.18, 0.19), enamel, 0, -0.91, 0.928, 2.1, 0.94, 1);
        for (let j = -3; j <= 3; j++) {
            const rib = add(head, ball, gold, j * 0.21, 0.91, 0.718 - j * j * 0.027, 0.036, 0.65, 0.04, -j * 0.21);
            rib.rotation.x = -0.58;
        }
        for (const sign of [-1, 1]) {
            for (let j = 0; j < 4; j++) {
                add(head, plate, red, sign * (0.88 + j * 0.075), 0.06 - j * 0.26, 0, 0.54, 0.35, 1.24, sign * 0.25);
                add(head, plate, gold, sign * (0.88 + j * 0.075), -0.05 - j * 0.26, 0.62, 0.56, 0.05, 0.05, sign * 0.25);
                add(head, ball, gold, sign * (0.88 + j * 0.075), 0.068 - j * 0.26, 0.65, 0.08, 0.08, 0.08);
            }
            add(head, ball, this.eyes, sign * 0.354, 0.035, 0.94, 0.06, 0.062, 0.053);
            add(
                body,
                patch(sign < 0 ? 0.125 : 0.684, 0.727, 0.19, 0.139, 0.11),
                enamel,
                sign * 1.52,
                -0.582,
                1.04,
                1.14,
                0.47,
                1,
                -sign * 0.27,
            );

            add(head, tip, gold, sign * 0.39, -0.827, 1.018, 0.096, 0.27, 0.14, -sign * 0.38);

            for (let j = 0; j < 5; j++) {
                const y = -0.55 - j * 0.29,
                    x = sign * (1.46 + j * 0.107);
                add(body, plate, j % 2 ? iron : red, x, y, 0.3, 1.15, 0.42, 1.4, -sign * 0.27);
                add(body, plate, gold, x, y + 0.13, 1.01, 1.14, 0.056, 0.055, -sign * 0.27);
                for (let k = -1; k <= 1; k++) add(body, ball, gold, x + k * 0.31, y - 0.08 - sign * k * 0.08, 1.04, 0.101, 0.101, 0.09);
            }
            add(body, plate, iron, sign * 1.65, -2.36, 0.1, 1.06, 1.9, 1.04, sign * 0.24);
            // Forged, tapering crescent crest.
            const arc = new T.Shape();
            arc.moveTo(0, 0.27);
            arc.quadraticCurveTo(sign * 1.45, 0.49, sign * 1.81, 1.91);
            arc.quadraticCurveTo(sign * 0.93, 0.94, 0, 0.81);
            arc.closePath();
            add(
                head,
                new T.ExtrudeGeometry(arc, { depth: 0.07, bevelSize: 0.036, bevelThickness: 0.045, bevelSegments: 3 }),
                gold,
                0,
                0,
                1.21,
                1,
                1,
                1,
            );
        }
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            add(head, ball, gold, 0.225 * Math.cos(a), 0.58 + 0.225 * Math.sin(a), 1.37, 0.32, 0.16, 0.19, a);
        }
        add(head, ball, red, 0, 0.58, 1.48, 0.36, 0.36, 0.19);
        add(body, ball, gold, 0, -1.6, 1.01, 0.92, 0.92, 0.16);
        add(body, ball, red, 0, -1.6, 1.1, 0.71, 0.71, 0.13);
        add(this.arm, plate, iron, 0, -0.88, 1, 0.75, 1.7, 0.74);
        for (let j = 0; j < 4; j++) add(this.arm, plate, j === 3 ? gold : red, 0, -0.36 - j * 0.36, 1, 0.78, 0.18, 0.81);
        add(this.arm, ball, black, 0, -1.94, 1, 0.88, 0.83, 0.94);
        for (let j = 0; j < 4; j++) add(this.arm, plate, iron, j * 0.187 - 0.27, -2.02, 1.32, 0.174, 0.47, 0.29);
    }
    draw(t: number, gesture: number, moon: boolean) {
        this.chest.position.y = 0.047 * Math.sin(t * 2.35) + 0.14 * gesture;
        this.chest.rotation.y = -0.22 - 0.3 * gesture;
        this.helm.rotation.y = -0.13 + 0.095 * Math.sin(t * 1.35) - gesture * 0.24;
        this.helm.rotation.x = 0.06 + 0.045 * Math.sin(t * 2.35) + gesture * 0.19;
        this.arm.rotation.set(-gesture * 0.72, gesture * 0.46, -0.22 - gesture * 2.15);
        this.arm.position.x = -1.14 + gesture * 0.43;
        this.eyes.color.setHex(moon ? 0x55ffff : 0xffa41b);
        this.gl.render(this.scene, this.camera);
    }
    destroy() {
        const resources = new Set<T.BufferGeometry | T.Material>();
        this.scene.traverse((m) => {
            if (m instanceof T.Mesh) {
                resources.add(m.geometry);
                resources.add(m.material);
            }
        });
        resources.forEach((r) => r.dispose());
        this.surface.dispose();
        this.gl.dispose();
        this.gl.forceContextLoss();
    }
}
