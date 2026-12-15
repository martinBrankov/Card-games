import type { AnimatedAnimal } from './WildModels';
import * as T from 'three';
import { Batch, type V } from './mesh';
import { height, type Animal } from './valley';

function wolf(body: Batch, head: Batch, tail: Batch, team: number) {
    const [ink, back, grey, cream] = [
        [0x202838, 0x495469, 0x9ca7b0, 0xfff6df],
        [0x452a24, 0x995336, 0xd99054, 0xffdca4],
        [0x151524, 0x302e49, 0x625e7b, 0xb6b0bd],
    ][team];
    body.coat(
        [
            [-0.86, 1.04, 0.02, 0.02],
            [-0.64, 1, 0.32, 0.49],
            [-0.39, 0.95, 0.39, 0.5],
            [0.04, 0.91, 0.32, 0.35],
            [0.38, 0.9, 0.29, 0.31],
            [0.67, 0.88, 0.34, 0.4],
            [0.86, 0.94, 0.18, 0.24],
            [0.92, 0.93, 0, 0],
        ],
        [ink, back, grey, grey, cream],
    );
    body.coat(
        [
            [-1, 1.4, 0.15, 0.23],
            [-0.78, 1.32, 0.32, 0.42],
            [-0.51, 1.17, 0.42, 0.42],
            [-0.1, 1.16, 0.22, 0.21],
            [0.16, 1.1, 0, 0],
        ],
        [back, grey, grey, cream, cream],
    );
    head.coat(
        [
            [-0.85, -0.045, 0.075, 0.075],
            [-0.68, -0.06, 0.14, 0.12],
            [-0.44, 0.02, 0.19, 0.19],
            [-0.27, 0.065, 0.285, 0.28],
            [-0.04, 0.055, 0.33, 0.31],
            [0.18, 0.015, 0.27, 0.25],
            [0.33, -0.04, 0.02, 0.03],
        ],
        [back, back, grey, cream, cream],
    );
    head.oval(0, 0, -0.8, 0.121, 0.092, 0.096, 0x171b26);
    head.rod([0, -0.135, -0.77], [0, -0.14, -0.4], 0.045, 0.085, ink);
    for (const s of [-1, 1]) {
        const tip: V = [s * 0.265, 0.62, -0.015],
            outer: V = [s * 0.33, 0.155, 0.04],
            inner: V = [s * 0.055, 0.23, 0.09],
            front: V = [s * 0.23, 0.17, -0.18];
        head.tri(outer, tip, inner, ink);
        head.tri(tip, outer, front, back);
        head.tri(tip, front, inner, grey);
        head.tri([s * 0.26, 0.53, -0.043], [s * 0.12, 0.25, -0.12], [s * 0.297, 0.23, -0.09], 0x5b4341);
        head.oval(s * 0.195, 0.093, -0.438, 0.067, 0.048, 0.045, ink);
        head.oval(s * 0.197, 0.095, -0.47, 0.038, 0.03, 0.021, 0xffb025);
        head.rod([s * 0.095, 0.19, -0.45], [s * 0.265, 0.19, -0.27], 0.029, 0.052, cream);
        for (let j = 0; j < 3; j++) {
            head.rod([s * 0.21, 0.07 - j * 0.06, -0.12], [s * (0.4 - j * 0.018), -0.015 - j * 0.112, 0.18], 0.115, 0, j ? cream : grey, 5);
            body.rod([s * 0.22, 1.4 - j * 0.115, -0.61], [s * (0.36 + j * 0.025), 1.41 - j * 0.21, -0.18 + j * 0.09], 0.16, 0, j === 2 ? cream : grey, 5);
        }
        body.oval(s * 0.235, 0.87, 0.53, 0.17, 0.37, 0.27, grey);
        body.oval(s * 0.24, 0.94, -0.48, 0.16, 0.37, 0.25, grey);
    }
    tail.coat(
        [
            [0, 0, 0.09, 0.09],
            [0.25, 0.04, 0.16, 0.16],
            [0.58, 0.025, 0.21, 0.205],
            [0.9, -0.05, 0.15, 0.16],
            [1.05, -0.12, 0.125, 0.1],
        ],
        [ink, back, grey, grey, cream],
    );
    tail.coat(
        [
            [1.04, -0.12, 0.128, 0.11],
            [1.29, -0.21, 0, 0],
        ],
        [cream],
    );
}
function deer(body: Batch, head: Batch, tail: Batch) {
    body.coat(
        [
            [-0.9, 1.23, 0.03, 0.07],
            [-0.64, 1.2, 0.36, 0.48],
            [-0.17, 1.19, 0.4, 0.42],
            [0.53, 1.23, 0.34, 0.37],
            [0.79, 1.25, 0.3, 0.39],
            [0.95, 1.27, 0, 0],
        ],
        [0x7b4031, 0xa8552a, 0xc57836, 0xe29d57, 0xffddb1],
    );
    body.rod([0, 1.23, -0.56], [0, 2.01, -1.03], 0.335, 0.178, 0xb66534);
    head.rod([0, 0.04, 0], [0, -0.14, -0.54], 0.215, 0.103, 0xb76a33);
    head.oval(0, -0.118, -0.53, 0.1, 0.085, 0.074, 0x281e1b);
    tail.rod([0, 0, 0], [0, -0.15, 0.22], 0.15, 0.055, 0xffead3);
    for (const s of [-1, 1]) {
        head.oval(s * 0.144, 0.06, -0.233, 0.042, 0.049, 0.043, 0x211920);
        head.rod([s * 0.09, 0.05, 0], [s * 0.45, 0.265, 0.085], 0.105, 0.036, 0xcb7839);
        const horn = 0x61422c;
        head.rod([s * 0.09, 0.1, -0.04], [s * 0.33, 0.45, 0.04], 0.052, 0.041, horn);
        head.rod([s * 0.33, 0.45, 0.04], [s * 0.56, 0.88, 0.21], 0.046, 0, horn);
        head.rod([s * 0.27, 0.37, 0.035], [s * 0.245, 0.71, -0.22], 0.036, 0, horn);
        head.rod([s * 0.418, 0.61, 0.09], [s * 0.49, 0.92, -0.081], 0.036, 0, horn);
        for (let j = 0; j < 6; j++) body.oval(s * 0.321, 1.34 + 0.076 * (j % 2), j * 0.11 - 0.04, 0.035, 0.037, 0.04, 0xffdfad, 4);
    }
}
/** An articulated quadruped. Feet swing in opposing pairs and tuck on the recovery stroke. */
export class Beast {
    root = new T.Group();
    private torso = new T.Group();
    private head = new T.Group();
    private tail = new T.Group();
    private legs: T.Group[] = [];
    private material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    constructor(a: Animal) {
        const stag = a.kind === 'stag',
            hare = a.kind === 'hare';
        const body = new Batch(),
            head = new Batch(),
            tail = new Batch();
        if (stag) deer(body, head, tail);
        else if (!hare) wolf(body, head, tail, a.team);
        else {
            body.oval(0, 0.29, 0, 0.22, 0.245, 0.37, 0xad8060);
            tail.oval(0, 0, 0, 0.115, 0.115, 0.12, 0xfff3e5);
            head.oval(0, 0, 0, 0.15, 0.16, 0.18, 0xc6956f);
            for (const s of [-1, 1]) {
                head.rod([s * 0.055, 0.08, 0], [s * 0.13, 0.47, 0.07], 0.058, 0.026, 0x926043);
                head.oval(s * 0.111, 0.035, -0.106, 0.033, 0.036, 0.03, 0x1d1922);
            }
        }
        this.root.add(this.torso);
        this.torso.add(this.head, this.tail);
        body.add(this.torso, this.material);
        head.add(this.head, this.material);
        tail.add(this.tail, this.material);
        this.head.position.set(0, hare ? 0.485 : stag ? 2 : 1.415, hare ? -0.28 : stag ? -1.03 : -0.93);
        this.tail.position.set(0, hare ? 0.31 : stag ? 1.41 : 1.02, hare ? 0.34 : 0.793);
        const length = hare ? 0.27 : stag ? 1.18 : 0.86;
        for (const side of [-1, 1])
            for (const rear of [false, true]) {
                const hip = new T.Group(),
                    knee = new T.Group(),
                    upper = new Batch(),
                    lower = new Batch();
                const r = hare ? 0.055 : stag ? 0.087 : 0.115,
                    bend = rear ? -0.16 : 0.055;
                const fur = hare ? 0xab7857 : stag ? 0xac5627 : a.team === 1 ? 0xc57941 : a.team === 2 ? 0x59566f : 0xb8bec3;
                hip.position.set(side * (hare ? 0.128 : 0.22), length, (rear ? 1 : -1) * (hare ? 0.21 : 0.51));
                knee.position.set(0, -length * 0.48, bend * length);
                upper.rod([0, 0.05, 0], [0, knee.position.y, knee.position.z], r * (rear ? 1.5 : 1.2), r * 0.75, fur);
                lower.rod([0, 0, 0], [0, -length * 0.23, -bend * 1.6 * length], r * 0.76, r * 0.57, fur);
                lower.rod([0, -length * 0.23, -bend * 1.6 * length], [0, -length * 0.46, -bend * length], r * 0.58, r * 0.5, stag ? 0x533023 : 0xe9dcc9);
                lower.oval(0, -length * 0.46, -bend * length - r * 0.51, r * 0.84, r * 0.64, r * 1.34, stag ? 0x281e1b : 0x44424a);
                upper.add(hip, this.material);
                lower.add(knee, this.material);
                hip.add(knee);
                this.torso.add(hip);
                this.legs.push(hip);
            }
    }
    pose(a: Animal, time: number, howl: number, actor?: AnimatedAnimal) {
        this.root.visible = !a.rest;
        if (a.rest) return;
        const { x, z, yaw, stride: t } = a,
            run = Math.min(1, a.speed / 5);
        const y = height(x, z),
            slope = height(x + Math.sin(yaw) * 0.5, z - Math.cos(yaw) * 0.5) - height(x - Math.sin(yaw) * 0.5, z + Math.cos(yaw) * 0.5);
        this.root.position.set(x, Math.max(y, -0.28), z);
        this.root.rotation.set(Math.atan(slope), -yaw, 0, 'YXZ');
        if (actor) {
            if (actor.model.parent !== this.root) {
                this.torso.visible = false;
                this.root.add(actor.model);
            }
            actor.pose(a, time, howl);
            return;
        }
        const bite = Math.max(0, a.bite - (a.team === 0 ? 0.3 : 1.1)) / 0.3;
        this.torso.position.y = 0.018 * Math.sin(time * 2.7) + run * Math.abs(Math.sin(t)) * (a.kind === 'hare' ? 0.29 : 0.105);
        this.torso.position.z = -0.42 * Math.sin(bite * Math.PI);
        this.head.rotation.set(
            0.036 * Math.sin(time * 2) + Math.min(0.92, Math.max(0, howl - 1) * 1.3) - bite * 0.48,
            0.18 * Math.sin(time * 1.47) * (1 - run),
            0,
        );
        this.tail.rotation.set(a.kind === 'wolf' ? 0.69 - run * 0.43 + 0.08 * Math.sin(time * 3) : 0, 0.23 * Math.sin(time * 3), 0);
        this.legs.forEach((leg, i) => {
            const phase = t + (i === 0 || i === 3 ? 0 : Math.PI);
            leg.rotation.x = run * 0.69 * Math.sin(phase);
            leg.children[1].rotation.x = run * Math.max(0, Math.cos(phase)) * (i % 2 ? 0.61 : -0.88);
        });
        this.material.emissive.setRGB(a.hurt * 1.7, a.hurt * 0.3, 0);
    }
}
