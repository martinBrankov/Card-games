import * as T from 'three';
import type { Matrix, Renderer } from 'pixi.js';
import { SharedThreePass } from './SharedThreePass';
import { LaurelTowers } from './LaurelTowers';
import { LaurelModels } from './LaurelModels';
import type { DefenseEnemyView, DefenseFieldConfig, DefensePoint, DefenseUnitView, FieldAttack } from './DefenseFieldTypes';

const { sin, cos, PI, atan2, hypot, max, min } = Math;
const { smoothstep, lerp } = T.MathUtils;
const tilt = 0.53; // camera elevation, radians
/** Reused every frame for each projectile (no allocation in the render loop). */
const UP = new T.Vector3(0, 1, 0);
const FLIGHT = new T.Vector3();
const FORMATION = [0, -0.58, 0.58, 0, -1.05, 1.05];
const depth = sin(tilt);
const slowBlue = new T.Color(0x54cfff);
const gold = 0xffc442,
    leather = 0x512d25,
    steel = 0xb9d1e4,
    ink = 0x291e2c,
    red = 0xc01824;
const geometry = () => ({
    box: new T.BoxGeometry(),
    round: new T.SphereGeometry(0.5, 10, 7),
    drum: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    flare: new T.CylinderGeometry(0.35, 0.5, 1, 10),
    tip: new T.ConeGeometry(0.5, 1, 8),
});
type Shape = keyof ReturnType<typeof geometry>;
type Action = FieldAttack['style'] | 'build';
function joint(parent: T.Object3D, x: number, y: number, z: number) {
    const node = new T.Object3D();
    node.position.set(x, y, z);
    parent.add(node);
    return node;
}

/** One articulated miniature per costume. Each pose is copied to the instance buffers before the next pose. */
class Miniature {
    readonly root = new T.Group();
    readonly hips = joint(this.root, 0, 0.34, 0);
    readonly torso = joint(this.hips, 0, 0, 0);
    readonly head = joint(this.torso, 0, 0.38, 0);
    readonly legs = [-1, 1].map((side) => joint(this.hips, side * 0.09, 0, 0));
    readonly knees = this.legs.map((thigh) => joint(thigh, 0, -0.145, 0));
    readonly ankles = this.knees.map((knee) => joint(knee, 0, -0.14, 0));
    readonly arms = [-1, 1].map((side) => joint(this.torso, side * 0.182, 0.24, 0));
    readonly elbows = this.arms.map((arm) => joint(arm, 0, -0.154, 0));
    readonly hand = joint(this.elbows[0], 0, -0.14, 0);
    readonly bow = joint(this.torso, 0.1, 0.25, 0.4);
    readonly shield = joint(this.elbows[1], 0.033, -0.17, 0.086);
    readonly cape = joint(this.torso, 0, 0.26, -0.135);
    readonly parts: { node: T.Object3D; shape: Shape; color: T.Color }[] = [];

