/**
 * A small 2D physics world for the games with physics (Билярд, Плинко, Аерохокей, Мини голф, Прашка,
 * Сливане, Пинбол) – written here, no library.
 *
 * Bodies are circles, boxes or capsules (`collide.ts`): `dynamic` ones move by forces and contacts,
 * `static` ones never move, `kinematic` ones move only as the game sets their speed (flippers, mallets).
 * Each fixed step (`hz` times a second, whatever the frame rate) the world
 *
 *   1. finds the touching pairs (a quick bounding-circle test, then the exact shapes),
 *   2. adds gravity, damping (exponential) and drag (a constant slow-down: rolling resistance),
 *   3. solves the contacts with sequential impulses – normal impulses kept ≥ 0, friction within μ·normal,
 *      restitution for fast hits, a gentle push out of overlaps (Baumgarte, at most MAX_PUSH) – starting from the impulses
 *      of the step before (warm starting: stacks stand still),
 *   4. moves the bodies.
 *
 * `step()` reports the contacts that began (with the speed of the hit: sounds, merges) and the bodies
 * that overlap a sensor (pockets, holes). Bodies of the same `group` (non-zero) never touch.
 * Deterministic: the same steps give the same result. Units: the game's pixels, seconds, y down.
 */
import { boundingRadius, collide, type Manifold, type Shape } from './collide';
import { cross, crossSV, dot, type Vec } from './vec';

export type BodyKind = 'dynamic' | 'static' | 'kinematic';

export interface BodyOptions {
    kind?: BodyKind;
    shape: Shape;
    x: number;
    y: number;
    angle?: number;
    vx?: number;
    vy?: number;
    /** Turning speed, rad/s. */
    spin?: number;
    /** Mass per px² (default 1). */
    density?: number;
    /** Bounciness 0…1 (default 0.3); a pair bounces with the larger of the two. */
    restitution?: number;
    /** Friction (default 0.4); a pair uses √(μa·μb). */
    friction?: number;
    /** Exponential slow-down per second (air, cloth). */
    damping?: number;
    angularDamping?: number;
    /** Constant slow-down, px/s² (rolling resistance: a ball on cloth stops instead of crawling forever). */
    drag?: number;
    gravityScale?: number;
    /** Reports overlaps (`StepEvents.sensors`) without pushing anything. */
    sensor?: boolean;
    /** Never turns (top-down balls). */
    fixedRotation?: boolean;
    /** Bodies of the same non-zero group never touch. */
    group?: number;
    /** The game's name for it („ball“, „peg“…). */
    tag?: string;
}

/** One body of the world. Its numbers can be read (and the speed set) by the game. */
export class Body {
    readonly id: number;
    readonly kind: BodyKind;
    shape: Shape;
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    spin: number;
    invMass = 0;
    invInertia = 0;
    restitution: number;
    friction: number;
    damping: number;
    angularDamping: number;
    drag: number;
    gravityScale: number;
    sensor: boolean;
    group: number;
    tag: string;
    /** Anything the game keeps with the body (a ball's number, a treasure's level). */
    data: unknown = null;
    /** Removed from its world. */
    removed = false;
    private readonly density: number;
    private readonly fixedRotation: boolean;

    constructor(id: number, o: BodyOptions) {
        this.id = id;
        this.kind = o.kind ?? 'dynamic';
        this.shape = o.shape;
        this.x = o.x;
        this.y = o.y;
        this.angle = o.angle ?? 0;
        this.vx = o.vx ?? 0;
        this.vy = o.vy ?? 0;
        this.spin = o.spin ?? 0;
        this.restitution = o.restitution ?? 0.3;
        this.friction = o.friction ?? 0.4;
        this.damping = o.damping ?? 0;
        this.angularDamping = o.angularDamping ?? 0;
        this.drag = o.drag ?? 0;
        this.gravityScale = o.gravityScale ?? 1;
        this.sensor = o.sensor ?? false;
        this.group = o.group ?? 0;
        this.tag = o.tag ?? '';
        this.density = o.density ?? 1;
        this.fixedRotation = o.fixedRotation ?? false;
        this.setShape(o.shape);
    }

