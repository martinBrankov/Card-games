/**
 * A small structure simulation for the building games (Мостостроител, Земетресение, Рампа, Камион с товар) –
 * written here, no library.
 *
 * A structure is **nodes** (points with mass) joined by **links** (beams, ropes, a truck's frame). It is solved
 * with extended position-based dynamics (XPBD) in small steps: every fixed step (`hz` a second) is cut into
 * `substeps`; each substep moves the nodes by their speed and gravity, pulls every link back to its length
 * once (a stiff link at once, a soft one – its `compliance` – part of the way), pushes round nodes (wheels,
 * a crate's corners) out of the ground and out of `solid` links (a road deck, a truck's bed), with friction,
 * and takes the speed from how far each node really went. Many small steps keep stiff, heavy structures
 * stable without iterations.
 *
 * What each link carries comes out of the solve: `force` (+ pulls, − pushes) and `stress` (force / what the
 * link can take, ≥ 1 = too much). The game breaks overloaded links (`detach`): the beam is torn off one of
 * its nodes and hangs or falls. A wheel's `motor` turns it (the speed its tread wants along the ground,
 * px/s), held back only by friction; `null` = it rolls freely.
 *
 * Deterministic: the same steps give the same result. Units: the game's pixels, seconds, y down.
 */
import { type Vec } from '../physics/vec';

export interface NodeOptions {
    x: number;
    y: number;
    vx?: number;
    vy?: number;
    /** Mass (default 1); ignored when fixed. */
    mass?: number;
    /** Never moves by itself (an anchor in the rock; the game may move it). */
    fixed?: boolean;
    /** A round node (wheel, corner) of this radius touches the ground and solid links; 0 = passes through. */
    radius?: number;
    /** Friction with what it touches (default 0.8). */
    friction?: number;
    /** A wheel: it rolls along what it touches (no friction unless its motor drives or brakes). */
    rolls?: boolean;
    /** Nodes and links of the same non-zero group never touch (a truck and its own bed). */
    group?: number;
    /** A round node touches only solid links sharing a bit of this (default 1; the ground always). */
    mask?: number;
    /** Exponential slow-down per second (default the truss's). */
    damping?: number;
    tag?: string;
}

/** A point of a structure. */
export class TrussNode {
    readonly id: number;
    x: number;
    y: number;
    /** Where it was at the start of the substep. */
    px: number;
    py: number;
    vx: number;
    vy: number;
    mass: number;
    invMass: number;
    fixed: boolean;
    radius: number;
    friction: number;
    rolls: boolean;
    group: number;
    mask: number;
    damping: number | null;
    tag: string;
    data: unknown = null;
    /** Wheels: the tread's wanted speed along the ground, px/s (+ = forward: to the right on level ground); null = free. */
    motor: number | null = null;
    /** Wheels: how far the wheel has turned (for drawing), rad; and how fast it turns now, rad/s. */
    angle = 0;
    spin = 0;
    /** Touching the ground or a solid link in the last substep; the normal of that touch. */
    touching = false;
    normal: Vec = { x: 0, y: -1 };

    constructor(id: number, o: NodeOptions) {
        this.id = id;
        this.x = o.x;
        this.y = o.y;
        this.px = o.x;
        this.py = o.y;
        this.vx = o.vx ?? 0;
        this.vy = o.vy ?? 0;
        this.fixed = o.fixed ?? false;
        this.mass = o.mass ?? 1;
        this.invMass = this.fixed || this.mass <= 0 ? 0 : 1 / this.mass;
        this.radius = o.radius ?? 0;
        this.friction = o.friction ?? 0.8;
        this.rolls = o.rolls ?? false;
        this.group = o.group ?? 0;
        this.mask = o.mask ?? 1;
        this.damping = o.damping ?? null;
        this.tag = o.tag ?? '';
    }

    /** A new mass (a beam torn off takes its share with it). */
    setMass(mass: number): void {
        this.mass = mass;
        this.invMass = this.fixed || mass <= 0 ? 0 : 1 / mass;
    }

    get speed(): number {
        return Math.hypot(this.vx, this.vy);
    }
}

export interface LinkOptions {
    /** Length at rest (default: the distance now). */
    rest?: number;
    /** Softness: px per unit of force (0 = rigid). */
    compliance?: number;
    /** A soft link's damper (springs of a vehicle settle instead of bouncing): s. */
    damper?: number;
    /** The pull it takes before it breaks (Infinity = never). */
    strength?: number;
    /** The push it takes before it buckles (default = strength). */
    crush?: number;
    /** A rope / cable: pulls, never pushes (slack when shorter). */
    cable?: boolean;
    /** Round nodes of other groups touch it (a road deck, a truck's bed). */
    solid?: boolean;
    /** How thick it is for touching, px. */
    thickness?: number;
    group?: number;
    /** Touched only by round nodes sharing a bit of this (default 1). */
    mask?: number;
    /** Friction with round nodes on it (default 0.9). */
    friction?: number;
    tag?: string;
}

