import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sceneNeeds } from '../../elements/base/pending';
import versions from './assets.json';

const available: Record<string, string> = versions;
// Scale the longest useful dimension in world metres. Moving actors face -Z.
const span: Record<string, number> = {
    dragon: 6.65,
    acacia: 9,
    palm: 7,
    pine: 8,
    cactus: 3,
    dino: 4.48,
    shark: 3.86,
    island: 2.08,
    pirate: 5,
    kingdom: 2.31,
    jeep: 3.64,
    eagle: 4.9,
    city: 2.06,
    space: 4.5,
    west: 3.15,
    lion: 3.2,
    fort: 6.7,
    raptor: 4.2,
    fish: 1.55,
    jelly: 2.12,
    logs: 2.25,
    ore: 2.26,
    camp: 2.3,
    chest: 2.18,
    dock: 5.7,
    house: 4.82,
    raider: 2.06,
    gate: 8.2,
    nest: 3.84,
    guest: 2.01,
    ghoul: 2.04,
    station: 6.8,
    asteroid: 2.9,
    mustang: 2.89,
    corral: 4.42,
    gazelle: 2.18,
    lioness: 3.07,
    planet: 6.05,
    hill: 3,
    plot: 4.3,
};
const variants: Record<string, [string, number]> = {
    wyvern: ['dragon', 0xb28bff],
    rex: ['dino', 0xffad98],
    rival: ['lion', 0xf0856a],
    corsair: ['pirate', 0xea797d],
    keep: ['fort', 0xfdeac9],
    captured: ['fort', 0xffc149],
    shelter: ['house', 0x80fdea],
};
const floating = new Set(['dragon', 'shark', 'eagle', 'space', 'fish', 'jelly', 'planet', 'station', 'asteroid']);
const quadrupeds = new Set(['lion', 'west', 'lioness', 'gazelle', 'mustang']);
const walking = new Set(['island', 'kingdom', 'city', 'guest', 'ghoul', 'raider', 'raptor', 'dino', ...quadrupeds]);
const turns: Record<string, number> = { pirate: 3, jeep: 3, space: 3, fort: 0, chest: 0 };
const shift = new T.Vector3();

function disposeModel(group: T.Object3D) {
    group.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh)) return;
        mesh.geometry.dispose();
        for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose();
            mat.dispose();
        }
    });
}

// Bake the source transforms once, so every instance uses the same floor and pivot.
function prepare(scene: T.Group, id: string) {
    const group = new T.Group();
    scene.rotation.y += ((turns[id] ?? 2) * Math.PI) / 2;
    if (id === 'dragon') scene.scale.set(1.34, 1, 0.9);
    if (id === 'logs') scene.rotateZ(Math.PI / 2);
    if (id === 'gate') scene.scale.set(1.13, 0.68, 1);
    scene.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(scene, true);
    const size = bounds.getSize(new T.Vector3());
    const scale = span[id] / Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(scale) || scale <= 0) throw Error('Invalid model dimensions');
    bounds.getCenter(shift);
    if (!floating.has(id)) shift.y = bounds.min.y;
    if (id === 'pirate') shift.y += size.y * 0.054;
    scene.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh)) return;
        const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
        geo.translate(-shift.x, -shift.y, -shift.z);
        geo.scale(scale, scale, scale);
        const part = new T.Mesh(geo, mesh.material);
        part.castShadow = true;
        group.add(part);
    });
    if (!group.children.length) throw Error('Empty model');
    scene.traverse((mesh) => {
        if (mesh instanceof T.Mesh) mesh.geometry.dispose();
    });
    return group;
}

// Generated animals can stand diagonally across the origin. Estimate the midpoint
// of each pair of feet separately, so a paw straddling x=0 moves as one piece.
function footCentres(group: T.Group, size: T.Vector3, four: boolean) {
    const feet: number[][] = [[], []];
    group.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh)) return;
        const attr = mesh.geometry.getAttribute('position');
        for (let i = 0; i < attr.count; i++) {
            if (attr.getY(i) > size.y * 0.15) continue;
            feet[Number(four && attr.getZ(i) > 0)].push(attr.getX(i) / size.x);
        }
    });
    function midpoint(xs: number[]) {
        if (xs.length < 4) return 0;
        let left = -0.24,
            right = 0.24;
        for (let j = 0; j < 7; j++) {
            let a = 0,
                b = 0,
                n = 0;
            for (const x of xs) {
                if (x < (left + right) * 0.5) {
                    a += x;
                    n++;
                } else b += x;
            }
            if (!n || n === xs.length) return 0;
            left = a / n;
            right = b / (xs.length - n);
        }
        return (left + right) * 0.5;
    }
    return new T.Vector2(midpoint(feet[0]), midpoint(four ? feet[1] : feet[0]));
}

