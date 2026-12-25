import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RenderContainer } from 'pixi.js';
import { SharedThreePass } from './SharedThreePass';

/** How the hero stands in one frame. */
export interface HeroPose {
    facing: number;
    vx: number;
    vy: number;
    hitting: boolean;
    grounded: boolean;
    time: number;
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
    private readonly mixer: T.AnimationMixer;

    /** Loads the model and its coat from the pack's address (`host.packUrl`). `failed` = this device cannot draw it. */
    static async load(models: string, failed: () => void): Promise<RabbitHero> {
        const [model, coat] = await Promise.all([new GLTFLoader().loadAsync(models + 'hero.glb'), new T.TextureLoader().loadAsync(models + 'coat.webp')]);
        return new RabbitHero(model.scene, model.animations[0], coat, failed);
    }

    private constructor(private readonly model: T.Group, run: T.AnimationClip, private readonly coat: T.Texture, failed: () => void) {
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
        this.mixer.clipAction(run).play();
        let broken = false;
        this.view = new RenderContainer((renderer) => {
            if (broken || this.pass.render(renderer, this.view.worldTransform, SIZE, SIZE, 0.5)) return;
            broken = true;
            failed();
        });
    }

    pose({ facing, vx, vy, hitting, grounded, time, dt }: HeroPose): void {
        this.mixer.update(dt * (grounded ? Math.abs(vx) / 335 : 0.18));
        this.model.rotation.y = facing * (hitting ? 1.48 : Math.abs(vx) > 20 ? 1.16 : 0.65);
        this.model.rotation.z = -facing * (hitting ? 0.19 : vy * 0.00011);
        this.model.scale.y = 1 + 0.016 * Math.sin(time * 5);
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