/** A link between two nodes (a beam, a rope, a bar of a frame). */
export class TrussLink {
    readonly id: number;
    a: TrussNode;
    b: TrussNode;
    rest: number;
    compliance: number;
    damper: number;
    strength: number;
    crush: number;
    cable: boolean;
    solid: boolean;
    thickness: number;
    group: number;
    mask: number;
    friction: number;
    tag: string;
    data: unknown = null;
    /** What it carried in the last step (mean of its substeps): + pulls, − pushes. */
    force = 0;
    /** force / strength (pull) or −force / crush (push): 1 = at its limit. */
    stress = 0;
    broken = false;
    private sum = 0;

    constructor(id: number, a: TrussNode, b: TrussNode, o: LinkOptions) {
        this.id = id;
        this.a = a;
        this.b = b;
        this.rest = o.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
        this.compliance = o.compliance ?? 0;
        this.damper = o.damper ?? 0;
        this.strength = o.strength ?? Infinity;
        this.crush = o.crush ?? this.strength;
        this.cable = o.cable ?? false;
        this.solid = o.solid ?? false;
        this.thickness = o.thickness ?? 4;
        this.group = o.group ?? 0;
        this.mask = o.mask ?? 1;
        this.friction = o.friction ?? 0.9;
        this.tag = o.tag ?? '';
    }

    get length(): number {
        return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y);
    }

    /** The middle and the direction (for drawing). */
    get pose(): { x: number; y: number; angle: number } {
        return { x: (this.a.x + this.b.x) / 2, y: (this.a.y + this.b.y) / 2, angle: Math.atan2(this.b.y - this.a.y, this.b.x - this.a.x) };
    }

    /** @internal */ addForce(f: number): void {
        this.sum += f;
    }

    /** @internal */ settle(substeps: number): void {
        this.force = this.sum / substeps;
        this.sum = 0;
        this.stress = this.force >= 0 ? this.force / this.strength : -this.force / this.crush;
    }
}

/** A piece of fixed ground (an edge of the rock, the road before the bridge). */
export interface Segment {
    a: Vec;
    b: Vec;
    friction?: number;
}

export interface TrussOptions {
    gravity?: Vec;
    /** Fixed steps per second (default 60). */
    hz?: number;
    /** Substeps per step (default 20). */
    substeps?: number;
    /** Exponential slow-down of every node per second (default 0.2). */
    damping?: number;
}

/** What happened in the steps just run. */
export interface TrussEvents {
    /** Links that carried more than they can (the game decides whether they break). */
    overloaded: TrussLink[];
    /** Round nodes that landed hard (speed into the surface, px/s). */
    landed: { node: TrussNode; speed: number }[];
}

/** A frame longer than this many steps is cut short (a slow frame does not snowball). */
const MAX_STEPS = 6;
/** A wheel rolling freely loses this share of its speed along the ground per second. */
const ROLLING = 0.05;
/** A motor grips only where the ground's normal points up at least this much (cos of the steepest slope: 60°). */
const CLIMB = 0.5;
/** A landing faster than this is reported, px/s. */
const LANDING = 120;

export class Truss {
    readonly nodes: TrussNode[] = [];
    readonly links: TrussLink[] = [];
    ground: Segment[] = [];
    gravity: Vec;
    readonly hz: number;
    readonly substeps: number;
    damping: number;
    /** Seconds simulated so far. */
    time = 0;
    /** Called at the start of every substep (`h` its length, `time` the clock): the game moves fixed nodes (a quake) here. */
    beforeSubstep: ((h: number, time: number) => void) | null = null;
    /** Extra speed for a free node in one substep (wind): change `vx` / `vy`. */
    forces: ((node: TrussNode, h: number) => void) | null = null;
    private nextId = 1;
    private accumulator = 0;

    constructor(options: TrussOptions = {}) {
        this.gravity = options.gravity ?? { x: 0, y: 600 };
        this.hz = options.hz ?? 60;
        this.substeps = options.substeps ?? 20;
        this.damping = options.damping ?? 0.2;
    }

    addNode(o: NodeOptions): TrussNode {
        const node = new TrussNode(this.nextId++, o);
        this.nodes.push(node);
        return node;
    }

    addLink(a: TrussNode, b: TrussNode, o: LinkOptions = {}): TrussLink {
        const link = new TrussLink(this.nextId++, a, b, o);
        this.links.push(link);
        return link;
    }

    /** Links that hold a node (not broken). */
    linksOf(node: TrussNode): TrussLink[] {
        return this.links.filter((l) => !l.broken && (l.a === node || l.b === node));
    }

