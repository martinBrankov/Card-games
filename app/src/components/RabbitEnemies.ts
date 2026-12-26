import { RabbitRegionalModels } from './RabbitRegionalModels';
import { guardian } from './RabbitGuardians';
import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RenderContainer } from 'pixi.js';
import { rabbitModel } from './rabbitModels';
import { SharedThreePass } from './SharedThreePass';
import type { RabbitRun } from './RabbitView';

const FILES = ['ogre.glb', 'bat.glb'] as const;

// The two forest Meshy rigs share the same animation pools across every door.
// Only the purple hide or red wing membrane changes. Keep teeth, eyes and horns.
const COLOURS = [
    [0xff470e, 0xff9a18], [0x60de35, 0x11dbc2], [0x47dfff, 0x809cff],
    [0x7752ff, 0xfc47db], [0xffbd22, 0x17cba6],
] as const;

/** One pass for the visible patrols, with independent skeletons and shared geometry. */
export class RabbitEnemies {
    readonly view: RenderContainer;
    private readonly scene = new T.Scene();
    private readonly camera = new T.OrthographicCamera(0, 1, 1, 0, 1, 1000);
    private readonly pass = new SharedThreePass(this.scene, this.camera);
    private readonly pool = Array.from({ length: FILES.length }, () => []) as { model: T.Object3D; mixer: T.AnimationMixer; walk: T.AnimationAction; attack?: T.AnimationAction }[][];
    private readonly dyes = FILES.map(() => ({ value: new T.Color() }));
    private readonly models: RabbitRegionalModels;
    private readonly regions = new Map<number,ReturnType<typeof guardian>[]>();
    private room = -2;
    private width = 1;
    private failed = false;

    static async load(url: string) {
        const loader = new GLTFLoader();
        return new RabbitEnemies(url, await Promise.all(FILES.map(name => loader.loadAsync(rabbitModel(url, name)).catch(() => null))));
    }

    private constructor(url: string, private readonly types: (GLTF | null)[]) {
        this.models = new RabbitRegionalModels(url, this.scene);
        types.forEach((source, kind) => source?.scene.traverse(mesh => {
            if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)) return;
            mesh.material.onBeforeCompile = shader => {
                shader.uniforms.hideColour = this.dyes[kind];
                shader.fragmentShader = 'uniform vec3 hideColour;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
                    #include <map_fragment>
                    vec3 skin = diffuseColor.rgb;
                    float pigment = ${kind ? 'skin.r - max(skin.g, skin.b)' : 'skin.b - skin.g'};
                    float brightness = max(skin.r, skin.b);
                    if (hideColour.r >= 0.0) {
                        vec3 dyed = hideColour * brightness * 1.65 + vec3(skin.g * 0.35);
                        diffuseColor.rgb = mix(skin, dyed, smoothstep(0.01, 0.07, pigment));
                    }
                `);
            };
            mesh.material.customProgramCacheKey = () => 'rabbit-hide-' + kind;
        }));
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
        this.scene.add(model);
        const attack = source.animations[1] && mixer.clipAction(source.animations[1]).setEffectiveWeight(0).play();
        const actor = { model, mixer, attack, walk };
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
        if (this.room !== run.room) {
            this.room = run.room;
            const colours = COLOURS[run.room];
            this.dyes.forEach(({ value }, i) => colours ? value.setHex(colours[i]) : value.setRGB(-1, -1, -1));
        }
        if (run.level===1 && !this.types.every(Boolean)) {
            this.view.visible = false;
            return false;
        }
        for (const actors of this.pool) for (const actor of actors) actor.model.visible = false;
        this.models.hide();
        for (const pool of this.regions.values()) for (const actor of pool) actor.model.visible = false;
        run.foes.forEach((foe, i) => {
            const fall = foe.beaten ? Math.min(1, (run.time - (foe.defeatedAt ?? 0)) / 0.32) : 0;
            if (fall >= 1 || foe.x < left - 75 || foe.x > left + width + 75) return;
            const kind = Number(foe.fly);

            const close = Math.abs(run.x - foe.x) < 125 && Math.abs(run.h - foe.h) < 100;
            const direction = close ? Math.sign(run.x - foe.x) || 1 : foe.left ? -1 : 1;
            const dive = close && foe.fly ? Math.sin(run.time * 12) : 0;
            const index = used[kind]++;
            if (run.level > 1) {
                let actor = this.models.get(run.level, foe.fly, index);
                if (!actor) {
                    const key = run.level * 2 + kind;
                    let actors = this.regions.get(key);
                    if (!actors) this.regions.set(key, actors = []);
                    if (!actors[index]) {
                        actors[index] = guardian(run.level, foe.fly);
                        this.scene.add(actors[index].model);
                    }
                    actor = actors[index];
                }
                actor.model.visible = true;
                actor.model.position.set(foe.x-left,foe.h+Math.sin(fall*Math.PI)*55+dive*9,0);
                actor.model.rotation.set(0,direction*.60,direction*(fall*3+dive*.12));
                actor.model.scale.setScalar((1-fall)*(foe.fly ? .92 : 1));
                actor.pose(run.time+i*.3,close);
                return;
            }
            const { model, mixer, attack, walk } = this.pool[kind][index] ?? this.spawn(kind);
            model.visible = true;
            if (attack) {
                attack.setEffectiveWeight(close ? 1 : 0);
                walk.setEffectiveWeight(close ? 0 : 1);
            }
            model.scale.setScalar((foe.fly ? 106 : 95) * (1 - fall));
            model.position.set(foe.x - left, foe.h + Math.sin(fall * Math.PI) * 55 + dive * 9, 0);
            model.rotation.z = direction * (fall * 3 + dive * 0.18);
            model.rotation.y = direction * (foe.fly ? 0.38 : 0.65);
            mixer.setTime(run.time * (foe.fly ? 1.6 : 1) + i * 0.3);
        });
        this.view.visible = used.some(count => count > 0);
        return true;
    }

    destroy() {
        this.models.dispose();
        for (const pool of this.regions.values()) for (const actor of pool) actor.dispose();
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
