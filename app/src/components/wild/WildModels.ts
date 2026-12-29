import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sceneNeeds } from '../../elements/base/pending';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Animal } from './valley';

type Kind = Animal['kind'];
type Skin = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
const files = { wolf: 'silver-wolf', stag: 'stag', hare: 'hare' };
const coats = [0xffffff, 0xff9958, 0x918eb7];

function skin(scene: T.Object3D): Skin {
    const mesh = scene.getObjectByProperty('isSkinnedMesh', true);
    if (!(mesh instanceof T.SkinnedMesh)) throw new Error('Missing animal skin');
    return mesh as Skin;
}

function release(asset: GLTF) {
    asset.scene.traverse((node) => {
        if (!(node instanceof T.Mesh)) return;
        if (node instanceof T.SkinnedMesh) node.skeleton.dispose();
        node.material.map?.dispose();
        node.material.dispose();
        node.geometry.dispose();
    });
}

/** Load one template per species. Only the skeleton, mixer and coat are per animal. */
export class WildModels {
    private templates = new Map<Kind, GLTF>();
    private instances = new Map<number, AnimatedAnimal>();
    private destroyed = false;

    /** @param folder the wild pack's address (`host.packUrl`); '' = no models, the drawn animals stay */
    constructor(invalidate: () => void, folder = '') {
        const loader = new GLTFLoader();
        for (const kind of folder ? (Object.keys(files) as Kind[]) : []) {
            const url = folder + files[kind] + '.glb?v=2';
            sceneNeeds(loader.loadAsync(url).then(
                (asset) => {
                    if (this.destroyed) return release(asset);
                    skin(asset.scene);
                    for (const clip of asset.animations) {
                        if (clip.name === 'Hunt' || clip.name === 'Howl') T.AnimationUtils.makeClipAdditive(clip);
                    }
                    this.templates.set(kind, asset);
                    invalidate();
                },
                (error) => console.warn('Using lightweight ' + kind, error),
            ));
        }
    }

    get(index: number, a: Animal) {
        let instance = this.instances.get(index);
        if (!instance) {
            const source = this.templates.get(a.kind);
            if (!source) return;
            instance = new AnimatedAnimal(source, a, index);
            this.instances.set(index, instance);
        }
        return instance;
    }

    destroy() {
        this.destroyed = true;
        this.instances.forEach((instance) => instance.destroy());
        this.templates.forEach(release);
        this.instances.clear();
        this.templates.clear();
    }
}

export class AnimatedAnimal {
    readonly model: T.Object3D;
    private mixer: T.AnimationMixer;
    private idle: T.AnimationAction;
    private walk: T.AnimationAction;
    private run: T.AnimationAction;
    private howl?: T.AnimationAction;
    private hunt?: T.AnimationAction;
    private mesh: Skin;

    constructor(
        { scene, animations }: GLTF,
        a: Animal,
        private index: number,
    ) {
        this.model = clone(scene);
        this.model.rotation.y = Math.PI;
        this.mesh = skin(this.model);
        this.mesh.material = this.mesh.material.clone();
        if (a.kind === 'wolf') this.mesh.material.color.setHex(coats[a.team] ?? coats[0]);
        this.mesh.frustumCulled = false;
        this.mixer = new T.AnimationMixer(this.model);
        const action = (name: string) => {
            const clip = T.AnimationClip.findByName(animations, name);
            if (!clip) throw new Error('Missing animation: ' + name);
            return this.mixer.clipAction(clip).play();
        };
        this.idle = action('Idle');
        this.walk = action('Walk');
        this.run = action('Run');
        if (a.kind === 'wolf') {
            this.hunt = action('Hunt');
            this.howl = action('Howl');
        }
    }

    pose(a: Animal, time: number, howl: number) {
        const hare = a.kind === 'hare';
        const wolf = a.kind === 'wolf';
        const move = T.MathUtils.smoothstep(a.speed, 0, wolf ? 1.7 : 0.7);
        const sprint = wolf ? T.MathUtils.smoothstep(a.speed, 6, 9.5) : T.MathUtils.smoothstep(a.speed, 1, 4);
        const metres = a.stride / (hare ? 4 : 2.25);
        this.idle.time = (time + this.index * 1.38) % this.idle.getClip().duration;
        this.walk.time = ((metres / (hare ? 0.56 : 2.039)) % 1) * this.walk.getClip().duration;
        this.run.time = ((metres / (hare ? 1.72 : wolf ? 4.402 : 3.64)) % 1) * this.run.getClip().duration;
        this.idle.setEffectiveWeight(1 - move);
        this.walk.setEffectiveWeight(move * (1 - sprint));
        this.run.setEffectiveWeight(sprint);

        if (this.hunt && this.howl) {
            // Rival attacks have a longer cooldown. Play the lunge at the start of either timer.
            const elapsed = (a.team === 0 ? 0.59 : 1.4) - a.bite;
            const duration = this.hunt.getClip().duration;
            const attacking = a.bite > 0 && elapsed < duration;
            this.hunt.time = attacking ? Math.max(0, elapsed) : 0;
            this.hunt.setEffectiveWeight(attacking ? 1 : 0);
            this.howl.time = 3 - howl;
            this.howl.setEffectiveWeight(this.howl.time < this.howl.getClip().duration && !attacking ? 1 : 0);
            this.model.position.z = -0.29 * Math.sin((Math.PI * this.hunt.time) / duration);
        }
        this.mixer.update(0);
        this.mesh.material.emissive.setRGB(a.hurt * 1.7, a.hurt * 0.3, 0);
    }

    destroy() {
        this.mixer.stopAllAction();
        this.mixer.uncacheRoot(this.model);
        this.model.removeFromParent();
        this.mesh.skeleton.dispose();
        this.mesh.material.dispose();
    }
}