    /**
     * Tears a link off one of its nodes (the one holding more other links – the beam stays with the lighter
     * side and hangs from it): that end gets a new node of its own, with the link's share of the mass, so the
     * beam swings or falls. It no longer carries anything (`broken`).
     */
    detach(link: TrussLink, share = 0): TrussNode {
        const count = (n: TrussNode) => this.linksOf(n).length;
        const end: 'a' | 'b' = link.a.fixed ? 'a' : link.b.fixed ? 'b' : count(link.a) >= count(link.b) ? 'a' : 'b';
        const old = link[end];
        const mass = share > 0 ? share : old.fixed ? 0.5 : Math.min(old.mass / 2, 0.5);
        if (!old.fixed) old.setMass(Math.max(0.05, old.mass - mass));
        const loose = this.addNode({ x: old.x, y: old.y, vx: old.vx, vy: old.vy, mass, group: link.group, tag: 'loose' });
        link[end] = loose;
        link.broken = true;
        link.force = 0;
        link.stress = 0;
        link.solid = false;
        return loose;
    }

    clear(): void {
        this.nodes.length = 0;
        this.links.length = 0;
        this.ground = [];
        this.accumulator = 0;
        this.time = 0;
    }

    /** Runs `dt` seconds of the game in fixed steps. */
    step(dt: number): TrussEvents {
        const events: TrussEvents = { overloaded: [], landed: [] };
        const h = 1 / this.hz;
        this.accumulator = Math.min(this.accumulator + dt, h * MAX_STEPS);
        while (this.accumulator >= h) {
            this.accumulator -= h;
            this.fixedStep(h, events);
        }
        return events;
    }

    /** Exactly `count` fixed steps (simulations, tests). */
    run(count: number): TrussEvents {
        const events: TrussEvents = { overloaded: [], landed: [] };
        for (let i = 0; i < count; i++) this.fixedStep(1 / this.hz, events);
        return events;
    }

    /** Whether every free node moves slower than `speed`. */
    resting(speed = 4): boolean {
        return this.nodes.every((n) => n.invMass === 0 || n.speed < speed);
    }

    // ---------------------------------------------------------------- one step

    private fixedStep(step: number, events: TrussEvents): void {
        const n = this.substeps;
        const h = step / n;
        // a broken link still holds its beam together (it hangs or falls in one piece); it just carries nothing
        const live = this.links;
        const round = this.nodes.filter((node) => node.radius > 0 && node.invMass > 0);
        const solid = live.filter((l) => l.solid && !l.broken);
        for (const node of round) node.touching = false;
        for (let s = 0; s < n; s++) {
            this.time += h;
            this.beforeSubstep?.(h, this.time);
            this.predict(h);
            for (const link of live) this.solveLink(link, h);
            for (const node of round) this.collide(node, solid, h, events);
            this.velocities(h);
        }
        for (const link of live) {
            link.settle(n);
            if (!link.broken && link.stress > 1) events.overloaded.push(link);
        }
    }

    private predict(h: number): void {
        for (const node of this.nodes) {
            if (node.invMass === 0) {
                // a fixed node the game moved: its speed is how far it went
                node.vx = (node.x - node.px) / h;
                node.vy = (node.y - node.py) / h;
                node.px = node.x;
                node.py = node.y;
                continue;
            }
            node.vx += this.gravity.x * h;
            node.vy += this.gravity.y * h;
            this.forces?.(node, h);
            const k = 1 / (1 + h * (node.damping ?? this.damping));
            node.vx *= k;
            node.vy *= k;
            node.px = node.x;
            node.py = node.y;
            node.x += node.vx * h;
            node.y += node.vy * h;
        }
    }

    private solveLink(link: TrussLink, h: number): void {
        const { a, b } = link;
        const w = a.invMass + b.invMass;
        if (w === 0) return;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const length = Math.hypot(dx, dy);
        if (length < 1e-9) return;
        const c = length - link.rest;
        if (link.cable && c <= 0) return;
        const alpha = link.compliance / (h * h);
        const nx = dx / length;
        const ny = dy / length;
        // XPBD with damping (Macklin): γ slows the link's stretching speed down
        const gamma = (link.compliance * link.damper) / h;
        const moving = gamma ? nx * (a.x - a.px - (b.x - b.px)) + ny * (a.y - a.py - (b.y - b.py)) : 0;
        const lambda = (-c - gamma * moving) / ((1 + gamma) * w + alpha);
        a.x += a.invMass * lambda * nx;
        a.y += a.invMass * lambda * ny;
        b.x -= b.invMass * lambda * nx;
        b.y -= b.invMass * lambda * ny;
        // the force that held it: + when it was stretched (pulls)
        if (!link.broken) link.addForce(-lambda / (h * h));
    }

