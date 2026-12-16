import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import versions from './laurel-assets.json';

type Figure = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
type Costume = { source: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>; pool: Figure[]; used: number };
const { smoothstep } = T.MathUtils;

/** All six exports face +Z in a relaxed A pose. Bone order matches Miniature.joints.
 * Weight the shoulders and elbows separately so the hands follow the equipment. */
function skin(geometry: T.BufferGeometry) {
    const pos = geometry.getAttribute('position');
    const indices = new Uint16Array(pos.count * 4);
    const weights = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
            y = pos.getY(i),
            side = x < 0 ? 0 : 1;
        const body = smoothstep(y, 0.36, 0.49),
            head = smoothstep(y, 0.69, 0.775);
        const arm = smoothstep(Math.abs(x), 0.155, 0.204) * smoothstep(y, 0.31, 0.395) * (1 - smoothstep(y, 0.63, 0.75));
        // Keep the tunic hem with the pelvis as the knees pass under it.
        const leg = (1 - smoothstep(y, 0.215, 0.34)) * smoothstep(Math.abs(x), 0.01, 0.07);
        if (arm > 0) {
            const elbow = 1 - smoothstep(y, 0.49, 0.59);
            indices.set([7 + side, 9 + side, 1, 0], 4 * i);
            weights.set([arm * (1 - elbow), arm * elbow, (1 - arm) * body, (1 - arm) * (1 - body)], 4 * i);
        } else if (y < 0.12) {
            // Blend into the shin above the boot. Keep both heel and toe on one rigid joint.
            const shin = smoothstep(y, 0.055, 0.12);
            indices.set([11 + side, 5 + side], 4 * i);
            weights.set([1 - shin, shin], 4 * i);
        } else if (leg > 0) {
            const knee = 1 - smoothstep(y, 0.164, 0.247);
            indices.set([3 + side, 5 + side, 0, 1], 4 * i);
            weights.set([leg * (1 - knee), leg * knee, (1 - leg) * (1 - body), (1 - leg) * body], 4 * i);
        } else {
            indices.set([0, 1, 2], 4 * i);
            weights.set([1 - body, body - head, head], 4 * i);
        }
    }
    geometry.setAttribute('skinIndex', new T.BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
}

function release(mesh: T.Mesh) {
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        for (const value of new Set(Object.values(material))) if (value instanceof T.Texture) value.dispose();
        material.dispose();
    }
}

export class LaurelModels {
    private readonly loader = new GLTFLoader();
    private readonly models = new Map<string, Costume>();
    private disposed = false;
    constructor(
        private scene: T.Scene,
        private changed: () => void,
    ) {
        for (const [id, hash] of Object.entries(versions)) void this.load(id, hash);
    }

    private async load(id: string, hash: string) {
        let source: T.Group | undefined;
        try {
            source = (await this.loader.loadAsync('./asset-packs/laurel-pass/' + id + '.glb?v=' + hash)).scene;
            if (this.disposed) return;
            source.updateMatrixWorld(true);
            const meshes: T.Mesh[] = [];
            source.traverse((node) => {
                if (node instanceof T.Mesh) meshes.push(node);
            });
            const mesh = meshes[0];
            if (meshes.length !== 1 || !(mesh.material instanceof T.MeshStandardMaterial) || !mesh.material.map)
                throw Error('Expected one textured figure');
            const geo = mesh.geometry;
            geo.applyMatrix4(mesh.matrixWorld);
            geo.computeBoundingBox();
            const box = geo.boundingBox!,
                center = box.getCenter(new T.Vector3());
            const scale = 1.05 / (box.max.y - box.min.y);
            geo.translate(-center.x, -box.min.y, -center.z);
            geo.scale(scale, scale, scale);
            skin(geo);
            mesh.material.roughness = 0.85;
            mesh.material.metalness = 0;
            mesh.material.emissiveMap = mesh.material.map;
            this.models.set(id, { source: mesh as Costume['source'], pool: [], used: 0 });
            source = undefined;
            this.changed();
        } catch {
            if (!this.disposed) console.warn('Using built-in miniature for ' + id);
        } finally {
            source?.traverse((node) => {
                if (node instanceof T.Mesh) release(node);
            });
        }
    }

    begin() {
        for (const costume of this.models.values()) {
            for (let i = 0; i < costume.used; i++) costume.pool[i].visible = false;
            costume.used = 0;
        }
    }

    /** The pose already includes the actor's world transform. Store its joint matrices on
     * independent bones, sharing one geometry and texture across the whole column. */
    place(kind: string, joints: T.Object3D[], inverses: T.Matrix4[], hurt: number, slowed: boolean) {
        const costume = this.models.get(kind);
        if (!costume) return false;
        let mesh = costume.pool[costume.used++];
        if (!mesh) {
            mesh = new T.SkinnedMesh(costume.source.geometry, costume.source.material.clone());
            const bones = joints.map(() => new T.Bone());
            for (const bone of bones) bone.matrixAutoUpdate = false;
            mesh.add(...bones);
            mesh.bind(new T.Skeleton(bones, inverses), new T.Matrix4());
            mesh.frustumCulled = false;
            costume.pool.push(mesh);
            this.scene.add(mesh);
        }
        mesh.visible = true;
        mesh.material.color.setHex(slowed ? 0x75d7ff : 0xffffff);
        mesh.material.emissive.setRGB(0.23 + hurt * 1.6, 0.2, 0.18);
        for (let i = 0; i < joints.length; i++) mesh.skeleton.bones[i].matrix.copy(joints[i].matrixWorld);
        return true;
    }

    destroy() {
        this.disposed = true;
        for (const { source, pool } of this.models.values()) {
            release(source);
            for (const mesh of pool) {
                mesh.removeFromParent();
                mesh.skeleton.dispose();
                mesh.material.dispose();
            }
        }
        this.models.clear();
    }
}
