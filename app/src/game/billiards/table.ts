/**
 * The physical table of „Билярд“ (pure: no drawing): cushions as capsules between six pockets (sensors),
 * fifteen balls in a triangle, the cue ball; a shot = a speed given to the cue ball; `simulate()` plays a
 * shot to the end in its own world (the bot tries its candidates there – the physics is deterministic).
 */
import { World, type Body, type StepEvents } from '../physics';
import { BALLS, type ShotResult } from './rules';

/** Sizes, px (= the field): the cloth from `rail` to `width - rail`, `rail` to `height - rail`. */
export const TABLE = {
    width: 320,
    height: 576,
    rail: 32,
    ball: 8.5,
    /** Half the mouth of a corner / side pocket along the cushion, px. */
    cornerGap: 24,
    sideGap: 17,
    hz: 240,
    /** The fastest shot, px/s. */
    maxSpeed: 1700,
} as const;

const L = TABLE.rail;
const R = TABLE.width - TABLE.rail;
const T = TABLE.rail;
const B = TABLE.height - TABLE.rail;
// On the walnut artwork the two side mouths are centred at 49% of the height.
const MID = 282;
/** Cushion capsules lie just outside the cloth, so their surface is its edge. */
const CUSHION = 4;

export const CLOTH = { left: L, right: R, top: T, bottom: B };
/** Where the cue ball starts and comes back after a foul (the head spot, a quarter up from the bottom). */
export const HEAD_SPOT = { x: TABLE.width / 2, y: B - (B - T) / 4 };
/** The apex of the rack (the foot spot, a quarter down from the top). */
export const FOOT_SPOT = { x: TABLE.width / 2, y: T + (B - T) / 4 };

/** Pocket centres (a little outside the cloth) and their size. */
export const POCKETS = [
    { x: L - 5, y: T - 5, r: 10 },
    { x: R + 5, y: T - 5, r: 10 },
    { x: L - 9, y: MID, r: 9 },
    { x: R + 9, y: MID, r: 9 },
    { x: L - 5, y: B + 5, r: 10 },
    { x: R + 5, y: B + 5, r: 10 },
];

/** Rolling resistance `drag` (px/s²) and air `damping` low enough that the balls roll on like on cloth (Martin: they stopped too soon at 130 / 0.25). */
const BALL_PHYSICS = { restitution: 0.94, friction: 0.04, damping: 0.18, drag: 85, fixedRotation: true };

/** Ball number of a body (0 = the cue ball), or -1. */
export const numberOf = (body: Body): number => (body.tag === 'ball' && typeof body.data === 'number' ? body.data : -1);

/** The cushions and pockets into an empty world. */
export function buildTable(world: World): { cushions: Body[]; pockets: Body[] } {
    world.gravity = { x: 0, y: 0 };
    const cushions: Body[] = [];
    const rail = (x1: number, y1: number, x2: number, y2: number) =>
        cushions.push(world.add({ kind: 'static', shape: { type: 'capsule', length: Math.hypot(x2 - x1, y2 - y1), radius: CUSHION }, x: (x1 + x2) / 2, y: (y1 + y2) / 2, angle: Math.atan2(y2 - y1, x2 - x1), restitution: 0.78, friction: 0.1, tag: 'cushion' }));
    const c = TABLE.cornerGap;
    const s = TABLE.sideGap;
    const o = CUSHION;
    rail(L + c, T - o, R - c, T - o);
    rail(L + c, B + o, R - c, B + o);
    rail(L - o, T + c, L - o, MID - s);
    rail(L - o, MID + s, L - o, B - c);
    rail(R + o, T + c, R + o, MID - s);
    rail(R + o, MID + s, R + o, B - c);
    // the jaws: short angled pieces leading into each pocket
    const jaw = 12;
    for (const [x, y, dx, dy] of [
        [L + c, T - o, -1, -1], [R - c, T - o, 1, -1], [L + c, B + o, -1, 1], [R - c, B + o, 1, 1],
        [L - o, T + c, -1, -1], [R + o, T + c, 1, -1], [L - o, B - c, -1, 1], [R + o, B - c, 1, 1],
    ] as const) rail(x, y, x + dx * jaw * 0.7, y + dy * jaw * 0.7);
    for (const [x, y, dy] of [[L - o, MID - s, -1], [L - o, MID + s, 1], [R + o, MID - s, -1], [R + o, MID + s, 1]] as const) rail(x, y, x + (x < TABLE.width / 2 ? -1 : 1) * jaw * 0.6, y + dy * jaw * 0.35);
    const pockets = POCKETS.map((p) => world.add({ kind: 'static', sensor: true, shape: { type: 'circle', radius: p.r }, x: p.x, y: p.y, tag: 'pocket' }));
    // a safety net round the whole table: nothing ever rolls off it
    const w = TABLE.width;
    const h = TABLE.height;
    for (const [x, y, bw, bh] of [[w / 2, -20, w + 80, 40], [w / 2, h + 20, w + 80, 40], [-20, h / 2, 40, h + 80], [w + 20, h / 2, 40, h + 80]]) world.add({ kind: 'static', shape: { type: 'box', width: bw, height: bh }, x, y, restitution: 0.1, tag: 'frame' });
    return { cushions, pockets };
}

