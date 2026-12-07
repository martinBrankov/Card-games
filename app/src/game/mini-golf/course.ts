/**
 * The physical hole of „Мини голф“ (pure: no drawing): the borders of the green as capsules, bumpers,
 * blocks, a windmill turning in `world.beforeStep`, sand and slopes in `world.forces`; the ball's state
 * (in the cup, in the water, stopped) after each frame, and a shot.
 */
import { World, type Body } from '../physics';
import { inside, type Hole, type Point } from './holes';

export const COURSE = {
    width: 300,
    height: 480,
    ball: 6,
    cup: 8,
    /** The ball drops in the cup when slower than this, px/s (faster: it rolls over). */
    cupSpeed: 430,
    /** The strongest shot, px/s. */
    maxSpeed: 900,
    /** Rolling resistance on the green / extra in sand, px/s². */
    greenDrag: 150,
    sandDrag: 760,
    hz: 240,
} as const;

const BORDER = 4;

export interface CourseBodies {
    borders: Body[];
    bumpers: Body[];
    blocks: Body[];
    windmill: Body[];
}

/** Builds a hole into an empty world (the ball is added by `placeBall`). */
export function buildHole(world: World, hole: Hole): CourseBodies {
    world.gravity = { x: 0, y: 0 };
    const borders: Body[] = [];
    const n = hole.green.length;
    for (let i = 0; i < n; i++) {
        const a = hole.green[i];
        const b = hole.green[(i + 1) % n];
        borders.push(world.add({ kind: 'static', shape: { type: 'capsule', length: Math.hypot(b.x - a.x, b.y - a.y), radius: BORDER }, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle: Math.atan2(b.y - a.y, b.x - a.x), restitution: 0.7, friction: 0.1, tag: 'border' }));
    }
    const bumpers = (hole.bumpers ?? []).map((u) => world.add({ kind: 'static', shape: { type: 'circle', radius: u.r }, x: u.x, y: u.y, restitution: 0.85, friction: 0.05, tag: 'bumper' }));
    const blocks = (hole.blocks ?? []).map((k) => world.add({ kind: 'static', shape: { type: 'box', width: k.w, height: k.h }, x: k.x, y: k.y, angle: k.angle ?? 0, restitution: 0.6, friction: 0.1, tag: 'block' }));
    const windmill: Body[] = [];
    const mill = hole.windmill;
    if (mill) {
        for (const offset of [0, Math.PI / 2]) windmill.push(world.add({ kind: 'kinematic', shape: { type: 'capsule', length: mill.length, radius: 4 }, x: mill.x, y: mill.y, angle: offset, spin: mill.spin, restitution: 0.5, tag: 'sail' }));
    }
    // sand slows the ball, a slope pushes it
    world.forces = (body, h) => {
        if (body.tag !== 'ball') return;
        for (const s of hole.slopes ?? [])
            if (inside(body, s.area)) {
                body.vx += s.force.x * h;
                body.vy += s.force.y * h;
            }
        if ((hole.sand ?? []).some((area) => inside(body, area))) {
            const speed = body.speed;
            const k = speed > 1e-9 ? Math.max(0, speed - COURSE.sandDrag * h) / speed : 0;
            body.vx *= k;
            body.vy *= k;
        }
    };
    return { borders, bumpers, blocks, windmill };
}

export function placeBall(world: World, at: Point): Body {
    return world.add({ shape: { type: 'circle', radius: COURSE.ball }, x: at.x, y: at.y, restitution: 0.6, friction: 0.1, damping: 0.35, drag: COURSE.greenDrag, fixedRotation: true, tag: 'ball' });
}

/** A shot: the pull from the ball (finger – ball, px) → the ball's speed the other way. */
export function shotFromPull(pull: Point): { vx: number; vy: number; power: number } {
    const length = Math.hypot(pull.x, pull.y);
    const power = Math.min(1, length / PULL_FULL);
    if (length < 1e-6) return { vx: 0, vy: 0, power: 0 };
    return { vx: (-pull.x / length) * power * COURSE.maxSpeed, vy: (-pull.y / length) * power * COURSE.maxSpeed, power };
}

/** A pull this long is full power, px. */
export const PULL_FULL = 120;

export type BallState = 'rolling' | 'stopped' | 'cup' | 'water';

/** Where the ball is after a frame. */
export function ballState(ball: Body, hole: Hole): BallState {
    if (Math.hypot(ball.x - hole.cup.x, ball.y - hole.cup.y) < COURSE.cup && ball.speed < COURSE.cupSpeed) return 'cup';
    if ((hole.water ?? []).some((area) => inside(ball, area))) return 'water';
    // a slope keeps pushing: only stopped when slow and not on a slope
    const onSlope = (hole.slopes ?? []).some((s) => inside(ball, s.area));
    return ball.speed < 5 && !onSlope ? 'stopped' : 'rolling';
}

/** Watches the ball over frames: also stopped when held still for a while (a slope pressing it to a border). */
export class BallWatch {
    private still = 0;

    read(ball: Body, hole: Hole, dt: number): BallState {
        const state = ballState(ball, hole);
        this.still = ball.speed < 5 ? this.still + dt : 0;
        if (state === 'rolling' && this.still > STILL_S) return 'stopped';
        return state;
    }

    reset(): void {
        this.still = 0;
    }
}

/** Almost still this long counts as stopped, s. */
const STILL_S = 0.8;
