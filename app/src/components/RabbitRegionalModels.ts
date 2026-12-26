import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import versions from './rabbit-models.json';
import { rabbitModel } from './rabbitModels';

// Ground and flying patrols, in the order of the four branches after the forest.
const species = [
    ['boar', 'wasp'], ['golem', 'owl'], ['crab', 'pufferfish'], ['knight', 'eye'],
] as const;

function release(source: GLTF) {
    const resources = new Set<{ dispose(): void }>();
    source.scene.traverse(part => {
        if (part instanceof T.SkinnedMesh) resources.add(part.skeleton);
        if (!(part instanceof T.Mesh)) return;
        resources.add(part.geometry);
        for (const material of [part.material].flat()) {
            resources.add(material);
            for (const texture of Object.values(material)) {
                if (texture instanceof T.Texture) resources.add(texture);
            }
        }
    });
    resources.forEach(item => item.dispose());
}

/** Keep the original rig hierarchy inside a separate, foot-aligned game transform. */
function instantiate(source: GLTF, flying: boolean) {
    const rig = clone(source.scene);
    const model = new T.Group();
    const pivot = new T.Group();
    model.add(pivot);
    const bounds = new T.Box3().setFromObject(rig, true);
    const size = bounds.getSize(new T.Vector3());
    const centre = bounds.getCenter(new T.Vector3());
    const scale = Math.min((flying ? 86 : 92) / size.y, (flying ? 127 : 108) / Math.max(size.x, size.z));
    pivot.scale.setScalar(scale);
    pivot.position.set(-centre.x * scale, -bounds.min.y * scale, -centre.z * scale);
    pivot.add(rig);
    rig.traverse(part => { part.frustumCulled = false; });
    const mixer = new T.AnimationMixer(rig);
    const clips = source.animations;
    const patrol = clips.find(c => (flying ? /fly|flight|hover/i : /walk|patrol|run/i).test(c.name)) ?? clips[0];
    const strike = clips.find(c => c !== patrol && /attack|strike|bite|punch/i.test(c.name));
    const move = patrol && mixer.clipAction(patrol).play();
    const attack = strike && mixer.clipAction(strike).play();
    return {
        model,
        pose(time: number, close: boolean) {
            move?.setEffectiveWeight(close && attack ? 0 : 1);
            attack?.setEffectiveWeight(close ? 1 : 0);
            mixer.setTime(time);
            if (!move) {
                pivot.position.y = -bounds.min.y * scale + (flying ? 5 + 5 * Math.sin(time * 6) : 3 * Math.abs(Math.sin(time * 9)));
                pivot.rotation.x = close ? .16 : .04 * Math.sin(time * 6);
            }
        },
        dispose() {
            mixer.stopAllAction();
            mixer.uncacheRoot(rig);
            rig.traverse(part => { if (part instanceof T.SkinnedMesh) part.skeleton.dispose(); });
            model.removeFromParent();
        },
    };
}

type Actor = ReturnType<typeof instantiate>;

/** Request only registered files and only when a patrol of that type comes on screen. */
export class RabbitRegionalModels {
    private readonly loader = new GLTFLoader();
    private readonly sources = new Map<string, GLTF | null>();
    private readonly actors = new Map<string, Actor[]>();
    private disposed = false;

    constructor(private readonly folder: string, private readonly scene: T.Scene) {}

    hide() {
        for (const pool of this.actors.values()) for (const actor of pool) actor.model.visible = false;
    }

    get(level: number, flying: boolean, index: number) {
        const name = species[level - 2]?.[Number(flying)];
        const file = name + '.glb';
        if (!name || !Object.hasOwn(versions, file)) return;
        if (!this.sources.has(file)) {
            this.sources.set(file, null);
            const url = rabbitModel(this.folder, file as keyof typeof versions);
            this.loader.loadAsync(url).then(source => {
                const size = new T.Box3().setFromObject(source.scene, true).getSize(new T.Vector3());
                if (this.disposed || !Number.isFinite(size.length()) || !size.y || !Math.max(size.x, size.z)) {
                    release(source);
                    return;
                }
                this.sources.set(file, source);
            }).catch(error => console.warn('Super Rabbit: cannot load ' + file, error));
        }
        const source = this.sources.get(file);
        if (!source) return;
        let pool = this.actors.get(file);
        if (!pool) this.actors.set(file, pool = []);
        while (pool.length <= index) {
            const actor = instantiate(source, flying);
            actor.model.visible = false;
            this.scene.add(actor.model);
            pool.push(actor);
        }
        return pool[index];
    }

    dispose() {
        this.disposed = true;
        for (const pool of this.actors.values()) for (const actor of pool) actor.dispose();
        for (const source of this.sources.values()) if (source) release(source);
        this.actors.clear();
        this.sources.clear();
    }
}
