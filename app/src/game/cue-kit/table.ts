/**
 * A cue-sports table seen from above, as physics (pure: no drawing) – shared by „Билярд“ and „Снукер“: cushions as
 * capsules between six pockets (sensors), balls, a shot = a speed given to the cue ball (ball 0); `ShotTracker`
 * reads what a shot did, `simulate()` plays a shot to its end on a copy of the table (the physics is
 * deterministic, so the bots try their shots there) and `aimLine()` finds what a shot meets first.
 * Each game describes its table in a `CueTableSpec`.
 */
import { World, type Body, type StepEvents } from '../physics';

/** The size of a table and its pockets, px (= the field): the cloth from `rail` to `width - rail`, `rail` to `height - rail`. */
export interface CueTableSpec {
    width: number;
    height: number;
    rail: number;
    /** The balls' radius. */
    ball: number;
    /** Half the mouth of a corner / side pocket along the cushion. */
    cornerGap: number;
    sideGap: number;
    /** Where the two side pockets' mouths are centred, from the top. */
    mid: number;
    /** The angled jaws that lead into a pocket. */
    jaw: number;
    /** Pocket centres (a little outside the cloth) and their size. */
    pockets: readonly { x: number; y: number; r: number }[];
    hz: number;
    /** The fastest shot, px/s. */
    maxSpeed: number;
}

/** What happened in one shot (the physics tells it). */
export interface CueShotResult {
    /** Object balls that fell (their numbers, in order). */
    pocketed: number[];
    /** The first ball the cue ball touched, or null. */
    firstHit: number | null;
    /** The cue ball fell. */
    scratch: boolean;
}

/** Cushion capsules lie just outside the cloth, so their surface is its edge. */
const CUSHION = 4;
/** Rolling resistance `drag` (px/s²) and air `damping` low enough that the balls roll on like on cloth (Martin: they stopped too soon at 130 / 0.25). */
const BALL_PHYSICS = { restitution: 0.94, friction: 0.04, damping: 0.18, drag: 85, fixedRotation: true };

/** The playing surface between the cushions. */
export function clothOf(spec: CueTableSpec): { left: number; right: number; top: number; bottom: number } {
    return { left: spec.rail, right: spec.width - spec.rail, top: spec.rail, bottom: spec.height - spec.rail };
}

/** Ball number of a body (0 = the cue ball), or -1. */
export const numberOf = (body: Body): number => (body.tag === 'ball' && typeof body.data === 'number' ? body.data : -1);

/** The cushions and pockets into an empty world. */
export function buildTable(world: World, spec: CueTableSpec): { cushions: Body[]; pockets: Body[] } {
    world.gravity = { x: 0, y: 0 };
    const { left: L, right: R, top: T, bottom: B } = clothOf(spec);
    const MID = spec.mid;
    const cushions: Body[] = [];
    const rail = (x1: number, y1: number, x2: number, y2: number) =>
        cushions.push(world.add({ kind: 'static', shape: { type: 'capsule', length: Math.hypot(x2 - x1, y2 - y1), radius: CUSHION }, x: (x1 + x2) / 2, y: (y1 + y2) / 2, angle: Math.atan2(y2 - y1, x2 - x1), restitution: 0.78, friction: 0.1, tag: 'cushion' }));
    const c = spec.cornerGap;
    const s = spec.sideGap;
    const o = CUSHION;
    rail(L + c, T - o, R - c, T - o);
    rail(L + c, B + o, R - c, B + o);
    rail(L - o, T + c, L - o, MID - s);
    rail(L - o, MID + s, L - o, B - c);
    rail(R + o, T + c, R + o, MID - s);
    rail(R + o, MID + s, R + o, B - c);
    // the jaws: short angled pieces leading into each pocket
    const jaw = spec.jaw;
    for (const [x, y, dx, dy] of [
        [L + c, T - o, -1, -1], [R - c, T - o, 1, -1], [L + c, B + o, -1, 1], [R - c, B + o, 1, 1],
        [L - o, T + c, -1, -1], [R + o, T + c, 1, -1], [L - o, B - c, -1, 1], [R + o, B - c, 1, 1],
    ] as const) rail(x, y, x + dx * jaw * 0.7, y + dy * jaw * 0.7);
    for (const [x, y, dy] of [[L - o, MID - s, -1], [L - o, MID + s, 1], [R + o, MID - s, -1], [R + o, MID + s, 1]] as const) rail(x, y, x + (x < spec.width / 2 ? -1 : 1) * jaw * 0.6, y + dy * jaw * 0.35);
    const pockets = spec.pockets.map((p) => world.add({ kind: 'static', sensor: true, shape: { type: 'circle', radius: p.r }, x: p.x, y: p.y, tag: 'pocket' }));
    // a safety net round the whole table: nothing ever rolls off it
    const w = spec.width;
    const h = spec.height;
    for (const [x, y, bw, bh] of [[w / 2, -20, w + 80, 40], [w / 2, h + 20, w + 80, 40], [-20, h / 2, 40, h + 80], [w + 20, h / 2, 40, h + 80]]) world.add({ kind: 'static', shape: { type: 'box', width: bw, height: bh }, x, y, restitution: 0.1, tag: 'frame' });
    return { cushions, pockets };
}

