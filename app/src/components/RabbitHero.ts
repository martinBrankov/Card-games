import { rabbitEquipment } from './RabbitEquipment';
import type { RabbitWeapon } from './RabbitKit';
import { rabbitScuba } from './RabbitScuba';
import { rabbitGlider } from './RabbitGlider';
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
    climbPhase?: number;
    swimming?: boolean;
    scuba?: boolean;
    weapon: RabbitWeapon;
    airJump: boolean;
    swingAngle?: number;
    gliding?: boolean;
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
    private readonly wing: ReturnType<typeof rabbitGlider>;
    private readonly camera = new T.OrthographicCamera(-1.3, 1.3, 2.4, -0.2, 0.1, 15);
    private readonly pass = new SharedThreePass(this.scene, this.camera);
    private readonly actions = new Map<string, T.AnimationAction>();
    private readonly arms: { bone: T.Object3D; base: T.Quaternion; sample: T.QuaternionLinearInterpolant }[] = [];
    private readonly hands: T.Object3D[] = [];
    private readonly target = new T.Quaternion();
    private readonly point = new T.Vector3();
    private swingFacing = 1;
    readonly palms = new T.Vector3();
    private current?: T.AnimationAction;
    private readonly mixer: T.AnimationMixer;

    /** Loads the model and its coat from the pack's address (`host.packUrl`). `failed` = this device cannot draw it. */
    static async load(models: string, sail: HTMLImageElement, failed: () => void): Promise<RabbitHero> {
        const [model, coat] = await Promise.all([new GLTFLoader().loadAsync(rabbitModel(models, 'hero.glb')), new T.TextureLoader().loadAsync(rabbitModel(models, 'coat.webp'))]);
        return new RabbitHero(model.scene, model.animations, coat, sail, failed);
    }

    private readonly equip: ReturnType<typeof rabbitEquipment>;
    private readonly scuba: ReturnType<typeof rabbitScuba>;
    private constructor(private readonly model: T.Group, clips: T.AnimationClip[], private readonly coat: T.Texture, sail: HTMLImageElement, failed: () => void) {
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
        this.wing = rabbitGlider(sail);
        model.add(this.wing);
        this.scuba = rabbitScuba(model);
        this.equip = rabbitEquipment(model);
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
            if (broken || this.pass.render(renderer, this.view.worldTransform, this.wing.visible ? SIZE * 2 : SIZE, this.wing.visible ? SIZE * 2 : SIZE, 0.5)) return;
            broken = true;
            failed();
        });
    }

    pose({ facing, vx, vy, hurt, crouching, cast, grounded, climbPhase, swimming, scuba, weapon, airJump, swingAngle, gliding, dt }: HeroPose): void {
        this.scuba.mask.visible = this.scuba.tank.visible = !!(scuba && swimming);
        const travel = swingAngle !== undefined ? 'swing' : climbPhase !== undefined ? 'climb' : swimming ? 'swim' : gliding ? 'glide' : undefined;
        const name = hurt ? 'hurt' : travel ?? (!grounded ? 'jump' : crouching ? (Math.abs(vx) <= 20 ? 'crouch' : 'crawl') : Math.abs(vx) > 20 ? 'Running' : 'idle');
        // A model without this move keeps its run: an error here would stop the whole frame, enemies and camera too.
        const action = this.actions.get(name) ?? this.actions.get('Running');
        if (!action) return;
        if (action !== this.current) {
            if (name === 'swing') this.swingFacing = facing;
            action.reset().play();
            // The first move starts at once: a fade from nothing would show the T-pose of the bare skeleton.
            if (this.current) {
                this.current.fadeOut(0.06);
                action.fadeIn(0.06);
            }
            if (name === 'hurt' || name === 'jump') {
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
        // Match the hands and feet to the terrain even when reversing or stopping.
        if (name === 'climb') action.time = action.getClip().duration * (climbPhase! % 1);
        if (name === 'swing') action.time = action.getClip().duration * (0.5 + swingAngle! * this.swingFacing * 0.398);
        action.timeScale = name === 'crawl' ? Math.abs(vx) / 115 : name === 'Running' ? Math.abs(vx) / 335
            : name === 'jump' || name === 'climb' || name === 'swing' ? 0
            : name === 'swim' ? 0.62 + Math.min(1, Math.abs(vx) / 210) * 0.65
            : name === 'hurt' ? 3.2 : 1;
        for (const arm of this.arms) arm.bone.quaternion.copy(arm.base);
        this.mixer.update(dt);
        for (const arm of this.arms) arm.base.copy(arm.bone.quaternion);
        this.model.rotation.y = name === 'climb' ? Math.PI : name === 'swing' ? this.swingFacing * 1.24
            : facing * (name === 'idle' && weapon === 'bolt' ? 0.6 : name === 'swim' ? 1.32 : 1.15);
        if (this.wing.visible !== (name === 'glide')) {
            this.wing.visible = name === 'glide';
            const span = this.wing.visible ? 2.6 : 1.3;
            Object.assign(this.camera, { left: -span, right: span, top: span * 2 - 0.2 });
            this.camera.updateProjectionMatrix();
        }
        const gripping = name === 'swing' || name === 'glide' || name === 'climb';
        const armed = weapon !== 'bolt' && !travel && !hurt && !crouching;
        if ((cast > 0 || armed) && !hurt && !travel && this.hands.length) {
            const progress = cast ? 1 - cast : .46;
            const weight = armed ? .82 : Math.min(1, progress * 6, cast * 5);
            for (const { bone, sample } of this.arms) {
                this.target.fromArray(sample.evaluate(1.47 + progress * 0.64));
                bone.quaternion.slerp(this.target, weight);
            }
        }
        this.equip(weapon, facing, !!travel || hurt || crouching, !!swimming, airJump && vy > 0, cast);
        if ((cast > 0 || gripping) && this.hands.length) {
            this.palms.set(0, 0, 0);
            for (const hand of this.hands) this.palms.add(hand.getWorldPosition(this.point));
            if (this.wing.visible) {
                this.model.worldToLocal(this.wing.position.copy(this.palms).divideScalar(this.hands.length));
                const phase = action.time * Math.PI * 2 / action.getClip().duration;
                this.wing.rotation.set(0, -this.model.rotation.y, 0.052 * Math.sin(phase), 'YXZ');
                this.wing.scale.x = facing;
            }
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
        this.wing.material.map?.dispose();
        this.coat.dispose();
        this.view.destroy();
    }
}