    constructor(readonly kind: string) {
        const part = (
            parent: T.Object3D,
            shape: Shape,
            color: number,
            x: number,
            y: number,
            z: number,
            w: number,
            h: number,
            d: number,
            pitch = 0,
            roll = 0,
        ) => {
            const node = joint(parent, x, y, z);
            node.scale.set(w, h, d);
            node.rotation.set(pitch, 0, roll);
            this.parts.push({ node, shape, color: new T.Color(color) });
        };
        const builder = kind === 'builder',
            roman = kind === 'squad' || kind === 'legatus' || builder;
        const chief = kind === 'chief' || kind === 'druid',
            breaker = kind === 'breaker',
            scout = kind === 'scout';
        const skin = 0xf3a365,
            hair = roman ? leather : 0xb33e0f;
        const cloth = builder ? 0x157ab4 : roman ? red : breaker ? 0xe23316 : chief ? 0x712694 : scout ? 0x008468 : 0x204b84;
        const trim = builder ? 0xfca333 : gold;
        const coat = builder ? 0x844328 : scout ? 0x723423 : roman ? 0x798399 : chief ? gold : 0x394659;
        for (let i = 0; i < 2; i++) {
            const sign = i ? 1 : -1;
            const leg = this.legs[i],
                knee = this.knees[i];
            part(leg, 'drum', skin, 0, -0.08, 0, 0.111, 0.17, 0.115);
            part(knee, 'flare', leather, 0, -0.075, 0, 0.132, 0.18, 0.13);
            part(knee, 'drum', trim, 0, -0.036, 0, 0.128, 0.031, 0.129);
            part(this.ankles[i], 'round', 0x39212a, 0, -0.008, 0.035, 0.136, 0.105, 0.211);
            part(this.arms[i], 'drum', skin, 0, -0.086, 0, 0.12, 0.19, 0.12);
            part(this.arms[i], 'round', roman ? steel : 0xdfac68, 0, -0.017, 0, 0.18, 0.15, 0.202);
            part(this.elbows[i], 'drum', leather, 0, -0.061, 0, 0.118, 0.11, 0.123);
            part(this.elbows[i], 'drum', trim, 0, -0.108, 0, 0.123, 0.029, 0.128);
            part(this.elbows[i], 'round', skin, 0, -0.154, 0, 0.13, 0.124, 0.139);
            part(this.head, 'round', skin, sign * 0.19, 0.038, 0, 0.066, 0.093, 0.07);
            part(this.head, 'round', ink, sign * 0.079, 0.059, 0.164, 0.047, 0.063, 0.034);
            part(this.head, 'box', hair, sign * 0.083, 0.1, 0.158, 0.113, 0.035, 0.042, 0, sign * 0.23);
        }
        part(this.cape, 'flare', cloth, 0, -0.21, 0, 0.424, 0.421, 0.067);
        part(this.hips, 'flare', cloth, 0, 0.008, 0, 0.421, 0.187, 0.329);
        part(this.torso, 'round', coat, 0, 0.181, 0, 0.416, 0.36, 0.32);
        part(this.torso, 'drum', leather, 0, 0.073, 0, 0.379, 0.067, 0.313);
        part(this.torso, 'box', trim, 0, 0.073, 0.156, 0.092, 0.07, 0.024);
        part(this.torso, 'box', leather, 0, 0.2, 0.149, 0.061, 0.345, 0.027, 0, 0.88);
        part(this.torso, 'drum', trim, -0.081, 0.248, 0.16, 0.084, 0.032, 0.084, PI / 2);
        part(this.head, 'round', skin, 0, 0.052, 0, 0.411, 0.399, 0.362);
        part(this.head, 'round', 0xffab68, 0, 0.017, 0.185, 0.075, 0.084, 0.073);
        if (!roman) {
            part(this.head, 'round', hair, 0, -0.058, 0.083, 0.364, 0.229, 0.275);
            part(this.head, 'round', ink, 0, -0.045, 0.213, 0.099, 0.032, 0.025);
            part(this.head, 'round', hair, 0, 0.11, -0.086, 0.451, 0.377, 0.34);
            for (let i = -2; i <= 2; i++)
                part(this.head, 'round', i % 2 ? 0xe36717 : 0xf38124, i * 0.074, 0.214 - i * i * 0.015, 0.025, 0.133, 0.178, 0.243, -0.38, -i * 0.2);
        }
        if (!scout) {
            const helmet = chief ? gold : breaker ? 0x79222a : steel;
            part(this.head, 'round', helmet, 0, 0.173, -0.023, 0.478, 0.35, 0.439);
            part(this.head, 'drum', trim, 0, 0.135, -0.012, 0.481, 0.055, 0.467);
            if (roman && !builder) {
                part(this.head, 'round', 0x8c1025, 0, 0.319, -0.031, 0.116, 0.185, 0.482);
                part(this.head, 'round', 0xff2834, 0, 0.363, -0.031, 0.105, 0.168, 0.48);
            }
            if (!roman) for (const side of [-1, 1]) part(this.head, 'tip', 0xffebad, side * 0.218, 0.262, 0, 0.123, 0.236, 0.116, 0, -side * 0.67);
        } else part(this.head, 'drum', cloth, 0, 0.139, -0.018, 0.469, 0.06, 0.45);
        if (breaker || builder) {
            part(this.hand, 'drum', leather, 0, 0.155, 0, 0.051, 0.564, 0.051);
            part(this.hand, 'box', ink, 0, 0.384, 0, 0.161, 0.18, 0.307);
            part(this.hand, 'box', steel, 0, 0.384, 0.148, 0.178, 0.215, 0.069);
        } else {
            part(this.hand, 'box', trim, 0, 0.082, 0, 0.18, 0.051, 0.06);
            part(this.hand, 'box', steel, 0, 0.26, 0, 0.08, 0.36, 0.047);
            part(this.hand, 'tip', 0xfffce5, 0, 0.487, 0, 0.096, 0.115, 0.059);
            const shield = this.shield;
            shield.rotation.x = 1.03;
            if (roman) {
                for (const sign of [-1, 1]) {
                    part(this.bow, 'box', leather, 0, sign * 0.153, -0.077, 0.05, 0.355, 0.05, -sign * 0.51);
                    part(this.bow, 'box', gold, 0, sign * 0.296, -0.16, 0.064, 0.073, 0.068);
                    part(this.bow, 'box', 0xfff3b1, 0, sign * 0.15, -0.235, 0.016, 0.334, 0.016, sign * 0.46);
                }
            }
            shield.rotation.y = 0.35;
            for (const [diameter, z, color] of [
                [0.479, 0, ink],
                [0.452, 0.023, trim],
                [0.38, 0.04, cloth],
                [0.125, 0.078, gold],
            ]) {
                part(shield, 'drum', color, 0, 0, z, diameter, 0.047, diameter, PI / 2);
            }
            for (let i = 0; i < 4; i++)
                part(shield, 'box', gold, sin((i * PI) / 2) * 0.119, cos((i * PI) / 2) * 0.119, 0.064, 0.046, 0.104, 0.016, 0, (-i * PI) / 2);
        }
    }