    /** A new shape (a treasure that grew): mass and inertia follow. */
    setShape(shape: Shape): void {
        this.shape = shape;
        if (this.kind !== 'dynamic') {
            this.invMass = 0;
            this.invInertia = 0;
            return;
        }
        const { area, inertia } = massOf(shape);
        const mass = area * this.density;
        this.invMass = mass > 0 ? 1 / mass : 0;
        this.invInertia = this.fixedRotation || inertia <= 0 ? 0 : 1 / (inertia * this.density);
    }

    get speed(): number {
        return Math.hypot(this.vx, this.vy);
    }

    get mass(): number {
        return this.invMass > 0 ? 1 / this.invMass : Infinity;
    }

    setVelocity(vx: number, vy: number, spin = this.spin): void {
        this.vx = vx;
        this.vy = vy;
        this.spin = spin;
    }

    /** A push at a point (world), as from a cue or a slingshot. */
    applyImpulse(ix: number, iy: number, at: Vec = this): void {
        this.vx += ix * this.invMass;
        this.vy += iy * this.invMass;
        this.spin += this.invInertia * cross({ x: at.x - this.x, y: at.y - this.y }, { x: ix, y: iy });
    }
}

/** Area and the inertia per density of a shape about its centre. */
function massOf(shape: Shape): { area: number; inertia: number } {
    if (shape.type === 'circle') {
        const area = Math.PI * shape.radius ** 2;
        return { area, inertia: (area * shape.radius ** 2) / 2 };
    }
    const w = shape.type === 'box' ? shape.width : shape.length + 2 * shape.radius;
    const h = shape.type === 'box' ? shape.height : 2 * shape.radius;
    const area = w * h;
    return { area, inertia: (area * (w * w + h * h)) / 12 };
}

export interface WorldOptions {
    /** px/s² (default none: a table seen from above). */
    gravity?: Vec;
    /** Fixed steps per second (default 120; fast balls want 240). */
    hz?: number;
    /** Solver passes per step (default 8; stacks want 10+). */
    iterations?: number;
}

/** A contact that began this step: `speed` = how fast they met along the normal, px/s. */
export interface ContactBegan {
    a: Body;
    b: Body;
    speed: number;
}

export interface StepEvents {
    began: ContactBegan[];
    /** A body overlapping a sensor (every step while it does). */
    sensors: { sensor: Body; body: Body }[];
}

/** Below this speed a hit does not bounce (resting contacts stay quiet), px/s. */
const BOUNCE_SPEED = 40;
/** Overlap left alone, px; the rest is pushed out at `PUSH_OUT` of it per step. */
const SLOP = 0.5;
const PUSH_OUT = 0.2;
/** The push out of an overlap is never faster than this, px/s (a new, larger body appearing among others separates calmly instead of flinging them away). */
const MAX_PUSH = 400;
/** At most this many fixed steps per frame (a slow frame does not snowball). */
const MAX_STEPS = 12;

interface SolverPoint {
    p: Vec;
    separation: number;
    id: number;
    rA: Vec;
    rB: Vec;
    massN: number;
    massT: number;
    /** The normal speed the solver aims for: push-out, bounce, or a speculative approach. */
    target: number;
    pn: number;
    pt: number;
}

/** The contact of one pair, kept from step to step (its impulses warm-start the next step). */
interface Arbiter {
    a: Body;
    b: Body;
    normal: Vec;
    points: SolverPoint[];
    friction: number;
    restitution: number;
    /** The step it was last seen in. */
    seen: number;
}

export class World {
    readonly bodies: Body[] = [];
    gravity: Vec;
    readonly hz: number;
    iterations: number;
    /** Called at the start of every fixed step (`h` = its length, s): the game drives kinematic bodies here. */
    beforeStep: ((h: number) => void) | null = null;
    /** Extra forces on a dynamic body for one step (a slope of the green): change its speed directly. */
    forces: ((body: Body, h: number) => void) | null = null;
    private readonly arbiters = new Map<string, Arbiter>();
    private nextId = 1;
    private accumulator = 0;
    private stepCount = 0;

    constructor(options: WorldOptions = {}) {
        this.gravity = options.gravity ?? { x: 0, y: 0 };
        this.hz = options.hz ?? 120;
        this.iterations = options.iterations ?? 8;
    }

    add(options: BodyOptions): Body {
        const body = new Body(this.nextId++, options);
        this.bodies.push(body);
        return body;
    }

    remove(body: Body): void {
        const i = this.bodies.indexOf(body);
        if (i < 0) return;
        this.bodies.splice(i, 1);
        body.removed = true;
        for (const [key, arbiter] of this.arbiters) if (arbiter.a === body || arbiter.b === body) this.arbiters.delete(key);
    }

