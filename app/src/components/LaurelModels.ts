import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterFirstScreen } from '../elements/base/pending';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import versions from './laurel-assets.json';

type Body = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
type Costume = {
    source: T.Group;
    walk: T.AnimationClip;
    run: T.AnimationClip;
    idle: T.AnimationClip[];
    pool: Soldier[];
    used: number;
    scale: number;
    floor: number;
};
interface Pose {
    root: T.Group;
    torso: T.Object3D;
    arms: T.Object3D[];
    elbows: T.Object3D[];
    hand: T.Object3D;
    shield: T.Object3D;
    bow: T.Object3D;
}
const down = new T.Vector3(0, -1, 0);
const up = new T.Vector3(0, 1, 0);
const target = new T.Vector3(),
    position = new T.Vector3();
const parentRotation = new T.Quaternion(),
    rotation = new T.Quaternion(),
    correction = new T.Quaternion();

function bodyOf(group: T.Object3D) {
    const body = group.getObjectByProperty('isSkinnedMesh', true);
    if (!(body instanceof T.SkinnedMesh) || !(body.material instanceof T.MeshStandardMaterial) || !body.material.map)
        throw Error('Expected a textured, rigged character');
    return body as Body;
}

/** Blend an arm toward the combat pose in its parent space. Meshy bones point along local +Y. */
function aim(bone: T.Bone, reference: T.Object3D, amount: number) {
    bone.parent!.getWorldQuaternion(parentRotation).invert();
    target.copy(down).applyQuaternion(reference.getWorldQuaternion(rotation)).applyQuaternion(parentRotation);
    position.copy(up).applyQuaternion(bone.quaternion);
    correction.setFromUnitVectors(position, target);
    rotation.copy(bone.quaternion).premultiply(correction);
    bone.quaternion.slerp(rotation, amount);
}

function attach(grip: T.Object3D, hand: T.Bone, offset: number) {
    hand.getWorldPosition(position);
    if (offset) position.addScaledVector(target.set(0, 0, 1).transformDirection(grip.matrixWorld), offset);
    grip.matrixWorld.setPosition(position);
    for (const child of grip.children) child.updateMatrixWorld(true);
}

/** Independent playback per visible unit. Clips, geometry and textures are shared. */
class Soldier {
    readonly root = new T.Group();
    readonly body: Body;
    private mixer: T.AnimationMixer;
    private walk: T.AnimationAction;
    private run: T.AnimationAction;
    private idle: T.AnimationAction[];
    private arms: { upper: T.Bone; lower: T.Bone; hand: T.Bone }[];
    private spine: T.Bone;
    private overrides: { bone: T.Bone; original: T.Quaternion }[];

    constructor(costume: Costume) {
        const figure = clone(costume.source);
        this.root.add(figure);
        figure.scale.setScalar(costume.scale);
        figure.position.y = costume.floor;
        this.body = bodyOf(figure);
        this.body.frustumCulled = false;
        this.body.material = this.body.material.clone();
        const joint = (name: string) => this.body.skeleton.getBoneByName(name)!;
        this.arms = ['Right', 'Left'].map((side) => ({ upper: joint(side + 'Arm'), lower: joint(side + 'ForeArm'), hand: joint(side + 'Hand') }));
        this.spine = joint('Spine02');
        this.overrides = [this.spine, ...this.arms.flatMap((arm) => [arm.upper, arm.lower])].map((bone) => ({ bone, original: bone.quaternion.clone() }));
        this.mixer = new T.AnimationMixer(figure);
        this.walk = this.mixer.clipAction(costume.walk).play();
        this.run = this.mixer.clipAction(costume.run).play();
        // Average the opposite support poses for a balanced stop instead of freezing a raised foot.
        this.idle = costume.idle.map((clip, i) => {
            const pose = this.mixer.clipAction(clip).play();
            pose.time = costume.walk.duration * i * 0.5;
            return pose;
        });
    }

