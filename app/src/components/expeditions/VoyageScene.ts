import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { seaSurface } from './SeaSurface';
import { AdventureModels } from './AdventureModels';
import { islands } from './voyage';
import { bearing, clamp, distance, missions, type State } from './world';

const { sin, cos, PI, hypot } = Math;
const folder = './asset-packs/gold/games/pirate-seas/';
const moorings = [
    [-5, 15],
    [21, 8],
    [-18, -17],
    [-9, 33],
    [-8, 27],
    [13, 30],
];

/** Dispose shared maps and buffers once, including assets that arrive after leaving the game. */
function release(root: T.Object3D) {
    const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
    root.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        resources.add(node.geometry);
        for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
            resources.add(mat);
            if (mat.map) resources.add(mat.map);
        }
    });
    resources.forEach(asset => asset.dispose());
}

/** Lazy scene owned by ExpeditionView. Only Pirate Seas requests these models. */
export class VoyageScene {
    private renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    readonly canvas = this.renderer.domElement;
    private scene = new T.Scene();
    private camera = new T.PerspectiveCamera(54, 1, 0.08, 460);
    private water = seaSurface();
    private sky = new T.Mesh(
        new T.CylinderGeometry(300, 300, 214, 144, 1, true),
        new T.MeshBasicMaterial({
            side: T.BackSide,
            fog: false,
            depthWrite: false,
            color: 0x72c8f7,
        }),
    );
    private player = new T.Group();
    private target = new T.Group();
    private shores = islands.map(() => new T.Group());
    private boats = moorings.map(() => new T.Group());
    private enemies: T.Group[] = [];
    private chests: T.Group[] = [];
    private dock = new T.Group();
    private models: AdventureModels;
    private ready = false;
    private pending = new Map<string, T.Group>();
    private dead = false;
    private inset = 0;
    readonly marker = { x: 0.5, y: 0.45, visible: false };
    constructor(
        private invalidate: () => void,
        private failed: () => void,
    ) {
        this.models = new AdventureModels(invalidate);
        this.models.attach(this.dock, 'dock');
        const sun = new T.DirectionalLight(0xffe4b7, 2.38);
        sun.position.set(13, 15, -5);
        const rim = new T.DirectionalLight(0xffc089, 0.68);
        rim.position.set(-7, 4, 8);
        this.scene.add(new T.HemisphereLight(0xfffaff, 0xacc4df, 1.58), sun, rim);
        this.scene.fog = new T.FogExp2(0x9bdcff, 0.0108);
        this.sky.renderOrder = -5;
        this.scene.add(this.sky, this.water.mesh, this.player, this.target, ...this.shores, ...this.boats, this.dock);
        const light = new T.Mesh(
            new T.CylinderGeometry(0.026, 0.06, 3.4, 8),
            new T.MeshBasicMaterial({ color: 0xffdd66, transparent: true, opacity: 0.88 }),
        );
        light.position.y = 2.8;
        this.target.add(light);
        const loader = new GLTFLoader();
        new T.TextureLoader().load(folder + 'horizon.webp', map => {
            if (this.dead) return map.dispose();
            map.colorSpace = T.SRGBColorSpace;
            map.wrapS = T.MirroredRepeatWrapping;
            map.repeat.x = -4;
            map.offset.x = 0.454;
            this.sky.material.color.set(0xffffff);
            this.sky.material.map = map;
            this.sky.material.needsUpdate = true;
            this.invalidate();
        });
        for (const id of ['schooner', 'chest', 'island', 'sloop', 'dinghy']) {
            void loader
                .loadAsync(folder + id + '.glb')
                .then(({ scene }) => {
                    if (this.dead) return release(scene);
                    this.pending.set(id, scene);
                    this.invalidate();
                })
                .catch(error => {
                    if (!this.dead) {
                        console.warn('Voyage model', id, error);
                        this.failed();
                    }
                });
        }
    }
    /** Use the mission positions, including any treasures still waiting off the current course. */
    private prepare(s: State) {
        this.enemies = s.danger.map(() => new T.Group());
        this.chests = s.items.filter(item => item.kind === 'chest').map(() => new T.Group());
        this.scene.add(...this.enemies, ...this.chests);
        this.ready = true;
    }
    /** GLBs have distinct forward axes and a centre pivot. Offset each keel to its measured draft. */
    private install(id: string, model: T.Group, items: State['items']) {
        model.traverse(part => {
            if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) return;
            const mat = part.material;
            mat.emissiveMap = mat.map;
            mat.emissive.set(0xffffff);
            mat.emissiveIntensity = 0.26;
            mat.color.setScalar(0.78);
            if (mat.map) mat.map.anisotropy = 4;
        });
        if (id === 'schooner') {
            model.scale.setScalar(7.35);
            model.position.set(0, 2.05, -0.29);
            this.player.add(model);
        } else if (id === 'chest') {
            model.scale.set(1.47, 1.32, 1.16);
            model.position.y = 0.58;
            for (const chest of this.chests) chest.add(model.clone());
        } else if (id === 'island') {
            const shelf = new T.CylinderGeometry(0.95, 0.99, 0.6, 48);
            const sand = new T.MeshStandardMaterial({ color: 0xffd186 });
            this.shores.forEach((g, i) => {
                const [x, z, r] = islands[i],
                    island = model.clone();
                const sy = r * 2 * [1, 0.82, 1.21, 0.93, 0.72, 1.13][i % 6];
                island.scale.set(i % 2 ? -2 * r : 2 * r, sy, 2 * r);
                island.rotation.y = i < this.chests.length ? Math.atan2(items[i].x - x, items[i].z - z) : i * 2.39;
                island.position.y = sy * 0.311 + 0.23;
                const base = new T.Mesh(shelf, sand);
                base.scale.set(r, 1, r);
                base.position.y = -0.13;
                g.position.set(x, 0, z);
                g.add(base, island);
                g.updateMatrixWorld(true);
                if (i < this.chests.length) {
                    const { x: a, z: b } = items[i];
                    const ray = new T.Raycaster(new T.Vector3(a, 20, b), new T.Vector3(0, -1, 0));
                    this.chests[i].position.y = ray.intersectObject(island, true)[0]?.point.y ?? 0.17;
                }
            });
        } else {
            const dinghy = id === 'dinghy';
            (dinghy ? this.boats : this.enemies).forEach((boat, i) => {
                const length = dinghy ? 2.2 + (i % 3) * 0.2 : 4.65;
                const hull = model.clone();
                hull.rotation.y = dinghy ? PI : PI / 2;
                hull.scale.setScalar(length);
                hull.position.y = length * (dinghy ? 0.065 : 0.304);
                boat.add(hull);
            });
        }
    }
    resize(w: number, h: number, inset = 0) {
        this.inset = inset / h;
        this.camera.aspect = w / h;
        this.camera.fov = w < h ? 56 : 51;
        this.camera.updateProjectionMatrix();
        const d = Math.min(window.devicePixelRatio || 1, 1.65, 1440 / Math.max(w, h));
        this.renderer.setSize(Math.max(1, w * d), Math.max(1, h * d), false);
    }
    /** Red sails always track actual opponents. Only the small rowing boats drift for decoration. */
    private traffic(s: State) {
        this.enemies.forEach((boat, i) => {
            const enemy = s.danger[i];
            boat.position.set(enemy.x, 0.06 * sin(s.time * 1.55 + i), enemy.z);
            boat.rotation.set(0.027 * sin(s.time * 1.63 + i), -enemy.yaw, 0.05 * sin(s.time * 1.35 + i));
        });
        this.boats.forEach((boat, i) => {
            const [a, b] = moorings[i],
                t = s.time * 0.3 + i * 1.72;
            const x = a + 0.38 * sin(t),
                z = b + 0.3 * cos(t);
            const dx = x - s.x,
                dz = z - s.z,
                d = hypot(dx, dz);
            const push = Math.max(0, 3.8 - d) / Math.max(d, 0.01);
            boat.position.set(x + push * dx, 0.048 * sin(t * 5), z + push * dz);
            boat.rotation.set(0.027 * sin(t * 6), i * 1.72 + 0.35 + 0.18 * sin(t), 0.05 * sin(t * 4));
        });
    }
    draw(s: State) {
        const { x, z, time, yaw, view } = s,
            camera = this.camera,
            goal = s.items[s.goal];
        if (!this.ready) this.prepare(s);
        for (const [id, model] of this.pending) this.install(id, model, s.items);
        this.pending.clear();
        this.models.attach(this.dock, 'dock');
        this.player.position.set(x, 0.04 * sin(time * 1.74), z);
        this.player.rotation.set(0.021 * cos(time * 1.7), -yaw, 0.032 * sin(time * 1.5), 'YXZ');
        this.traffic(s);
        const dock = clamp((11 - distance(s, goal)) / 7, 0, 1),
            portrait = camera.aspect < 1;
        const angle = view - (portrait ? 0.264 : 0.39) - dock * 0.17;
        const zoom = portrait ? Math.max(1, 0.48 / camera.aspect) : 1.025;
        const d = (11.85 + dock * 0.82) * zoom,
            offset = portrait ? 0.19 : 0.68;
        camera.position.set(x - d * sin(angle) + offset * cos(angle), (4.4 + dock * 1.52) * zoom, z + d * cos(angle) + offset * sin(angle));
        camera.rotation.set(-0.157 - dock * 0.075, -angle, 0, 'YXZ');
        camera.updateMatrixWorld();
        this.sky.position.copy(camera.position);
        this.sky.position.y += 97;
        this.water.mesh.position.set(x, 0, z);
        const u = this.water.uniforms;
        u.t.value = time;
        u.hull.value.set(x, z, yaw);
        u.velocity.value = Math.abs(s.speed) / missions.pirate[4];
        this.shores.forEach((g, i) => {
            const [a, b, r] = islands[i],
                cx = camera.position.x,
                cz = camera.position.z,
                dx = x - cx,
                dz = z - cz;
            const along = ((a - cx) * dx + (b - cz) * dz) / (dx * dx + dz * dz);
            const k = clamp(along, 0, 1);
            g.visible = hypot(a - x, b - z) < 100 && !(along < 0.91 && along > -0.55 && hypot(a - cx - k * dx, b - cz - k * dz) < r * 0.93);
        });
        for (const [i, item] of s.items.entries()) {
            const model = item.kind === 'dock' ? this.dock : this.chests[i];
            model.position.x = item.x;
            model.position.z = item.z;
            model.visible = item.kind === 'dock' || !item.done;
            if (item.kind === 'chest') model.rotation.y = PI - bearing(item, s);
        }
        const harbor = goal.kind === 'dock';
        this.target.position.set(goal.x, harbor ? 1.4 : this.chests[s.goal].position.y, goal.z);
        this.target.visible = !goal.done;
        const p = this.target.position.clone();
        p.y += 4.12 + 0.09 * sin(time * 2);
        p.project(camera);
        this.marker.x = (1 + p.x) / 2;
        this.marker.y = ((1 - p.y) / 2 - this.inset) / (1 - this.inset);
        this.marker.visible = !goal.done && p.z < 1 && p.z > 0 && Math.abs(p.x) < 1;
        this.renderer.render(this.scene, camera);
    }
    destroy() {
        this.dead = true;
        this.scene.remove(this.dock);
        this.models.destroy();
        this.pending.forEach(release);
        this.pending.clear();
        release(this.scene);
        this.renderer.dispose();
        this.renderer.forceContextLoss();
    }
}