    clear(): void {
        for (const body of this.bodies) body.removed = true;
        this.bodies.length = 0;
        this.arbiters.clear();
        this.accumulator = 0;
    }

    /** The pairs touching now. */
    *contacts(): Generator<{ a: Body; b: Body; normal: Vec }> {
        for (const arbiter of this.arbiters.values()) yield { a: arbiter.a, b: arbiter.b, normal: arbiter.normal };
    }

    /** Whether every dynamic body (or those `which` picks) moves slower than `speed`. */
    resting(speed = 3, which: (body: Body) => boolean = () => true): boolean {
        return this.bodies.every((b) => b.kind !== 'dynamic' || !which(b) || (b.speed < speed && Math.abs(b.spin) < 0.2));
    }

    /** Runs the world for `dt` seconds of the game, in fixed steps; what happened in them. */
    step(dt: number): StepEvents {
        const events: StepEvents = { began: [], sensors: [] };
        const h = 1 / this.hz;
        this.accumulator = Math.min(this.accumulator + dt, h * MAX_STEPS);
        while (this.accumulator >= h) {
            this.accumulator -= h;
            this.fixedStep(h, events);
        }
        return events;
    }

    /** Exactly `count` fixed steps (simulations, bots). */
    run(count: number): StepEvents {
        const events: StepEvents = { began: [], sensors: [] };
        for (let i = 0; i < count; i++) this.fixedStep(1 / this.hz, events);
        return events;
    }

    // ---------------------------------------------------------------- one step

    private fixedStep(h: number, events: StepEvents): void {
        this.stepCount++;
        this.beforeStep?.(h);
        this.findContacts(events);
        for (const body of this.bodies) {
            if (body.kind !== 'dynamic') continue;
            body.vx += this.gravity.x * body.gravityScale * h;
            body.vy += this.gravity.y * body.gravityScale * h;
            this.forces?.(body, h);
            if (body.damping) {
                const k = 1 / (1 + h * body.damping);
                body.vx *= k;
                body.vy *= k;
            }
            if (body.angularDamping) body.spin *= 1 / (1 + h * body.angularDamping);
            if (body.drag) {
                const speed = body.speed;
                const slower = Math.max(0, speed - body.drag * h);
                const k = speed > 1e-9 ? slower / speed : 0;
                body.vx *= k;
                body.vy *= k;
                if (slower === 0) body.spin *= 0.9;
            }
        }
        const live = [...this.arbiters.values()];
        // every target from the speeds as they are, before any warm start changes them (a squeezed body
        // would otherwise see the warm start of its neighbour as a hit and bounce harder every step)
        for (const arbiter of live) this.prepare(arbiter, h);
        for (const arbiter of live) this.warmStart(arbiter);
        for (let i = 0; i < this.iterations; i++) for (const arbiter of live) this.solve(arbiter);
        for (const body of this.bodies) {
            if (body.kind === 'static') continue;
            body.x += body.vx * h;
            body.y += body.vy * h;
            body.angle += body.spin * h;
        }
    }

    private findContacts(events: StepEvents): void {
        const bodies = this.bodies;
        for (let i = 0; i < bodies.length; i++) {
            const a = bodies[i];
            const ra = boundingRadius(a.shape);
            for (let j = i + 1; j < bodies.length; j++) {
                const b = bodies[j];
                if (a.kind !== 'dynamic' && b.kind !== 'dynamic') continue;
                if (a.group && a.group === b.group) continue;
                const reach = ra + boundingRadius(b.shape) + 2;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                if (dx * dx + dy * dy > reach * reach) continue;
                const manifold = collide(a, b);
                const key = `${a.id}:${b.id}`;
                if (!manifold) {
                    this.arbiters.delete(key);
                    continue;
                }
                if (a.sensor || b.sensor) {
                    if (manifold.points.some((p) => p.separation < 0)) events.sensors.push(a.sensor ? { sensor: a, body: b } : { sensor: b, body: a });
                    continue;
                }
                this.update(key, a, b, manifold, events);
            }
        }
        // pairs not seen this step are apart
        for (const [key, arbiter] of this.arbiters) if (arbiter.seen !== this.stepCount) this.arbiters.delete(key);
    }

