import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RenderContainer } from 'pixi.js';
import { rabbitModel } from './rabbitModels';
import { SharedThreePass } from './SharedThreePass';
import type { RabbitRun } from './RabbitView';

const FILES = ['ogre.glb', 'bat.glb', 'ember.glb', 'moss.glb', 'frost.glb', 'shade.glb', 'scarab.glb'] as const;

/** One pass for the visible patrols, with independent skeletons and shared geometry. */
export class RabbitEnemies {
    readonly view: RenderContainer;
    private readonly scene = new T.Scene();
    private readonly camera = new T.OrthographicCamera(0, 1, 1, 0, 1, 1000);
    private readonly pass = new SharedThreePass(this.scene, this.camera);
    private readonly pool = Array.from({ length: FILES.length }, () => []) as { model: T.Object3D; mixer: T.AnimationMixer; walk: T.AnimationAction; hover?: T.AnimationAction; attack?: T.AnimationAction }[][];
    private width = 1;
    private failed = false;

    static async load(url: string) {
        const loader = new GLTFLoader();
        return new RabbitEnemies(await Promise.all(FILES.map(name => loader.loadAsync(rabbitModel(url, name)).catch(() => null))));
    }

    private constructor(private readonly types: (GLTF | null)[]) {
        this.camera.position.z = 500;
        const sun = new T.DirectionalLight(0xffefd8, 2.2);
        sun.position.set(-2, 4, 5);
        this.scene.add(sun, new T.HemisphereLight(0xffffff, 0xffcfb2, 1.9));
        this.view = new RenderContainer(renderer => {
            if (!this.failed) this.failed = !this.pass.render(renderer, this.view.worldTransform, this.width, 600, 0);
        });
    }

    private spawn(kind: number) {
        const source = this.types[kind]!;
        const model = clone(source.scene);

        model.traverse(o => { o.frustumCulled = false; });
        const mixer = new T.AnimationMixer(model);
        const walk = mixer.clipAction(source.animations[0]).play();
        const hover = source.animations[2] && mixer.clipAction(source.animations[2]).setEffectiveWeight(0).play();
        this.scene.add(model);
        const attack = source.animations[1] && mixer.clipAction(source.animations[1]).setEffectiveWeight(0).play();
        const actor = { model, mixer, attack, walk, hover };
        this.pool[kind].push(actor);
        return actor;
    }

    draw(run: RabbitRun, left: number, width: number) {
        if (this.failed) return false;
        this.width = width;
        this.view.position.set(left, 32);
        this.camera.right = width;
        this.camera.top = 568;
        this.camera.bottom = -32;
        this.camera.updateProjectionMatrix();
        const used = this.pool.map(() => 0);
        const ready = run.room < 0 ? this.types[0] && this.types[1] : this.types[run.room + 2];
        if (!ready) {
            this.view.visible = false;
            return false;
        }
        for (const actors of this.pool) for (const actor of actors) actor.model.visible = false;
        run.foes.forEach((foe, i) => {
            const fall = foe.beaten ? Math.min(1, (run.time - (foe.defeatedAt ?? 0)) / 0.32) : 0;
            if (fall >= 1 || foe.x < left - 75 || foe.x > left + width + 75) return;
            const kind = run.room < 0 ? Number(foe.fly) : run.room + 2;
            const { model, mixer, attack, walk, hover } = this.pool[kind][used[kind]++] ?? this.spawn(kind);
            model.visible = true;
            const close = Math.abs(run.x - foe.x) < 125 && Math.abs(run.h - foe.h) < 100;
            const direction = close ? Math.sign(run.x - foe.x) || 1 : foe.left ? -1 : 1;
            const dive = close && foe.fly ? Math.sin(run.time * 12) : 0;
            if (attack) {
                attack.setEffectiveWeight(close ? 1 : 0);
                walk.setEffectiveWeight(close || (hover && foe.fly) ? 0 : 1);
                hover?.setEffectiveWeight(!close && foe.fly ? 1 : 0);
            }
            model.scale.setScalar((kind < 2 ? (kind ? 106 : 95) : (foe.fly ? 92 : 113)) * (1 - fall));
            model.position.set(foe.x - left, foe.h + Math.sin(fall * Math.PI) * 55 + dive * 9, 0);
            model.rotation.z = direction * (fall * 3 + dive * 0.18);
            model.rotation.y = direction * (foe.fly ? 0.38 : 0.65);
            mixer.setTime(run.time * (foe.fly ? 1.6 : 1) + i * 0.3);
        });
        this.view.visible = used.some(count => count > 0);
        return true;
    }

    destroy() {
        for (const actors of this.pool) for (const { model, mixer } of actors) {
            mixer.stopAllAction();
            model.traverse(o => { if (o instanceof T.SkinnedMesh) o.skeleton.dispose(); });
        }
        for (const type of this.types) type?.scene.traverse(o => {
            if (o instanceof T.Mesh) {
                o.geometry.dispose();
                o.material.map?.dispose();
                o.material.dispose();
            }
        });
        this.pass.destroy();
        this.view.destroy();
    }
}
