import * as T from 'three';
import { camps, colors, distance, height, type Valley } from './valley';
import { SilverWolf } from './SilverWolf';
import { Beast } from './animals';
import { landscape } from './landscape';
import { CanvasWorld } from './CanvasWorld';

export type ValleyRenderer = Pick<World, 'canvas' | 'resize' | 'project' | 'draw' | 'destroy'>;

/** Browsers may expose a WebGL API but decline to allocate the context. */
export function createWorld(invalidate: () => void): ValleyRenderer {
    if (new URLSearchParams(location.search).get('lite') !== '1' && typeof WebGL2RenderingContext !== 'undefined') {
        try {
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
            if (context) return new World(new T.WebGLRenderer({ canvas, context }), invalidate);
        } catch (error) {
            console.warn('Using Canvas rendering for the valley', error);
        }
    }
    return new CanvasWorld();
}

/** A single WebGL surface shared by the standalone page and the catalog component. */
export class World {
    readonly canvas: HTMLCanvasElement;
    private scene = new T.Scene();
    private camera = new T.PerspectiveCamera(54, 1, 0.08, 480);
    private beasts: Beast[] = [];
    private meadow = landscape(this.scene);
    private shadows: T.Mesh[] = [];
    private shadowGeo = new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
    private shadowMat = new T.MeshBasicMaterial({ color: 0x151623, transparent: true, opacity: 0.43, depthWrite: false, side: T.DoubleSide });
    private howl = new T.Mesh(
        new T.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2),
        new T.MeshBasicMaterial({ color: 0xffe399, side: T.DoubleSide, transparent: true }),
    );
    private flags = camps.map((c) => {
        const mat = new T.MeshBasicMaterial({ transparent: true, opacity: 0.88 });
        const ring = new T.Mesh(new T.TorusGeometry(3, 0.045, 5, 50), mat);
        ring.rotation.x = Math.PI / 2;
        const gem = new T.Mesh(new T.OctahedronGeometry(0.45), mat);
        gem.scale.y = 1.65;
        const group = new T.Group();
        group.position.set(c.x, height(c.x, c.z) + 0.17, c.z);
        group.add(ring, gem);
        this.scene.add(group);
        return { mat, gem };
    });
    private w = 1;
    private h = 1;
    private player?: SilverWolf;
    private destroyed = false;
    constructor(private renderer: T.WebGLRenderer, invalidate: () => void) {
        this.canvas = renderer.domElement;
        this.scene.add(this.howl);
        // Start immediately with the lightweight wolf, even on a slow connection.
        void SilverWolf.load().then(
            (player) => {
                if (this.destroyed) return player.destroy();
                this.player = player;
                invalidate();
            },
            (error) => console.warn('Using the lightweight wolf', error),
        );
    }
    resize(w: number, h: number) {
        this.w = w;
        this.h = h;
        const density = Math.min(devicePixelRatio, 1.65, Math.sqrt(1500000 / (w * h)));
        this.renderer.setSize(Math.round(w * density), Math.round(h * density), false);
        this.camera.aspect = w / h;
        this.camera.fov = w < h ? 64 : 53;
        this.camera.updateProjectionMatrix();
    }
    project(x: number, y: number, z: number) {
        const v = new T.Vector3(x, y, z).project(this.camera);
        if (v.z < 0 || v.z > 1 || Math.abs(v.x) > 0.93 || Math.abs(v.y) > 0.93) return;
        return { x: ((1 + v.x) * this.w) / 2, y: ((1 - v.y) * this.h) / 2 };
    }
    draw(s: Valley) {
        const p = s.animals[0],
            dx = Math.sin(s.yaw),
            dz = -Math.cos(s.yaw);
        const dist = this.w < this.h ? 6.58 : 6.15;
        const floor = height(p.x, p.z);
        const eye = Math.max(floor, 0) + 1.08;
        const arm = dist;
        const elevation = 0.294 + s.pitch;
        const x = p.x - dx * arm * Math.cos(elevation),
            z = p.z - dz * arm * Math.cos(elevation);
        const y = Math.max(eye + Math.sin(elevation) * arm, height(x, z) + 0.75);

        this.camera.position.set(x, y, z);
        this.meadow.clearView(p.x, p.z, this.camera.position);
        this.camera.rotation.set(-Math.atan2(y - eye, arm * Math.cos(elevation)) + (this.h > this.w ? 0.102 : 0.086), -s.yaw, 0, 'YXZ');
        this.meadow.wind.value = s.time;
        this.meadow.tiles.forEach((tile) => {
            tile.visible = (tile.position.x - p.x) ** 2 + (tile.position.z - p.z) ** 2 < 32 ** 2;
        });
        this.flags.forEach(({ mat, gem }, i) => {
            mat.color.set(colors[s.owner[i]]);
            gem.position.y = 2.35 + 0.17 * Math.sin(s.time * 2);
            gem.rotation.y = s.time;
        });
        this.howl.visible = s.howl > 1.5;
        this.howl.position.set(p.x, floor + 0.37, p.z);
        this.howl.scale.setScalar(0.7 + (3 - s.howl) * 5);
        this.howl.material.opacity = (s.howl - 1.5) * 0.57;
        s.animals.forEach((a, i) => {
            if (!this.beasts[i]) {
                const b = new Beast(a);
                const shade = new T.Mesh(this.shadowGeo, this.shadowMat);
                this.scene.add(b.root, shade);
                this.beasts.push(b);
                this.shadows.push(shade);
            }
            const b = this.beasts[i],
                shadow = this.shadows[i];
            b.root.visible = shadow.visible = !a.rest && distance(a, p) < 65;
            if (!b.root.visible) return;
            b.pose(a, s.time, i === 0 ? s.howl : 0, i === 0 ? this.player : undefined);
            shadow.position.copy(b.root.position);
            shadow.position.y += 0.082;
            shadow.rotation.copy(b.root.rotation);
            shadow.scale.set(0.55, 1, 1.19).multiplyScalar(a.kind === 'hare' ? 0.41 : 1);
        });
        // The companion disappears when a new game is started.
        for (let i = s.animals.length; i < this.beasts.length; i++) {
            this.beasts[i].root.visible = this.shadows[i].visible = false;
        }
        this.renderer.render(this.scene, this.camera);
    }
    destroy() {
        this.destroyed = true;
        this.player?.destroy();
        const all = new Set<T.Material | T.BufferGeometry>();
        this.scene.traverse((o) => {
            if (o instanceof T.Mesh) {
                all.add(o.geometry);
                all.add(o.material);
                if (o instanceof T.InstancedMesh) o.dispose();
            }
        });
        all.forEach((r) => r.dispose());
        this.renderer.dispose();
        this.renderer.forceContextLoss();
    }
}
