import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RenderContainer } from 'pixi.js';
import { rabbitModel } from './rabbitModels';
import { SharedThreePass } from './SharedThreePass';

/** How the hero stands in one frame. */
export interface HeroPose {
    facing: number;
    vx: number;
    vy: number;
    hurt: boolean;
    crouching: boolean;
    cast: number;
    grounded: boolean;
    dt: number;
}

/** Side of the square the hero is drawn in, in world points; the origin is the middle of its bottom edge. */
const SIZE = 180;

/** The 3D rabbit of „Супер Заек“, drawn between the sprites of the forest in Pixi's own WebGL context. */
export class RabbitHero {
    readonly view: RenderContainer;
    private readonly scene = new T.Scene();
    private readonly camera = new T.OrthographicCamera(-1.3, 1.3, 2.4, -0.2, 0.1, 15);
    private readonly pass = new SharedThreePass(this.scene, this.camera);
    private readonly actions = new Map<string, T.AnimationAction>();
    private readonly arms: { bone: T.Object3D; base: T.Quaternion; sample: T.QuaternionLinearInterpolant }[] = [];
    private readonly hands: T.Object3D[] = [];
    private readonly target = new T.Quaternion();
    private readonly point = new T.Vector3();
    readonly palms = new T.Vector3();
    private current?: T.AnimationAction;
    private readonly mixer: T.AnimationMixer;

    /** Loads the model and its coat from the pack's address (`host.packUrl`). `failed` = this device cannot draw it. */
    static async load(models: string, failed: () => void): Promise<RabbitHero> {
        const [model, coat] = await Promise.all([new GLTFLoader().loadAsync(rabbitModel(models, 'hero.glb')), new T.TextureLoader().loadAsync(rabbitModel(models, 'coat.webp'))]);
        return new RabbitHero(model.scene, model.animations, coat, failed);
    }

    private constructor(private readonly model: T.Group, clips: T.AnimationClip[], private readonly coat: T.Texture, failed: () => void) {
        this.camera.position.z = 5;
        coat.colorSpace = T.SRGBColorSpace;
        const fur = new T.MeshStandardMaterial({ map: coat, roughness: 0.82 });
        model.traverse((part) => {
            if (!(part instanceof T.Mesh)) return;
            part.frustumCulled = false;
            part.material = fur;
        });
        const key = new T.DirectionalLight(0xffefd5, 2.15);
        key.position.set(3, 5, 4);
        const rim = new T.DirectionalLight(0xfff4b0, 2.6);
        rim.position.set(-3, 4, -3);
        this.scene.add(model, new T.HemisphereLight(0xffffff, 0xffdbcb, 1.85), key, rim);
        this.mixer = new T.AnimationMixer(model);
        for (const clip of clips) {
            if (clip.name !== 'punch') {
                this.actions.set(clip.name, this.mixer.clipAction(clip));
                continue;
            }
            // Sample only the casting arm chains. The mixer keeps control of the gait and spine.
            for (const track of clip.tracks) {
                if (!/(Left|Right)(Shoulder|Arm|ForeArm|Hand)\.quaternion$/.test(track.name)) continue;
                const bone = model.getObjectByName(track.name.split('.')[0]);
                if (!bone) continue;
                this.arms.push({ bone, base: bone.quaternion.clone(), sample: new T.QuaternionLinearInterpolant(track.times, track.values, 4) });
                if (bone.name.endsWith('Hand')) this.hands.push(bone);
            }
        }
        let broken = false;
        this.view = new RenderContainer((renderer) => {
            if (broken || this.pass.render(renderer, this.view.worldTransform, SIZE, SIZE, 0.5)) return;
            broken = true;
            failed();
        });
    }

    pose({ facing, vx, vy, hurt, crouching, cast, grounded, dt }: HeroPose): void {
        const name = hurt ? 'hurt' : !grounded ? 'jump' : crouching ? 'crouch' : Math.abs(vx) > 20 ? 'Running' : 'idle';
        // A model without this move keeps its run: an error here would stop the whole frame, enemies and camera too.
        const action = this.actions.get(name) ?? this.actions.get('Running');
        if (!action) return;
        if (action !== this.current) {
            action.reset().play();
            // The first move starts at once: a fade from nothing would show the T-pose of the bare skeleton.
            if (this.current) {
                this.current.fadeOut(0.06);
                action.fadeIn(0.06);
            }
            if (action !== this.actions.get('Running') && (hurt || !grounded)) {
                action.setLoop(T.LoopOnce, 1);
                action.clampWhenFinished = true;
            }
            this.current = action;
        }
        // Sample the leap by vertical velocity. Zero is the apex even on a bounce or a short drop.
        if (name === 'jump') {
            const progress = T.MathUtils.clamp(0.5 - vy / 1624, 0, 0.999);
            action.time = action.getClip().duration * progress;
        }
        action.timeScale = name === 'Running' ? Math.abs(vx) / 335 : name === 'jump' ? 0 : name === 'hurt' ? 3.2 : 1;
        for (const arm of this.arms) arm.bone.quaternion.copy(arm.base);
        this.mixer.update(dt);
        for (const arm of this.arms) arm.base.copy(arm.bone.quaternion);
        this.model.rotation.y = facing * (name === 'idle' ? 0.6 : 1.15);
        if (cast > 0 && !hurt && this.hands.length) {
            const progress = 1 - cast;
            const weight = Math.min(1, progress * 6, cast * 5);
            for (const { bone, sample } of this.arms) {
                this.target.fromArray(sample.evaluate(1.47 + progress * 0.64));
                bone.quaternion.slerp(this.target, weight);
            }
            this.palms.set(0, 0, 0);
            for (const hand of this.hands) this.palms.add(hand.getWorldPosition(this.point));
            this.palms.multiplyScalar(SIZE / 2.6 / this.hands.length);
            this.palms.y += SIZE * 0.2 / 2.6;
        }
    }

    destroy(): void {
        this.mixer.stopAllAction();
        this.pass.destroy();
        this.model.traverse((part) => {
            if (!(part instanceof T.Mesh)) return;
            part.geometry.dispose();
            (part.material as T.Material).dispose();
        });
        this.coat.dispose();
        this.view.destroy();
    }
}