    pose(stride: number, moving: number, time: number, action: Action | undefined, phase: number, hurt: number) {
        const step = sin(stride) * moving;
        const pull = smoothstep(phase, 0, 0.32) * (1 - smoothstep(phase, 0.32, 0.56));
        const swing = smoothstep(phase, 0.32, 0.56) * (1 - smoothstep(phase, 0.56, 1));
        const ranged = action === 'throw' || action === 'volley';
        // The pelvis is highest as the body passes over the planted foot.
        const reach = 0.48 * step;
        this.hips.position.y = 0.055 + 0.285 * cos(reach) + 0.004 * sin(time * 4) * (1 - moving);
        this.torso.rotation.set(0.1 * moving + swing * 0.29 - pull * 0.22 - hurt * 0.37, step * 0.154 + (swing - pull) * 0.69, hurt * 0.19);
        this.cape.rotation.x = 0.26 + moving * (0.53 + 0.2 * sin(stride * 2)) + swing * 0.5;
        this.head.rotation.y = -this.torso.rotation.y * 0.71;
        this.head.rotation.x = -0.08 + 0.052 * sin(stride * 2) * moving;
        for (let i = 0; i < 2; i++) {
            const side = i ? 1 : -1;
            // Only bend the advancing leg. The ankle counters the shin rotation
            // so the supporting sole stays flat while the other toe clears the road.
            const lift = max(0, -cos(stride) * side) * moving;
            const knee = 0.08 + 0.92 * lift * lift;
            const thigh = side * reach - knee * 0.5;
            this.legs[i].position.x = side * (0.092 - 0.014 * moving);
            this.legs[i].rotation.x = thigh;
            this.knees[i].rotation.x = knee;
            this.ankles[i].rotation.x = -thigh - knee + 0.12 * lift;
            this.arms[i].rotation.set(-side * step * (i ? 0.18 : 0.45) - 0.14, 0, side * 0.21);
            this.elbows[i].rotation.x = i ? -1.02 : -0.61;
        }
        this.arms[0].rotation.x -= pull * 2.35 + swing * 1.17;
        this.arms[0].rotation.z -= pull * 0.46;
        this.elbows[0].rotation.x += swing * 0.47;
        // Tilt the hammer outward so it clears the face at the top of a running stride.
        const tilt = this.kind === 'builder' || this.kind === 'breaker' ? 0.61 * (1 - pull - swing) : 0;
        this.hand.rotation.set(1.07 + pull * 1.18 + swing * 1.71, 0, tilt);
        this.bow.visible = action === 'volley' && phase < 0.9;
        this.shield.visible = !this.bow.visible;
        this.hand.visible = !this.bow.visible && !(ranged && phase > 0.34 && phase < 0.91);
        if (this.bow.visible) {
            this.arms[1].rotation.set(-1.5, 0, -0.13);
            this.elbows[1].rotation.x = -0.14;
            this.arms[0].rotation.set(-0.54 - 0.85 * swing, -0.51, -0.19);
            this.elbows[0].rotation.x = -1.87 + swing * 1.52;
            this.torso.rotation.set(0, -0.24, 0);
            this.head.rotation.y = 0.2;
        }
    }
}

