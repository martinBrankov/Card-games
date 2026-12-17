import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import versions from './laurel-towers.json';

type Building = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
type Keep = { mesh: Building; x: number; z: number; radius: number };

/** Opaque buildings and animated soldiers use the same camera and depth buffer. */
export class LaurelTowers {
    private readonly models = new Map<string, Building>();
    private gate?: Building;
    private readonly standing = new Map<number, Keep>();

    constructor(private scene: T.Scene) {}

    async load() {
        const loader = new GLTFLoader();
        await Promise.allSettled(
            Object.entries(versions).map(async ([kind, hash]) => {
                const tower = kind === 'bolt' || kind === 'pulse';
                const file = tower ? 'tower-' + kind : kind;
                const { scene } = await loader.loadAsync('./asset-packs/laurel-pass/' + file + '.glb?v=' + hash);
                scene.updateMatrixWorld(true);
                const mesh = scene.children[0];
                if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)) throw Error('Invalid tower model');
                // Normalise local and Meshy models. Bake the ground pivot and
                // the three-quarter view once so every copy sits on its own pad.
                const geometry = mesh.geometry;
                geometry.applyMatrix4(mesh.matrixWorld);
                geometry.computeBoundingBox();
                const bounds = geometry.boundingBox!;
                const center = bounds.getCenter(new T.Vector3());
                const span = bounds.getSize(new T.Vector3());
                const scale = kind === 'gate' ? 1 / span.x : tower ? 120 / span.y : 110 / Math.max(span.x, span.y, span.z);
                geometry.translate(-center.x, -bounds.min.y, -center.z);
                geometry.scale(scale, scale, scale);
                if (tower) geometry.rotateY(kind === 'bolt' ? 0.39 : 0.44);
                mesh.position.set(0, 0, 0);
                mesh.quaternion.identity();
                mesh.scale.setScalar(1);
                mesh.material.emissiveMap = mesh.material.map;
                // Match both buildings to the map's warm limestone, preserving red tile and banners.
                mesh.material.roughness = 0.92;
                mesh.material.metalness = 0;
                if (tower || kind === 'gate') mesh.material.onBeforeCompile = (shader) => {
                    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
                        #include <map_fragment>
                        vec3 paint = diffuseColor.rgb;
                        float stone = smoothstep(0.25, 0.48, paint.g / max(paint.r, 0.001));
                        float lightness = dot(paint, vec3(0.35, 0.55, 0.10));
                        vec3 limestone = vec3(1.34, 0.96, 0.68) * lightness;
                        diffuseColor.rgb = mix(paint, limestone * ${kind === 'gate' ? '0.72' : '1.46'}, stone);
                    `);
                };
                mesh.material.customProgramCacheKey = () => tower ? 'towerStone' : kind;
                this.models.set(kind, mesh);
                if (kind === 'gate') {
                    this.gate = mesh;
                    mesh.material.emissive.setScalar(0.22);
                    mesh.visible = false;
                    this.scene.add(mesh);
                }
            }),
        );
        // A missing gate keeps its illustration without disabling the rest of the 3D stage.
        if (!this.models.has('bolt') || !this.models.has('pulse')) throw Error('Tower models unavailable');
    }

    placeGate(x: number, z: number, width: number, mapWidth: number, fall: number, tint: number) {
        const gate = this.gate;
        if (!gate) return false;
        gate.visible = fall < 1;
        const drop = fall * fall;
        gate.position.set(x, -width * 0.26 * drop, z);
        gate.rotation.set(-1.35 * drop, 0, 0);
        // The GLB spans 1352 units, including a 342-unit gatehouse.
        gate.scale.set(mapWidth * 1.025, width * 1352 / 342, width * 1352 / 342);
        gate.material.color.setHex(tint);
        gate.material.transparent = fall > 0;
        gate.material.opacity = 1 - drop;
        return true;
    }

    has(kind: string) {
        return this.models.has(kind);
    }

    place(pad: number, kind: string, x: number, z: number, size: number, taken: boolean) {
        const model = this.models.get(kind);
        if (!model) throw Error('Unknown tower');
        let keep = this.standing.get(pad);
        if (keep && keep.mesh.geometry !== model.geometry) {
            this.remove(pad);
            keep = undefined;
        }
        if (!keep) {
            const mesh = model.clone();
            mesh.material = model.material.clone();
            mesh.material.onBeforeCompile = model.material.onBeforeCompile;
            mesh.material.customProgramCacheKey = model.material.customProgramCacheKey;
            this.scene.add(mesh);
            keep = { mesh, x, z, radius: 0 };
            this.standing.set(pad, keep);
        }
        keep.x = x;
        keep.z = z;
        const scale = size / 123;
        keep.mesh.position.set(x, 0, z);
        keep.mesh.scale.setScalar(scale);
        keep.mesh.material.color.setHex(taken ? 0x918999 : 0xffffff);
        keep.mesh.material.emissive.setScalar(taken ? 0.04 : 0.24);
        keep.radius = 36 * scale;
    }

    remove(pad: number) {
        const keep = this.standing.get(pad);
        if (!keep) return;
        keep.mesh.removeFromParent();
        keep.mesh.material.dispose();
        this.standing.delete(pad);
    }

    shake(pad: number, offset: number) {
        const keep = this.standing.get(pad);
        if (keep) keep.mesh.position.x = keep.x + offset;
    }

    /** Keep rear ranks and builders outside the stone footing. Never move the simulation. */
    clearFootings(position: T.Vector3, size: number) {
        for (const keep of this.standing.values()) {
            const dx = position.x - keep.x,
                dz = position.z - keep.z;
            const distance = Math.hypot(dx, dz),
                limit = keep.radius + size * 0.23;
            if (distance >= limit) continue;
            position.x = keep.x + (distance ? dx / distance : 0) * limit;
            position.z = keep.z + (distance ? dz / distance : 1) * limit;
        }
    }

    shadows(put: (x: number, z: number, size: number) => void) {
        if (this.gate?.visible) {
            const { position, scale, material } = this.gate;
            put(position.x, position.z, scale.x * 0.22 * material.opacity);
        }
        for (const keep of this.standing.values()) put(keep.x + 7, keep.z + 3, keep.radius * 2.35);
    }

    destroy() {
        this.gate?.removeFromParent();
        this.gate = undefined;
        for (const pad of this.standing.keys()) this.remove(pad);
        for (const mesh of this.models.values()) {
            mesh.material.map?.dispose();
            mesh.material.dispose();
            mesh.geometry.dispose();
        }
        this.models.clear();
    }
}