export function addBall(world: World, spec: CueTableSpec, n: number, x: number, y: number): Body {
    const body = world.add({ shape: { type: 'circle', radius: spec.ball }, x, y, ...BALL_PHYSICS, tag: 'ball' });
    body.data = n;
    return body;
}

/** A free place for ball `placing` (default the cue ball) at (or near) `near`, on the cloth and inside `allowed` (default: anywhere on the cloth). */
export function freeSpot(world: World, spec: CueTableSpec, near: { x: number; y: number }, allowed: (p: { x: number; y: number }) => boolean = () => true, placing = 0): { x: number; y: number } {
    const { left: L, right: R, top: T, bottom: B } = clothOf(spec);
    const r = spec.ball;
    const balls = world.bodies.filter((b) => b.tag === 'ball' && numberOf(b) !== placing);
    for (let ring = 0; ring < 40; ring++)
        for (let k = 0; k < Math.max(1, ring * 6); k++) {
            const a = (k / Math.max(1, ring * 6)) * Math.PI * 2;
            const step = Math.round(Math.max(3, r * 0.7));
            const p = { x: near.x + Math.cos(a) * ring * step, y: near.y + Math.sin(a) * ring * step };
            if (p.x < L + r || p.x > R - r || p.y < T + r || p.y > B - r || !allowed(p)) continue;
            if (balls.every((b) => Math.hypot(b.x - p.x, b.y - p.y) > r * 2 + 1)) return p;
        }
    return near;
}

/** Tracks one shot as it rolls: the first ball touched, the balls that fell, rest. */
export class ShotTracker {
    readonly result: CueShotResult = { pocketed: [], firstHit: null, scratch: false };
    private quiet = 0;

    constructor(private readonly spec: CueTableSpec) {}

    /** Reads one frame's steps; the fallen balls are taken out of the world and returned. */
    read(world: World, events: StepEvents, dt: number): Body[] {
        for (const hit of events.began) {
            if (this.result.firstHit !== null) break;
            const [a, b] = [numberOf(hit.a), numberOf(hit.b)];
            if (a === 0 && b > 0) this.result.firstHit = b;
            if (b === 0 && a > 0) this.result.firstHit = a;
        }
        const fallen: Body[] = [];
        const fall = (body: Body) => {
            const n = numberOf(body);
            if (n < 0 || body.removed || fallen.includes(body)) return;
            fallen.push(body);
            if (n === 0) this.result.scratch = true;
            else this.result.pocketed.push(n);
            world.remove(body);
        };
        // in when the ball's centre is over a pocket …
        for (const s of events.sensors) if (Math.hypot(s.body.x - s.sensor.x, s.body.y - s.sensor.y) <= (s.sensor.shape as { radius: number }).radius + 1) fall(s.body);
        // … or past the cushion line: the cushions close everything but the pockets' mouths
        const { left: L, right: R, top: T, bottom: B } = clothOf(this.spec);
        const out = this.spec.ball * 0.8;
        for (const b of world.bodies) if (b.tag === 'ball' && (b.x < L - out || b.x > R + out || b.y < T - out || b.y > B + out)) fall(b);
        this.quiet = world.resting(4) ? this.quiet + dt : 0;
        return fallen;
    }