    /** A round node against the ground and the solid links of other groups: pushed out, friction, the motor. */
    private collide(node: TrussNode, solid: TrussLink[], h: number, events: TrussEvents): void {
        for (const seg of this.ground) this.touch(node, seg.a, seg.b, null, null, 0, seg.friction ?? 0.9, h, events);
        for (const link of solid) {
            if ((link.group && link.group === node.group) || !(link.mask & node.mask)) continue;
            if (link.a === node || link.b === node) continue;
            this.touch(node, link.a, link.b, link.a, link.b, link.thickness / 2, link.friction, h, events);
        }
    }

    /**
     * One touch of a round node with a segment from `p` to `q` (`na` / `nb` = the nodes at its ends when it is a
     * link, which then move too, by their share). Positions only: the speed follows at the end of the substep.
     */
    private touch(node: TrussNode, p: Vec, q: Vec, na: TrussNode | null, nb: TrussNode | null, half: number, friction: number, h: number, events: TrussEvents): void {
        const ex = q.x - p.x;
        const ey = q.y - p.y;
        const ll = ex * ex + ey * ey;
        if (ll < 1e-9) return;
        const r = node.radius + half;
        // quick reject: outside the segment's box grown by r
        if (node.x < Math.min(p.x, q.x) - r || node.x > Math.max(p.x, q.x) + r || node.y < Math.min(p.y, q.y) - r || node.y > Math.max(p.y, q.y) + r) return;
        const t = Math.max(0, Math.min(1, ((node.x - p.x) * ex + (node.y - p.y) * ey) / ll));
        const cx = p.x + ex * t;
        const cy = p.y + ey * t;
        let dx = node.x - cx;
        let dy = node.y - cy;
        let d = Math.hypot(dx, dy);
        if (d >= r) return;
        if (d < 1e-6) {
            // on the line: out to the side it came from
            const l = Math.sqrt(ll);
            const side = (node.px - p.x) * -ey + (node.py - p.y) * ex >= 0 ? 1 : -1;
            dx = (-ey / l) * side;
            dy = (ex / l) * side;
            d = 0;
        } else {
            dx /= d;
            dy /= d;
        }
        const wa = na ? na.invMass * (1 - t) : 0;
        const wb = nb ? nb.invMass * t : 0;
        const w = node.invMass + wa * (1 - t) + wb * t;
        if (w === 0) return;
        const depth = r - d;
        const ln = depth / w;
        // the speed into the surface before the push: a hard landing
        const before = (node.x - node.px) * dx + (node.y - node.py) * dy;
        node.x += node.invMass * ln * dx;
        node.y += node.invMass * ln * dy;
        if (na) {
            na.x -= wa * ln * dx;
            na.y -= wa * ln * dy;
        }
        if (nb) {
            nb.x -= wb * ln * dx;
            nb.y -= wb * ln * dy;
        }
        if (!node.touching && -before / h > LANDING) events.landed.push({ node, speed: -before / h });
        node.touching = true;
        node.normal = { x: dx, y: dy };

        // friction and the motor: the tread's movement along the surface this substep, relative to the surface
        const tx = -dy;
        const ty = dx;
        const sx = na && nb ? (1 - t) * (na.x - na.px) + t * (nb.x - nb.px) : 0;
        const sy = na && nb ? (1 - t) * (na.y - na.py) + t * (nb.y - nb.py) : 0;
        const along = (node.x - node.px - sx) * tx + (node.y - node.py - sy) * ty;
        // a wheel's motor drives (or brakes) only on ground it stands on – not up a wall or on a ceiling;
        // a free wheel rolls on; anything else sticks (static friction)
        const drives = node.motor !== null && -dy > CLIMB;
        const want = drives ? node.motor! * h : node.rolls ? along * (1 - ROLLING * h) : 0;
        const limit = Math.min(friction, node.friction) * ln;
        const lt = Math.max(-limit, Math.min(limit, (along - want) / w));
        node.x -= node.invMass * lt * tx;
        node.y -= node.invMass * lt * ty;
        if (na) {
            na.x += wa * lt * tx;
            na.y += wa * lt * ty;
        }
        if (nb) {
            nb.x += wb * lt * tx;
            nb.y += wb * lt * ty;
        }
    }

    private velocities(h: number): void {
        for (const node of this.nodes) {
            if (node.invMass === 0) continue;
            node.vx = (node.x - node.px) / h;
            node.vy = (node.y - node.py) / h;
            if (node.rolls) {
                // a wheel turns with its tread on the ground; in the air it keeps turning
                if (node.touching) node.spin = (node.vx * -node.normal.y + node.vy * node.normal.x) / node.radius;
                node.angle += node.spin * h;
            }
        }
    }
}
