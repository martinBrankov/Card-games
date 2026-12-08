/**
 * The physics of „Камион с товар“ (pure): the road as ground, plank bridges as hanging chains of solid
 * links, a flatbed truck (a rigid frame whose bed, tailgate and cab wall are solid) on two driven wheels,
 * and crates on the bed (rigid squares: round corners rest on things, solid sides carry things). The
 * driver's throttle (−1…1) turns the wheels; a crate is lost when it falls off and is left behind.
 */
import type { Vec } from '../physics/vec';
import { Truss, addRigid, framePose, tilt, type TrussLink, type TrussNode, type Vehicle } from '../truss';
import type { Track } from './tracks';

/** The truck's frame (from its rear-bottom, facing right, y up = negative). */
export const FRAME: Vec[] = [
    { x: 0, y: 0 },
    { x: 72, y: 0 },
    { x: 72, y: -28 },
    { x: 54, y: -28 },
    { x: 54, y: -10 },
    { x: 0, y: -10 },
    { x: 0, y: -22 },
];
/** Indices in FRAME: the bed's floor, the tailgate, the cab's back wall. */
const BED: [number, number] = [5, 4];
const SOLID: [number, number][] = [BED, [5, 6], [4, 3]];
export const WHEELS = [{ x: 12, radius: 9 }, { x: 61, radius: 9 }];
export const CRATE = 13;
/** Wheels' centres this far below the frame's bottom. */
const DROP = 2;
const START_X = 40;
/** Forward and backward speed of the wheels' tread, px/s. */
export const SPEED = 170;
const BACK = 60;
/** How fast the truck speeds up and slows down, px/s² (gently: the crates stay on). */
const ACCEL = 150;
const DECEL = 260;
/** Extra push when (almost) standing, px/s². */
const STALL = 300;
/** The most the wheels can push or hold (slope + speeding up), px/s². */
const GRIP = 520;
/** A crate this far from the truck (or in the water, or below the road) is lost, px. */
const LOST = 110;
/** On its roof this long = crashed, s. */
const UPSIDE_S = 1.2;

export interface Cargo {
    truck: Vehicle;
    /** All the nodes of the truck's frame. */
    frame: TrussNode[];
    /** Each crate's corners (top-left, top-right, bottom-right, bottom-left). */
    crates: TrussNode[][];
    /** Every bridge's planks (links) and their nodes. */
    planks: TrussLink[];
}

/** The ground's height under x (the road line; gaps go down to their bottom). */
export function groundAt(track: Track, x: number): number {
    const g = track.ground;
    for (let i = 1; i < g.length; i++) if (x <= g[i].x) return g[i - 1].y + ((g[i].y - g[i - 1].y) * (x - g[i - 1].x)) / Math.max(1e-6, g[i].x - g[i - 1].x);
    return g[g.length - 1].y;
}

/** The world of a track: ground, bridges, the truck at the start with its crates. */
export function buildRoad(truss: Truss, track: Track): Cargo {
    truss.ground = track.ground.slice(1).map((b, i) => ({ a: track.ground[i], b }));
    const planks: TrussLink[] = [];
    for (const bridge of track.bridges) {
        const span = Math.hypot(bridge.to.x - bridge.from.x, bridge.to.y - bridge.from.y);
        const rest = (span * 1.03) / bridge.planks;
        let prev = truss.addNode({ ...bridge.from, fixed: true });
        for (let i = 1; i <= bridge.planks; i++) {
            const t = i / bridge.planks;
            const last = i === bridge.planks;
            const node = last ? truss.addNode({ ...bridge.to, fixed: true }) : truss.addNode({ x: bridge.from.x + (bridge.to.x - bridge.from.x) * t, y: bridge.from.y + (bridge.to.y - bridge.from.y) * t + Math.sin(Math.PI * t) * 8, mass: 0.8 });
            planks.push(truss.addLink(prev, node, { rest, solid: true, thickness: 6, tag: 'plank' }));
            prev = node;
        }
    }
    const ground = groundAt(track, START_X + 36);
    const bottom = ground - WHEELS[0].radius - DROP;
    const frame = addRigid(truss, { points: FRAME.map((p) => ({ x: START_X + p.x, y: bottom + p.y })), mass: 14, group: 1, solid: SOLID, tag: 'truck' });
    // the tailgate's and the cab's top edges hold the crates' sides (else a crate's side slides past the top)
    for (const i of [3, 6]) {
        frame.nodes[i].radius = 1.5;
        frame.nodes[i].mask = 2;
    }
    const wheels = WHEELS.map((w) => {
        const wheel = truss.addNode({ x: START_X + w.x, y: bottom + DROP, mass: 1.2, radius: w.radius, friction: 1, rolls: true, group: 1, tag: 'wheel' });
        for (const i of [0, 1, 2, 5]) truss.addLink(frame.nodes[i], wheel, { compliance: 0.0001, damper: 100, group: 1, tag: 'spring' });
        return wheel;
    });
    const truck: Vehicle = { spec: { length: 72, height: 28, wheelRadius: 9, axles: WHEELS.map((w) => w.x), drop: DROP, mass: 14, wheelMass: 1.2, spring: 0.0006 }, group: 1, body: [frame.nodes[0], frame.nodes[1], frame.nodes[2], frame.nodes[6]], wheels, links: frame.links };
    // the crates' corners just above the bed (half its thickness + their radius): no overlap at the start,
    // which the solver would turn into a kick
    const bed = bottom + FRAME[BED[0]].y - 1.5 - 1.5 - 0.3;
    const crates: TrussNode[][] = [];
    for (let i = 0; i < track.crates; i++) {
        // three on the bed, the rest on top of them (between two)
        const top = i >= 3;
        const x = START_X + 3.4 + (top ? (i - 3) * (CRATE + 3.4) + (CRATE + 3.4) / 2 : i * (CRATE + 3.4));
        const y = top ? bed - 2 * CRATE - 3.4 : bed - CRATE;
        const crate = addRigid(truss, {
            points: [{ x, y }, { x: x + CRATE, y }, { x: x + CRATE, y: y + CRATE }, { x, y: y + CRATE }],
            mass: 1,
            group: 2 + i,
            radius: 1.5,
            friction: 0.9,
            solid: [[0, 1], [1, 2], [2, 3], [3, 0]],
            // corners rest on the bed (1) and on other crates (2); the sides carry only crates – the wheels never touch them
            mask: 3,
            edgeMask: 2,
            tag: 'crate',
        });
        crates.push(crate.nodes);
    }
    return { truck, frame: frame.nodes, crates, planks };
}

