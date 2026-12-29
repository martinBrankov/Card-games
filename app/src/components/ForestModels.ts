import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sceneNeeds } from '../elements/base/pending';
import versions from './forest-assets.json';
import { SprintFox } from './SprintFox';

type Prop = 'log' | 'rock' | 'sign' | 'acorn' | 'fir' | 'maple';
type Model = Prop | 'fox';
const capacities: Record<Prop, number> = { log: 24, rock: 100, sign: 24, acorn: 64, fir: 60, maple: 60 };
const turns: Record<Model, number> = { fox: T.MathUtils.degToRad(150.64), acorn: 0, log: 0, rock: 0, sign: 0, fir: 0, maple: 0 };

function release(mesh: T.Mesh) {
    mesh.geometry.dispose();
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose();
        mat.dispose();
    }
}

/** One draw per prop material, regardless of the number of copies along the trail. */
export class ForestModels {
    private readonly loader = new GLTFLoader();
    private readonly props = new Map<Prop, T.InstancedMesh[]>();
    private readonly matrix = new T.Object3D();
    private disposed = false;
    fox?: SprintFox;

    /** @param folder the forest-sprint pack's address (`host.packUrl`); '' = no models, the drawn shapes stay */
    constructor(private scene: T.Scene, private readonly folder = '') {
        if (folder) for (const [id, hash] of Object.entries(versions)) sceneNeeds(this.load(id as Model, String(hash)));
    }

    /** Bake file axes once. Props use a unit box, with the origin at the base. */
    private async load(id: Model, hash: string) {
        const url = this.folder + id + '.glb?v=' + hash;
        let source: T.Group | undefined;
        try {
            source = (await this.loader.loadAsync(url)).scene;
            if (this.disposed) return;
            source.rotation.y += turns[id];
            source.updateMatrixWorld(true);
            const box = new T.Box3().setFromObject(source, true);
            const size = box.getSize(new T.Vector3());
            const center = box.getCenter(new T.Vector3());
            if (!(Math.min(size.x, size.y, size.z) > 0)) throw new Error('Empty model');
            const meshes: T.Mesh[] = [];
            source.traverse((child) => {
                if (!(child instanceof T.Mesh)) return;
                const geometry = child.geometry;
                geometry.applyMatrix4(child.matrixWorld);
                geometry.translate(-center.x, -box.min.y, -center.z);
                if (id === 'fox') {
                    const scale = 2.2 / size.y;
                    geometry.scale(scale, scale, scale);
                } else geometry.scale(1 / size.x, 1 / size.y, 1 / size.z);
                if (child.material instanceof T.MeshStandardMaterial) {
                    const mat = child.material;
                    mat.metalness = 0;
                    mat.roughness = 0.83;
                    mat.emissiveMap = mat.map;
                    mat.emissive.setScalar(id === 'acorn' ? 0.56 : 0.13);
                }
                meshes.push(child);
            });
            if (!meshes.length) throw new Error('No geometry');
            if (id === 'fox') {
                this.fox = new SprintFox(meshes);
                this.scene.add(this.fox.root);
            } else {
                const batches = meshes.map(({ geometry, material }) => {
                    const batch = new T.InstancedMesh(geometry, material, capacities[id]);
                    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
                    batch.frustumCulled = false;
                    batch.count = 0;
                    return batch;
                });
                this.props.set(id, batches);
                this.scene.add(...batches);
            }
            source = undefined;
        } catch {
            if (!this.disposed) console.warn('Using built-in sprint model for ' + id);
        } finally {
            source?.traverse((node) => {
                if (node instanceof T.Mesh) release(node);
            });
        }
    }

    begin() {
        if (this.fox) this.fox.root.visible = false;
        for (const group of this.props.values())
            for (const batch of group) {
                batch.count = 0;
                batch.instanceMatrix.needsUpdate = true;
            }
    }

    /** Return false until a model is available so the original scene stays playable. */
    place(id: Prop, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) {
        const group = this.props.get(id);
        if (!group || group[0].count >= capacities[id]) return false;
        const obj = this.matrix;
        obj.position.set(x, y, z);
        obj.rotation.set(id === 'acorn' ? -0.32 : 0, angle, 0, 'XYZ');
        obj.scale.set(w, h, d);
        obj.updateMatrix();
        for (const batch of group) batch.setMatrixAt(batch.count++, obj.matrix);
        return true;
    }

    destroy() {
        this.disposed = true;
        this.fox?.root.traverse((part) => {
            if (part instanceof T.SkinnedMesh) part.skeleton.dispose();
            if (part instanceof T.Mesh) release(part);
        });
        for (const group of this.props.values())
            for (const batch of group) {
                release(batch);
                batch.dispose();
            }
        this.props.clear();
    }
}