interface Walker {
    kind: string;
    at: DefensePoint;
    goal: DefensePoint;
    yaw: number;
    heading: number;
    size: number;
    stride: number;
    moving: number;
    speed: number;
    count: number;
    work?: DefensePoint;
    slowed: boolean;
    attack?: Flight;
    hitAt?: number;
    fellAt?: number;
}
interface Flight extends FieldAttack {
    age: number;
    impact: number;
    start: number;
    end: number;
}
const contact = (style: Action) => style === 'melee' || style === 'smash';
const direction = (a: DefensePoint, b: DefensePoint) => atan2(b.x - a.x, (b.y - a.y) / depth);

/** Shared radial falloff, soft all the way to transparent at the footprint boundary. */
function groundShadow() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    const fade = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [stop, alpha] of [[0, 1], [0.35, 0.88], [0.62, 0.51], [0.86, 0.08], [1, 0]]) {
        fade.addColorStop(stop, `rgba(255,255,255,${alpha})`);
    }
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 96, 96);
    return new T.CanvasTexture(canvas);
}

/**
 * Transparent orthographic stage. The ground projection agrees with the illustrated board in map units.
 * It draws into Pixi's own WebGL2 framebuffer (`SharedThreePass`): no second context, no copy of a canvas
 * into a texture on every frame.
 */
export class DefenseActors {
    private readonly scene = new T.Scene();
    readonly towers: LaurelTowers;
    private readonly camera: T.OrthographicCamera;
    private readonly pass: SharedThreePass;
    private readonly costumes = new Map<string, Miniature>();
    private readonly walkers = new Map<string, Walker>();
    private readonly shots: Flight[] = [];
    private readonly batches = new Map<Shape, T.InstancedMesh>();
    private readonly material = new T.MeshStandardMaterial({ roughness: 0.79 });
    private readonly shade = new T.InstancedMesh(
        new T.PlaneGeometry(1, 1),
        new T.MeshBasicMaterial({ map: groundShadow(), color: 0x241309, transparent: true, opacity: 0.55, depthWrite: false }),
        160,
    );
    private readonly temp = new T.Object3D();
    private readonly tint = new T.Color();
    private time = 0;
    private camp?: Walker;

    private readonly models: LaurelModels;
    private pads: DefensePoint[];
    constructor(
        private config: DefenseFieldConfig,
        changed: () => void = () => {},
    ) {
        this.models = new LaurelModels(this.scene, changed, config.models);
        this.towers = new LaurelTowers(this.scene, config.models);
        this.pads = config.pads;
        const { width, height } = config.map;
        if (config.camp) {
            const at = { x: config.camp.x - 24, y: config.camp.y + 21 };
            this.camp = {
                at,
                goal: at,
                yaw: -0.15,
                heading: -0.15,
                size: config.unitSize,
                count: 3,
                kind: 'squad',
                stride: 0,
                moving: 0,
                speed: 0,
                slowed: false,
            };
        }
        this.camera = new T.OrthographicCamera(0, width, 0, -height, 1, 6000);
        this.camera.position.set(0, 3000 * depth, 3000 * cos(tilt));
        this.camera.lookAt(0, 0, 0);
        this.pass = new SharedThreePass(this.scene, this.camera);
        const sun = new T.DirectionalLight(0xffefd2, 2.45);
        sun.position.set(-4, 7, 3);
        const rim = new T.DirectionalLight(0xffdc92, 1.7);
        rim.position.set(3, 3, -6);
        this.scene.add(new T.HemisphereLight(0xfffaff, 0xe9aa9a, 1.68), sun, rim, this.shade);
        this.shade.frustumCulled = false;
        for (const [name, geo] of Object.entries(geometry())) {
            const batch = new T.InstancedMesh(geo, this.material, 4096);
            batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
            batch.frustumCulled = false;
            this.batches.set(name as Shape, batch);
            this.scene.add(batch);
        }
    }

    /** Reframe the projection on rotation. The simulation remains in its original coordinates. */
    resize(width: number, height: number, pads: DefensePoint[], camp: DefensePoint | null) {
        this.reset();
        this.pads = pads;
        if (this.camp && camp) this.camp.at = this.camp.goal = { x: camp.x - 24, y: camp.y + 21 };
        this.camera.right = width;
        this.camera.bottom = -height;
        this.camera.updateProjectionMatrix();
    }