// Animate neutral, unrigged meshes using weights in normalized model space.
// Static props share geometry. Each moving actor has independent deformation uniforms.
function motion(group: T.Group, id: string, tint: number) {
    const box = new T.Box3().setFromObject(group, true),
        size = box.getSize(new T.Vector3());
    const phase = { value: 0 },
        stride = { value: 0 };
    const centres = walking.has(id) ? footCentres(group, size, quadrupeds.has(id)) : new T.Vector2();
    let transform = '';
    if (id === 'dragon' || id === 'eagle')
        transform = `
 float wing=smoothstep(.15,.55,abs(unit.x)*2.);
 float angle=(-.39+.38*sin(phase*4.8))*wing;
 float side=sign(transformed.x);
 float reach=abs(transformed.x)-extent.x*.09;
 transformed.x=side*(extent.x*.09+reach*cos(angle)-transformed.y*sin(angle));
 transformed.y=reach*sin(angle)+transformed.y*cos(angle);
 `;
    if (id === 'shark' || id === 'fish')
        transform = `
 float bend=smoothstep(-.17,.48,unit.z);
 transformed.x+=sin(phase*5.7-unit.z*3.)*extent.z*.102*bend;
 `;
    if (walking.has(id))
        transform = `
 float weight=1.-smoothstep(.07,${quadrupeds.has(id) ? '.38' : '.44'},unit.y);
 float middle=mix(centres.x,centres.y,smoothstep(-.08,.08,unit.z));
 float leg=(2.*smoothstep(middle-.058,middle+.058,unit.x)-1.)*${quadrupeds.has(id) ? '(2.*smoothstep(-.06,.06,unit.z)-1.)' : '1.'};
 transformed.z+=extent.y*.117*weight*leg*sin(stride);
 transformed.y+=extent.y*.055*weight*max(0.,leg*sin(stride*2.));
 `;
    if (transform || tint !== 0xffffff)
        group.traverse((mesh) => {
            if (!(mesh instanceof T.Mesh)) return;
            const customize = (source: T.MeshStandardMaterial) => {
                const mat = source.clone();
                mat.color.multiply(new T.Color(tint));
                if (transform) {
                    mat.customProgramCacheKey = () => id;
                    mat.onBeforeCompile = (shader) => {
                        Object.assign(shader.uniforms, { phase, stride, centres: { value: centres }, extent: { value: size } });
                        shader.vertexShader =
                            'uniform vec2 centres; uniform float phase; uniform float stride; uniform vec3 extent;\n' +
                            shader.vertexShader.replace(
                                '#include <begin_vertex>',
                                '#include <begin_vertex>\nvec3 unit=position/extent;\n' + transform,
                            );
                    };
                }
                return mat;
            };
            mesh.material = Array.isArray(mesh.material) ? mesh.material.map(customize) : customize(mesh.material);
        });
    return (time: number, walk: number) => {
        phase.value = time;
        stride.value = walk;
    };
}

export class AdventureModels {
    private loader = new GLTFLoader();
    private pending = new Set<string>();
    private sources = new Map<string, T.Group>();
    private animation = new Map<T.Group, (t: number, walk: number) => void>();
    private dead = false;
    /** @param folder the adventures pack's address (`host.packUrl`); '' = no models, the drawn shapes stay */
    constructor(private invalidate: () => void, readonly folder = '') {}

    /** The pack's pictures (horizons, ground, icons). */
    get art(): string {
        return this.folder + 'art/';
    }
    attach(holder: T.Group, kind: string) {
        const [id, tint] = variants[kind] ?? [kind, 0xffffff];
        if (!Object.hasOwn(available, id) || this.animation.has(holder)) return;
        const source = this.sources.get(id);
        if (source) {
            const copy = source.clone();
            this.animation.set(holder, motion(copy, id, tint));
            for (const mesh of holder.children) mesh.visible = false;
            holder.add(copy);
            return;
        }
        this.request(id);
    }
    /** Landscape batches use the same normalized source and cache as the actors. */
    scenery(id: string) {
        this.request(id);
        return this.sources.get(id);
    }
    private request(id: string) {
        if (this.pending.has(id)) return;
        this.pending.add(id);
        if (!this.folder) return;
        const url = this.folder + id + '.glb?v=' + available[id];
        sceneNeeds(this.loader
            .loadAsync(url)
            .then(({ scene }) => {
                if (this.dead) {
                    disposeModel(scene);
                    return;
                }
                try {
                    this.sources.set(id, prepare(scene, id));
                } catch (error) {
                    disposeModel(scene);
                    throw error;
                }
                this.invalidate();
            })
            .catch(() => {
                if (!this.dead) console.warn('Using built-in model for ' + id);
            }));
    }
    animate(holder: T.Group, t: number, walk: number) {
        this.animation.get(holder)?.(t, walk);
    }
    destroy() {
        this.dead = true;
        this.animation.clear();
        for (const scene of this.sources.values()) disposeModel(scene);
        this.sources.clear();
    }
}