export type RunResult = 'delivered' | 'crashed' | 'sank' | 'empty' | null;

/** Watches one drive: crates lost, the finish, a crash. */
export class CargoRun {
    readonly lost = new Set<number>();
    private upside = 0;
    private target = 0;
    /** Every node of the truck's frame (the engine pushes them all). */
    private readonly frame: TrussNode[];

    constructor(
        readonly cargo: Cargo,
        private readonly track: Track,
    ) {
        this.frame = cargo.frame;
    }

    get left(): number {
        return this.cargo.crates.length - this.lost.size;
    }

    /** The driver: −1 back, 0 brake, 1 forward. */
    throttle(value: number): void {
        this.target = value > 0 ? SPEED * value : value < 0 ? BACK * value : 0;
    }

    /** The truck's speed along its heading, px/s. */
    get speed(): number {
        const [rear, front] = this.cargo.truck.body;
        const dx = front.x - rear.x;
        const dy = front.y - rear.y;
        const l = Math.hypot(dx, dy) || 1;
        return (rear.vx * dx + rear.vy * dy) / l;
    }

    /**
     * The engine: while a wheel is on the ground, the truck's speed along its heading goes towards the
     * throttle's – gently (the crates stay on) – by pushing the whole truck (its frame and wheels; the wheels
     * themselves roll freely). In the air nothing changes.
     */
    private engine(dt: number): void {
        const truck = this.cargo.truck;
        // wheels on the ground (not against the side of a rock: that would throw the truck up)
        const touching = truck.wheels.filter((w) => w.touching && w.normal.y < -0.6);
        if (!touching.length) return;
        // the ground's direction under the wheels (forward), from their touches
        let tx = 0;
        let ty = 0;
        for (const w of touching) {
            tx += -w.normal.y;
            ty += w.normal.x;
        }
        const l = Math.hypot(tx, ty) || 1;
        tx /= l;
        ty /= l;
        const rear = truck.body[0];
        const v = rear.vx * tx + rear.vy * ty;
        const change = this.target - v;
        const speeding = this.target !== 0 && Math.sign(change) === Math.sign(this.target) && Math.abs(this.target) > Math.abs(v);
        // the wheels also hold it against the slope (what gravity does along the ground), within their grip
        const slope = 600 * ty;
        // speeding up it pushes harder the slower it goes (stuck against a log: full power)
        const push = speeding ? ACCEL + STALL * Math.max(0, 1 - Math.abs(v) / 40) : DECEL;
        const wanted = Math.sign(change) * Math.min(Math.abs(change), push * dt) - slope * dt;
        const step = Math.max(-GRIP * dt, Math.min(GRIP * dt, wanted));
        for (const node of [...this.frame, ...truck.wheels]) {
            node.vx += step * tx;
            node.vy += step * ty;
        }
    }

    /** The middle of a crate. */
    crateAt(i: number): Vec & { angle: number } {
        return framePose(this.cargo.crates[i], 3, 2);
    }

    truckPose(): { x: number; y: number; angle: number } {
        return framePose(this.cargo.truck.body, 0, 1);
    }

    /** After a frame: crates newly lost (their indices) and how the drive ended, if it did. */
    update(dt: number): { lost: number[]; result: RunResult } {
        this.engine(dt);
        const truck = this.truckPose();
        const lost: number[] = [];
        this.cargo.crates.forEach((_, i) => {
            if (this.lost.has(i)) return;
            const c = this.crateAt(i);
            const wet = this.track.water.some((w) => c.x > w.x0 && c.x < w.x1 && c.y > w.y);
            if (Math.hypot(c.x - truck.x, c.y - truck.y) > LOST || wet || c.y > groundAt(this.track, c.x) + 30) {
                this.lost.add(i);
                lost.push(i);
            }
        });
        const front = Math.max(...this.cargo.truck.body.map((n) => n.x));
        const sunk = this.track.water.some((w) => truck.x > w.x0 && truck.x < w.x1 && truck.y > w.y);
        this.upside = tilt(this.cargo.truck) > 1.7 ? this.upside + dt : 0;
        let result: RunResult = null;
        if (sunk) result = 'sank';
        else if (this.upside > UPSIDE_S) result = 'crashed';
        else if (this.left === 0) result = 'empty';
        else if (front > this.track.finish) result = 'delivered';
        return { lost, result };
    }
}

/** A new world for a track (the game's and the simulations'). */
export function newRoad(track: Track): { truss: Truss; run: CargoRun } {
    const truss = new Truss({ gravity: { x: 0, y: 600 }, substeps: 16 });
    const run = new CargoRun(buildRoad(truss, track), track);
    return { truss, run };
}