    /**
     * Draw the stage between Pixi's batches. `transform` is the world transform of the stage's bottom-left
     * corner, `width` × `height` its size in map units. False: no shared WebGL2 pass (Canvas, WebGL 1, a lost
     * context or a render texture) – the caller shows its sprites instead.
     */
    render(pixi: Renderer, transform: Matrix, width: number, height: number): boolean {
        return this.pass.render(pixi, transform, width, height, 0);
    }

    sync(enemies: DefenseEnemyView[], units: DefenseUnitView[]) {
        const live = new Set<string>();
        const add = (key: string, view: DefenseEnemyView | DefenseUnitView, size: number, count: number) => {
            live.add(key);
            const { x, y, kind } = view;
            const yaw = 'working' in view ? -1.6 : 0;
            const actor: Walker = this.walkers.get(key) ?? {
                kind,
                goal: { x, y },
                at: { x, y },
                yaw,
                heading: yaw,
                size,
                stride: view.id * 2.17,
                moving: 0,
                speed: 0,
                count,
                slowed: false,
            };
            actor.goal = { x, y };
            actor.slowed = 'slowed' in view && view.slowed;
            actor.work = 'working' in view && view.working && view.pad !== undefined ? this.pads[view.pad] : undefined;
            actor.count = count;
            this.walkers.set(key, actor);
        };
        for (const e of enemies) add('e' + e.id, e, this.config.enemySize * (this.config.enemyScale[e.kind] ?? 1), 1);
        for (const u of units) {
            // Let the builder walk along the verge when following a squad on the same road.
            const offset = u.kind === 'builder' && !u.working && units.some((v) => v.kind === 'squad' && hypot(v.x - u.x, v.y - u.y) < 40);
            const view = offset ? { ...u, x: u.x + 19, y: u.y - 22 } : u;
            add('u' + u.id, view, u.kind === 'legatus' ? 60 : this.config.unitSize, u.soldiers ?? Math.ceil(u.ratio * (this.config.unitCrowd[u.kind] ?? 1)));
        }
        for (const [key, a] of this.walkers) if (!live.has(key) && a.fellAt === undefined) this.walkers.delete(key);
    }

    placeTower(pad: number, kind: string, size: number, taken: boolean) {
        const at = this.pads[pad];
        this.towers.place(pad, kind, at.x, at.y / depth, size, taken);
    }

    placeFacility(pad: number, kind?: string) {
        if (!kind || !this.towers.has(kind)) {
            this.towers.remove(pad);
            return false;
        }
        const at = this.pads[pad];
        // Turn village entrances toward the central path, keeping the whole footprint behind the wall.
        const yaw = at.x < this.camera.right / 2 ? 0.35 : -0.35;
        // Leave clearance between the painted wall and the bottom controls on shorter screens.
        const size = Math.min(136, (this.camera.top - this.camera.bottom) * 0.118);
        this.towers.place(pad, kind, at.x, (at.y + 12) / depth, size, false, yaw);
        return true;
    }

    attack(event: FieldAttack) {
        const a = this.walkers.get(event.source);
        const b = this.walkers.get(event.target);
        const impact = contact(event.style) ? 0.24 : a ? 0.36 : 0.25;
        const shot = { ...event, age: 0, impact, start: (a?.size ?? this.config.towerSize) * 0.65, end: (b?.size ?? this.config.towerSize) * 0.5 };
        this.shots.push(shot);
        if (event.style === 'volley' && a) {
            for (let i = 1; i < a.count; i++) {
                const dx = (FORMATION[i] ?? 0) * a.size;
                this.shots.push({ ...shot, from: { x: event.from.x + dx * cos(a.yaw), y: event.from.y - dx * sin(a.yaw) * depth }, age: -0.032 * i });
            }
        }
        if (a) a.attack = shot;
        if (b) b.hitAt = this.time + impact;
    }

    fall(key: string) {
        const a = this.walkers.get(key);
        if (a) a.fellAt = a.hitAt ?? this.time;
    }

    private put(shape: Shape, matrix: T.Matrix4, color: T.Color | number) {
        const batch = this.batches.get(shape)!;
        if (batch.count >= batch.instanceMatrix.count) return;
        batch.setMatrixAt(batch.count, matrix);
        batch.setColorAt(batch.count++, typeof color === 'number' ? this.tint.setHex(color) : color);
    }