    pose(rig: Pose, cycle: number, moving: number, running: number, acting: boolean, hurt: number, slowed: boolean) {
        this.root.visible = true;
        this.root.position.copy(rig.root.position);
        this.root.quaternion.copy(rig.root.quaternion);
        this.root.scale.copy(rig.root.scale);
        this.body.material.color.setHex(slowed ? 0x75d7ff : 0xffffff);
        this.body.material.emissive.setRGB(0.23 + hurt * 1.6, 0.2, 0.18);
        const phase = cycle % 1;
        this.walk.time = phase * this.walk.getClip().duration;
        this.run.time = phase * this.run.getClip().duration;
        this.walk.setEffectiveWeight(moving * (1 - running));
        this.run.setEffectiveWeight(moving * running);
        for (const pose of this.idle) pose.setEffectiveWeight((1 - moving) * 0.5);
        // The mixer can skip unchanged tracks, so undo combat overrides before sampling again.
        for (const { bone, original } of this.overrides) bone.quaternion.copy(original);
        this.mixer.update(0);
        for (const { bone, original } of this.overrides) original.copy(bone.quaternion);
        // Keep the authored leg motion intact during a volley, swing or repair.
        const useArms = acting ? 1 : 1 - moving;

        if (acting || hurt > 0) this.spine.quaternion.premultiply(rig.torso.quaternion);
        for (const [i, arm] of this.arms.entries()) {
            if (useArms > 0.001) {
                aim(arm.upper, rig.arms[i], useArms);
                aim(arm.lower, rig.elbows[i], useArms);
            }
            attach(i === 0 ? rig.hand : rig.bow.visible ? rig.bow : rig.shield, arm.hand, i === 0 ? 0 : rig.root.scale.x * 0.095);
        }
    }
    dispose() {
        this.mixer.stopAllAction();
        this.mixer.uncacheRoot(this.mixer.getRoot());
        this.body.material.dispose();
        this.body.skeleton.dispose();
        this.root.removeFromParent();
    }
}

function release(group: T.Group) {
    group.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh)) return;
        if (mesh instanceof T.SkinnedMesh) mesh.skeleton.dispose();
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            for (const value of new Set(Object.values(material))) if (value instanceof T.Texture) value.dispose();
            material.dispose();
        }
    });
}

export class LaurelModels {
    private readonly loader = new GLTFLoader();
    private readonly models = new Map<string, Costume>();
    private disposed = false;
    /** @param folder the laurel-pass pack's address (`DefenseFieldConfig.models`); '' = no models, the sprites stay */
    constructor(
        private scene: T.Scene,
        private changed: () => void,
        private readonly folder = '',
    ) {
        // The soldiers march in later than the map: they load behind the first screen, the sprites stand in until then.
        if (folder) void afterFirstScreen().then(() => {
            for (const [id, hash] of Object.entries(versions)) if (!this.disposed) void this.load(id, hash);
        });
    }
    private async load(id: string, hash: string) {
        let source: T.Group | undefined;
        try {
            const gltf = await this.loader.loadAsync(this.folder + id + '.glb?v=' + hash);
            source = gltf.scene;
            if (this.disposed) return;
            const walk = gltf.animations.find((clip) => clip.name === 'Walk');
            const run = gltf.animations.find((clip) => clip.name === 'Run');
            const body = bodyOf(source);
            const names = ['Spine02', 'RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand'];
            if (!walk?.duration || !run?.duration || names.some((name) => !body.skeleton.getBoneByName(name))) throw Error('Missing motion data');
            source.updateMatrixWorld(true);
            const box = new T.Box3().setFromObject(source, true);
            const scale = 1.05 / (box.max.y - box.min.y);
            body.material.roughness = 0.85;
            body.material.metalness = 0;
            body.material.emissiveMap = body.material.map;
            this.models.set(id, { source, walk, run, idle: [walk.clone(), walk.clone()], scale, floor: -box.min.y * scale, pool: [], used: 0 });
            source = undefined;
            this.changed();
        } catch {
            if (!this.disposed) console.warn('Using built-in miniature for ' + id);
        } finally {
            if (source) release(source);
        }
    }
    begin() {
        for (const costume of this.models.values()) {
            for (let i = 0; i < costume.used; i++) costume.pool[i].root.visible = false;
            costume.used = 0;
        }
    }
    place(kind: string, rig: Pose, cycle: number, moving: number, running: number, acting: boolean, hurt: number, slowed: boolean) {
        const costume = this.models.get(kind) ?? this.models.get(kind === 'legatus' ? 'squad' : kind === 'druid' ? 'chief' : '');
        if (!costume) return false;
        let soldier = costume.pool[costume.used++];
        if (!soldier) {
            soldier = new Soldier(costume);
            costume.pool.push(soldier);
            this.scene.add(soldier.root);
        }
        soldier.pose(rig, cycle, moving, running, acting, hurt, slowed);
        if (!slowed && !this.models.has(kind)) soldier.body.material.color.setHex(kind === 'druid' ? 0x78efcb : 0xffcf65);
        return true;
    }
    destroy() {
        this.disposed = true;
        for (const { source, pool } of this.models.values()) {
            for (const soldier of pool) soldier.dispose();
            release(source);
        }
        this.models.clear();
    }
}
