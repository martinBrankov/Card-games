import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Animal } from './valley';

/** The GLB faces +Z. The simulation and the other animals face -Z. */
export class SilverWolf {
    readonly model: T.Group;
    private mixer: T.AnimationMixer;
    private idle: T.AnimationAction;
    private walk: T.AnimationAction;
    private run: T.AnimationAction;
    private howl: T.AnimationAction;
    private hunt: T.AnimationAction;
    private mesh: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>;

    static async load() {
        const gltf = await new GLTFLoader().loadAsync('./asset-packs/wild/silver-wolf.glb');
        return new SilverWolf(gltf);
    }
    private constructor({ scene, animations }: GLTF) {
        this.model = scene;
        scene.rotation.y = Math.PI;
        this.mesh = scene.getObjectByName('SilverWolf') as typeof this.mesh;
        this.mesh.frustumCulled = false;
        this.mixer = new T.AnimationMixer(scene);
        const action = (name: string, overlay = false) => {
            const clip = T.AnimationClip.findByName(animations, name);
            if (!clip) throw new Error('Missing wolf animation: ' + name);
            // The first key of each gesture is its neutral pose. Add its delta to any gait.
            if (overlay) T.AnimationUtils.makeClipAdditive(clip);
            return this.mixer.clipAction(clip).play();
        };
        this.idle = action('Idle');
        this.walk = action('Walk');
        this.run = action('Run');
        this.hunt = action('Hunt', true);
        this.howl = action('Howl', true);
    }
    pose(a: Animal, time: number, howl: number) {
        const move = T.MathUtils.smoothstep(a.speed, 0, 1.7);
        const sprint = T.MathUtils.smoothstep(a.speed, 6, 9.5);
        // Stride accumulates 2.25 radians per metre, including slower travel in water.
        const metres = a.stride / 2.25;
        this.idle.time = time % this.idle.getClip().duration;
        this.walk.time = ((metres / 2.039) % 1) * this.walk.getClip().duration;
        this.run.time = ((metres / 4.402) % 1) * this.run.getClip().duration;
        this.idle.setEffectiveWeight(1 - move);
        this.walk.setEffectiveWeight(move * (1 - sprint));
        this.run.setEffectiveWeight(sprint);

        this.hunt.time = Math.max(0, this.hunt.getClip().duration - a.bite);
        this.hunt.setEffectiveWeight(a.bite > 0 ? 1 : 0);
        this.howl.time = 3 - howl;
        this.howl.setEffectiveWeight(this.howl.time < this.howl.getClip().duration && !a.bite ? 1 : 0);
        // Sample the simulation clock directly so pausing and resetting are exact.
        this.mixer.update(0);
        this.model.position.z = a.bite > 0 ? -0.29 * Math.sin(Math.PI * this.hunt.time / this.hunt.getClip().duration) : 0;
        this.mesh.material.emissive.setRGB(a.hurt * 1.7, a.hurt * 0.3, 0);
    }
    destroy() {
        this.mixer.stopAllAction();
        this.mixer.uncacheRoot(this.model);
        this.model.removeFromParent();
        this.mesh.skeleton.dispose();
        this.mesh.material.map?.dispose();
        this.mesh.material.dispose();
        this.mesh.geometry.dispose();
    }
}