    private actor(a: Walker, dt: number) {
        const { at, goal, size } = a;
        const k = 1 - Math.exp(-dt * 32);
        const dx = (goal.x - at.x) * k,
            dy = (goal.y - at.y) * k;
        const travel = hypot(dx, dy);
        if (travel > 0.03) a.heading = direction(at, goal);
        at.x += dx;
        at.y += dy;
        // Filter the 50 ms simulation ticks so the stance does not pulse between updates.
        const speed = travel / max(0.001, dt);
        a.speed = lerp(a.speed, speed, 1 - Math.exp(-dt * 7));
        const running = a.slowed ? 0 : smoothstep(a.speed, 60, 86);
        a.moving = lerp(a.moving, min(1, speed / 18), 1 - Math.exp(-dt * 14));
        // Drive both in-place Meshy clips from distance. Keep one phase across gait changes.
        a.stride += (travel * 2 * PI) / (size * lerp(0.88, 1.48, running));
        const action = a.attack;
        if (action && action.age >= 0.51) a.attack = undefined;
        const leaving = a.kind === 'breaker' && travel > 0.03 && a.attack?.style === 'smash';
        const facing = leaving ? undefined : a.attack?.to ?? a.work;
        if (leaving) {
            a.attack = undefined;
            a.yaw = a.heading;
        }
        const angle = (facing ? direction(at, facing) : a.heading) - a.yaw;
        a.yaw += atan2(sin(angle), cos(angle)) * (1 - Math.exp(-dt * (facing ? 23 : 14)));
        const age = this.time - (a.hitAt ?? Infinity);
        const hurt = age < 0 ? 0 : max(0, 1 - age * 4);
        const fall = smoothstep(this.time - (a.fellAt ?? Infinity), 0, 0.4);
        let rig = this.costumes.get(a.kind);
        if (!rig) this.costumes.set(a.kind, (rig = new Miniature(a.kind)));
        for (let i = 0; i < a.count; i++) {
            // The leader stays at the simulated point. Rear ranks turn with the column.
            const side = FORMATION[i] ?? 0;
            const back = i === 0 ? 0 : i <= 2 ? 0.59 : 1.19;
            const x = at.x + (side * cos(a.yaw) - back * sin(a.yaw)) * size;
            const z = at.y / depth - (side * sin(a.yaw) + back * cos(a.yaw)) * size;
            const s = size * (1 - smoothstep(fall, 0.65, 1));
            const root = rig.root;
            root.position.set(x, 0, z);
            this.towers.clearFootings(root.position, size);
            root.rotation.set(-fall * 1.48, a.yaw, 0, 'YXZ');
            root.scale.setScalar(s);
            const phase = a.work ? (this.time * 2.3) % 1 : min(1, (action?.age ?? 0) / 0.46);
            rig.pose(a.stride + i * 1.86, a.moving, this.time, a.work ? 'build' : action?.style, phase, hurt);
            root.updateMatrixWorld(true);
            const cycle = (a.stride + i * 1.86) / (2 * PI);
            const dressed = this.models.place(a.kind, rig, cycle, a.moving, running, !!(action || a.work), hurt, a.slowed);
            for (const part of rig.parts) {
                const parent = part.node.parent!;
                if (!parent.visible || (dressed && parent !== rig.hand && parent !== rig.shield && parent !== rig.bow)) continue;
                this.tint.copy(part.color);
                if (a.slowed) this.tint.lerp(slowBlue, 0.4);
                this.tint.r += hurt * 0.91;
                this.put(part.shape, part.node.matrixWorld, this.tint);
            }
            if (this.shade.count < this.shade.instanceMatrix.count) {
                this.temp.position.set(root.position.x + s * 0.055, 0, root.position.z + s * 0.025);
                this.temp.rotation.set(-PI / 2, 0, 0);
                this.temp.scale.set(s * 0.82, s * 0.59, 1);
                this.temp.updateMatrix();
                this.shade.setMatrixAt(this.shade.count++, this.temp.matrix);
            }
        }
    }