    private update(key: string, a: Body, b: Body, m: Manifold, events: StepEvents): void {
        const old = this.arbiters.get(key);
        const points: SolverPoint[] = m.points.map((p) => {
            const before = old?.points.find((q) => q.id === p.id);
            return { ...p, rA: { x: 0, y: 0 }, rB: { x: 0, y: 0 }, massN: 0, massT: 0, target: 0, pn: before?.pn ?? 0, pt: before?.pt ?? 0 };
        });
        const arbiter: Arbiter = {
            a,
            b,
            normal: m.normal,
            points,
            friction: Math.sqrt(a.friction * b.friction),
            restitution: Math.max(a.restitution, b.restitution),
            seen: this.stepCount,
        };
        this.arbiters.set(key, arbiter);
        if (!old) {
            const p = points[0];
            const speed = -dot(relativeVelocity(a, b, { x: p.p.x - a.x, y: p.p.y - a.y }, { x: p.p.x - b.x, y: p.p.y - b.y }), m.normal);
            events.began.push({ a, b, speed: Math.max(0, speed) });
        }
    }

    /** Masses along the normal and the tangent, and the target speed. */
    private prepare(arbiter: Arbiter, h: number): void {
        const { a, b, normal: n } = arbiter;
        const t = { x: -n.y, y: n.x };
        for (const c of arbiter.points) {
            c.rA = { x: c.p.x - a.x, y: c.p.y - a.y };
            c.rB = { x: c.p.x - b.x, y: c.p.y - b.y };
            const rnA = cross(c.rA, n);
            const rnB = cross(c.rB, n);
            c.massN = 1 / (a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB);
            const rtA = cross(c.rA, t);
            const rtB = cross(c.rB, t);
            c.massT = 1 / (a.invMass + b.invMass + a.invInertia * rtA * rtA + b.invInertia * rtB * rtB);
            const vn = dot(relativeVelocity(a, b, c.rA, c.rB), n);
            // apart: they may close the gap this step; overlapping: pushed out gently; fast: bounce
            c.target = c.separation > 0 ? -c.separation / h : Math.min(MAX_PUSH, (PUSH_OUT / h) * Math.max(0, -c.separation - SLOP));
            if (vn < -BOUNCE_SPEED) c.target = Math.max(c.target, -arbiter.restitution * vn);
        }
    }

    /** The impulses of the step before, applied again as a start. */
    private warmStart(arbiter: Arbiter): void {
        const { a, b, normal: n } = arbiter;
        for (const c of arbiter.points) push(a, b, c.rA, c.rB, n.x * c.pn - n.y * c.pt, n.y * c.pn + n.x * c.pt);
    }

    private solve(arbiter: Arbiter): void {
        const { a, b, normal: n } = arbiter;
        const t = { x: -n.y, y: n.x };
        for (const c of arbiter.points) {
            let dv = relativeVelocity(a, b, c.rA, c.rB);
            const vn = dot(dv, n);
            const pn0 = c.pn;
            c.pn = Math.max(pn0 + c.massN * (c.target - vn), 0);
            const dpn = c.pn - pn0;
            push(a, b, c.rA, c.rB, n.x * dpn, n.y * dpn);

            dv = relativeVelocity(a, b, c.rA, c.rB);
            const vt = dot(dv, t);
            const limit = arbiter.friction * c.pn;
            const pt0 = c.pt;
            c.pt = Math.max(-limit, Math.min(limit, pt0 - c.massT * vt));
            const dpt = c.pt - pt0;
            push(a, b, c.rA, c.rB, t.x * dpt, t.y * dpt);
        }
    }
}

/** Speed of b's contact point relative to a's. */
function relativeVelocity(a: Body, b: Body, rA: Vec, rB: Vec): Vec {
    const wa = crossSV(a.spin, rA);
    const wb = crossSV(b.spin, rB);
    return { x: b.vx + wb.x - a.vx - wa.x, y: b.vy + wb.y - a.vy - wa.y };
}

/** An impulse (px, py) on b at rB and its opposite on a at rA. */
function push(a: Body, b: Body, rA: Vec, rB: Vec, px: number, py: number): void {
    a.vx -= a.invMass * px;
    a.vy -= a.invMass * py;
    a.spin -= a.invInertia * (rA.x * py - rA.y * px);
    b.vx += b.invMass * px;
    b.vy += b.invMass * py;
    b.spin += b.invInertia * (rB.x * py - rB.y * px);
}
