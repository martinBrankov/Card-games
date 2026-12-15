import * as T from 'three';
import type { SprintState } from './SprintView';

const { smoothstep, lerp } = T.MathUtils;
const pivots = [
    [0, 0, 0], // body
    [0, 0.96, -0.42], // neck
    [0, 0.8, 0.47], // tail
    [-0.24, 0.68, -0.42],
    [0.24, 0.68, -0.42],
    [-0.27, 0.71, 0.44],
    [0.27, 0.71, 0.44],
];

/** Skeleton fitted to the reviewed Meshy fox, with the origin between the four paws. */
export class SprintFox {
    readonly root = new T.Group();
    private readonly bones = pivots.map(([x, y, z]) => {
        const bone = new T.Bone();
        bone.position.set(x, y, z);
        return bone;
    });

    constructor(meshes: T.Mesh[]) {
        const [body, ...joints] = this.bones;
        body.add(...joints);
        this.root.add(body);
        const skeleton = new T.Skeleton(this.bones);
        this.root.updateMatrixWorld(true);
        skeleton.calculateInverses();
        for (const { geometry, material } of meshes) {
            geometry.translate(0.003, 0, 0.238);
            this.bindWeights(geometry);
            const skin = new T.SkinnedMesh(geometry, material);
            skin.frustumCulled = false;
            skin.bind(skeleton, new T.Matrix4());
            this.root.add(skin);
        }
        this.root.visible = false;
    }

    /** Blend into the trunk at the shoulders, hips, base of the brush and neck. */
    private bindWeights(geometry: T.BufferGeometry) {
        const p = geometry.getAttribute('position');
        const joints = new Uint16Array(p.count * 4);
        const weights = new Float32Array(p.count * 4);
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            const head = smoothstep(y, 0.79, 1.14) * (1 - smoothstep(z, -0.35, 0.04));
            const tail = smoothstep(z, 0.54, 0.91) * smoothstep(y, 0.54, 0.8);
            const leg = (1 - smoothstep(y, 0.4, 0.82)) * smoothstep(Math.abs(z), 0.14, 0.34);
            const foot = 3 + Number(x > 0) + 2 * Number(z > 0);
            const trunk = Math.max(0, 1 - head - tail - leg);
            joints.set([0, 1, 2, foot], i * 4);
            weights.set([trunk, head, tail, leg], i * 4);
        }
        geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
        geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    }

    draw(rig: T.Object3D, s: SprintState, t: number, slide: number) {
        const [body, head, tail] = this.bones;
        const stride = s.distance * 1.95;
        const ready = s.phase === 'ready';
        const airborne = s.y > 0;
        const idle = ready || s.phase === 'over';
        const run = !idle && !airborne;
        const turn = 1 - smoothstep(s.time, 0, 0.34);
        this.root.visible = true;
        this.root.position.copy(rig.position);
        this.root.quaternion.copy(rig.quaternion);
        this.root.rotateY(0.46 * turn);
        if (ready) this.root.position.x -= 0.15;
        this.root.scale.copy(rig.scale);
        if (ready) this.root.scale.multiplyScalar(1.09);
        this.root.position.y += run ? 0.075 * (1 - slide) : 0;
        body.position.y = -0.27 * slide;
        body.rotation.x = run ? 0.049 * Math.sin(stride * 2) * (1 - slide) : 0;
        head.rotation.y = -0.24 * turn + (idle ? 0.12 * Math.sin(t * 1.8) : 0.24 * (s.lane - s.x));
        head.rotation.x = (idle ? 0.16 + 0.043 * Math.sin(t * 3) : 0.04 * Math.sin(stride)) - 0.56 * slide;
        head.position.y = 0.96 - 0.46 * slide;
        head.position.z = -0.42 - 0.26 * slide;
        tail.rotation.x = lerp(idle ? 0 : 0.48 + 0.13 * Math.sin(stride * 2), 0.89, slide);
        tail.rotation.y = lerp(idle ? 0.61 + 0.17 * Math.sin(t * 3) : 0.36 * Math.sin(stride), 0.23, slide);
        for (let i = 3; i < 7; i++) {
            const end = i < 5 ? 1 : -1;
            const side = i % 2 ? -1 : 1;
            const step = ready ? 0.47 * end * side + 0.045 * Math.sin(t * 3) : run ? end * 0.91 * Math.sin(stride + side * 0.48) : airborne ? end * 1.02 : 0;
            const joint = this.bones[i];
            joint.rotation.x = lerp(step, end * 1.23, slide);
            joint.rotation.z = side * 0.26 * slide;
        }
    }
}