export function addBall(world: World, n: number, x: number, y: number): Body {
    const body = world.add({ shape: { type: 'circle', radius: TABLE.ball }, x, y, ...BALL_PHYSICS, tag: 'ball' });
    body.data = n;
    return body;
}

/** The fifteen balls in a triangle at the foot spot (the 8 in the middle, a solid and a stripe in the back corners). */
export function rack(world: World, random: () => number): Body[] {
    const order = [...BALLS].filter((n) => n !== 8 && n !== 1 && n !== 9);
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    const d = TABLE.ball * 2 + 0.2;
    const places: { row: number; k: number }[] = [];
    for (let row = 0; row < 5; row++) for (let k = 0; k <= row; k++) places.push({ row, k });
    const numbers = places.map(({ row, k }, i) => {
        if (i === 0) return 1; // the apex
        if (row === 2 && k === 1) return 8;
        if (row === 4 && k === 0) return 9;
        return order.pop() as number;
    });
    return places.map(({ row, k }, i) => addBall(world, numbers[i], FOOT_SPOT.x + (k - row / 2) * d, FOOT_SPOT.y - row * d * 0.866));
}

/** A free place for the cue ball at (or near) the head spot. */
export function freeSpot(world: World, near = HEAD_SPOT): { x: number; y: number } {
    const balls = world.bodies.filter((b) => b.tag === 'ball' && numberOf(b) !== 0);
    for (let ring = 0; ring < 20; ring++)
        for (let k = 0; k < Math.max(1, ring * 6); k++) {
            const a = (k / Math.max(1, ring * 6)) * Math.PI * 2;
            const p = { x: near.x + Math.cos(a) * ring * 6, y: near.y + Math.sin(a) * ring * 6 };
            if (p.x < L + TABLE.ball || p.x > R - TABLE.ball || p.y < T + TABLE.ball || p.y > B - TABLE.ball) continue;
            if (balls.every((b) => Math.hypot(b.x - p.x, b.y - p.y) > TABLE.ball * 2 + 1)) return p;
        }
    return near;
}

/** Tracks one shot as it rolls: the first ball touched, the balls that fell, rest. */
export class ShotTracker {
    readonly result: ShotResult = { pocketed: [], firstHit: null, scratch: false };
    private quiet = 0;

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
        const out = TABLE.ball * 0.8;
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
export function copyTable(from: World): World {
    const world = new World({ hz: TABLE.hz, iterations: 6 });
    buildTable(world);
    for (const b of from.bodies) if (b.tag === 'ball') addBall(world, numberOf(b), b.x, b.y);
    return world;
}

/** Plays a shot (`angle`, `speed`) on a copy of the table to its end: what would happen. */
export function simulate(from: World, angle: number, speed: number, maxSeconds = 8): ShotResult {
    const world = copyTable(from);
    const cue = world.bodies.find((b) => numberOf(b) === 0);
    if (!cue) return { pocketed: [], firstHit: null, scratch: true };
    cue.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    const tracker = new ShotTracker();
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

export function aimLine(world: World, angle: number): AimLine | null {
    const cue = world.bodies.find((b) => numberOf(b) === 0);
    if (!cue) return null;
    const d = { x: Math.cos(angle), y: Math.sin(angle) };
    const r = TABLE.ball;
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