    /** All balls have been still for a moment: the shot is over. */
    get done(): boolean {
        return this.quiet > 0.25;
    }
}

/** A world with the same table and balls as `from` (all still) – for trying shots. */
export function copyTable(from: World, spec: CueTableSpec): World {
    const world = new World({ hz: spec.hz, iterations: 6 });
    buildTable(world, spec);
    for (const b of from.bodies) if (b.tag === 'ball') addBall(world, spec, numberOf(b), b.x, b.y);
    return world;
}

/** Plays a shot (`angle`, `speed`) on a copy of the table to its end: what would happen. */
export function simulate(from: World, spec: CueTableSpec, angle: number, speed: number, maxSeconds = 8): CueShotResult {
    const world = copyTable(from, spec);
    const cue = world.bodies.find((b) => numberOf(b) === 0);
    if (!cue) return { pocketed: [], firstHit: null, scratch: true };
    cue.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    const tracker = new ShotTracker(spec);
    const dt = 1 / 30;
    for (let t = 0; t < maxSeconds && !tracker.done; t += dt) tracker.read(world, world.step(dt), dt);
    return tracker.result;
}

/** Where a shot at `angle` first meets something: the ghost ball at a ball, or the cushion. */
export interface AimLine {
    from: { x: number; y: number };
    /** The cue ball's centre at the contact. */
    to: { x: number; y: number };
    /** The ball it would hit (and where that ball would go), or null = a cushion. */
    target: Body | null;
    targetDir: { x: number; y: number } | null;
}

export function aimLine(world: World, spec: CueTableSpec, angle: number): AimLine | null {
    const cue = world.bodies.find((b) => numberOf(b) === 0);
    if (!cue) return null;
    const { left: L, right: R, top: T, bottom: B } = clothOf(spec);
    const d = { x: Math.cos(angle), y: Math.sin(angle) };
    const r = spec.ball;
    const tx = d.x > 1e-9 ? (R - r - cue.x) / d.x : d.x < -1e-9 ? (L + r - cue.x) / d.x : Infinity;
    const ty = d.y > 1e-9 ? (B - r - cue.y) / d.y : d.y < -1e-9 ? (T + r - cue.y) / d.y : Infinity;
    let best = Math.min(tx, ty);
    let target: Body | null = null;
    for (const b of world.bodies) {
        if (b.tag !== 'ball' || b === cue) continue;
        const m = { x: b.x - cue.x, y: b.y - cue.y };
        const along = m.x * d.x + m.y * d.y;
        const disc = along * along - (m.x * m.x + m.y * m.y) + 4 * r * r;
        if (along <= 0 || disc < 0) continue;
        const t = along - Math.sqrt(disc);
        if (t > 0 && t < best) {
            best = t;
            target = b;
        }
    }
    const to = { x: cue.x + d.x * best, y: cue.y + d.y * best };
    const targetDir = target ? { x: (target.x - to.x) / (2 * r), y: (target.y - to.y) / (2 * r) } : null;
    return { from: { x: cue.x, y: cue.y }, to, target, targetDir };
}

/** Distance from point p to segment a–b (the bots' clear-path test). */
export function segmentDistance(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