    private effect(f: Flight) {
        const { age, impact, style, from } = f;
        const to = this.walkers.get(f.target)?.at ?? f.to;
        const color = style === 'spell' ? (f.source.startsWith('e') ? 0xf570ff : 0x5deaff) : style === 'pulse' ? 0x45e6ff : style === 'throw' || style === 'hostile' ? 0xff4a21 : 0xffd035;
        const dx = to.x - from.x,
            dz = (to.y - from.y) / depth;
        const o = this.temp;
        if (age < impact) {
            const release = style === 'volley' || style === 'throw' ? 0.155 : 0;
            if (contact(style) || age < release) return;
            const p = (age - release) / (impact - release);
            const arc = 0.22 * hypot(dx, dz);
            const y = lerp(f.start, f.end, p) + arc * 4 * p * (1 - p);
            o.position.set(from.x + dx * p, y, from.y / depth + dz * p);
            const velocity = FLIGHT.set(dx, f.end - f.start + arc * 4 * (1 - 2 * p), dz).normalize();
            o.quaternion.setFromUnitVectors(UP, velocity);
            if (style === 'spell') {
                o.scale.setScalar(17);
                o.updateMatrix();
                this.put('round', o.matrix, color);
                return;
            }
            const length = style === 'throw' ? 29 : 23;
            o.scale.set(3, length, 3);
            o.updateMatrix();
            this.put('drum', o.matrix, ink);
            o.position.addScaledVector(velocity, length * 0.54);
            o.scale.set(7, 11, 7);
            o.updateMatrix();
            this.put('tip', o.matrix, color);
            o.position.addScaledVector(velocity, -length);
            o.scale.set(5, 9, 5);
            o.updateMatrix();
            this.put('flare', o.matrix, color);
        } else {
            const p = min(1, (age - impact) / 0.24);
            for (let i = 0; i < 8; i++) {
                const angle = (i * PI) / 4;
                const d = 5 + p * (i % 2 ? 13 : 20);
                o.position.set(to.x + sin(angle) * d, f.end + cos(angle) * d, to.y / depth + 5);
                o.rotation.set(0, 0, -angle);
                o.scale.set(4 * (1 - p), 11 * (1 - p), 4 * (1 - p));
                o.updateMatrix();
                this.put('tip', o.matrix, i % 2 ? color : 0xfff6bd);
            }
        }
    }

    /** Advance the animations by `seconds`; true while anything still moves. Drawing happens in `render`. */
    draw(seconds: number) {
        this.time += seconds;
        this.models.begin();
        this.shade.count = 0;
        this.towers.shadows((x, z, diameter) => {
            this.temp.position.set(x, 0, z);
            this.temp.rotation.set(-PI / 2, 0, 0);
            this.temp.scale.set(diameter * 1.53, diameter * 1.39, 1);
            this.temp.updateMatrix();
            this.shade.setMatrixAt(this.shade.count++, this.temp.matrix);
        });
        for (const m of this.batches.values()) m.count = 0;
        for (const f of this.shots) f.age += seconds;
        if (this.camp && !Array.from(this.walkers.values()).some((a) => a.kind === 'squad')) this.actor(this.camp, seconds);
        for (const [key, a] of this.walkers) {
            if (a.fellAt !== undefined && this.time > a.fellAt + 0.41) this.walkers.delete(key);
            else this.actor(a, seconds);
        }
        for (let i = this.shots.length - 1; i >= 0; i--) {
            const f = this.shots[i];
            if (f.age > f.impact + 0.24) this.shots.splice(i, 1);
            else this.effect(f);
        }
        this.shade.instanceMatrix.needsUpdate = true;
        for (const m of this.batches.values()) {
            if (m.count === 0) continue;
            m.instanceMatrix.addUpdateRange(0, m.count * 16);
            m.instanceMatrix.needsUpdate = true;
            if (m.instanceColor) {
                m.instanceColor.addUpdateRange(0, m.count * 3);
                m.instanceColor.needsUpdate = true;
            }
        }
        return this.walkers.size + this.shots.length > 0;
    }

    reset() {
        this.walkers.clear();
        this.shots.length = 0;
    }

    destroy() {
        this.reset();
        for (const m of [...this.batches.values(), this.shade]) {
            m.geometry.dispose();
            m.dispose();
        }
        this.towers.destroy();
        this.models.destroy();
        this.material.dispose();
        this.shade.material.map?.dispose();
        this.shade.material.dispose();
        // Last: the renderer frees the GL buffers of everything disposed above in Pixi's context.
        this.pass.destroy();
    }
}
