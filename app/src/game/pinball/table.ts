/**
 * The physical pinball table of „Пинбол“ (pure: no drawing): a field with a round top and a launch lane
 * on the right, three pop bumpers, two slingshot kickers, three targets on the left wall, inlane guides
 * and two flippers (kinematic capsules turned in `world.beforeStep`); the ball, its launch and its kicks.
 */
import { World, type Body } from '../physics';

/** Sizes, px (= the field). */
export const PIN = {
    width: 300,
    height: 540,
    ball: 7,
    gravity: 1000,
    hz: 240,
    /** The fastest the ball may go, px/s. */
    maxSpeed: 1600,
    /** The lane's inner wall and where the ball waits in it. */
    laneX: 268,
    start: { x: 281, y: 500 },
    /** Flippers: pivot, length, rest and up angles, turning speed (rad/s). */
    flipper: { length: 54, radius: 7, rest: 0.45, up: -0.42, speed: 24 },
    // the tips of two lowered flippers leave 18 px between them: a ball (14) drains there
    pivots: { left: { x: 72, y: 468 }, right: { x: 202, y: 468 } },
    /** How hard bumpers and kickers throw the ball, px/s. */
    kicker: { x: 36, y: 336, width: 30, height: 57, radius: 4 },
    bumperKick: 430,
    kickerKick: 380,
} as const;

export type FlipperSide = 'left' | 'right';

export interface PinTable {
    walls: Body[];
    bumpers: Body[];
    kickers: Body[];
    targets: Body[];
    flippers: Record<FlipperSide, Body>;
}

const capsule = (world: World, x1: number, y1: number, x2: number, y2: number, radius: number, tag: string, restitution = 0.5) =>
    world.add({ kind: 'static', shape: { type: 'capsule', length: Math.hypot(x2 - x1, y2 - y1), radius }, x: (x1 + x2) / 2, y: (y1 + y2) / 2, angle: Math.atan2(y2 - y1, x2 - x1), restitution, friction: 0.05, tag });

/** The angle a flipper rests or stands up at (the right one is the left one mirrored). */
export function flipperAngle(side: FlipperSide, up: boolean): number {
    const a = up ? PIN.flipper.up : PIN.flipper.rest;
    return side === 'left' ? a : Math.PI - a;
}

export function buildTable(world: World): PinTable {
    world.gravity = { x: 0, y: PIN.gravity };
    const W = PIN.width;
    const H = PIN.height;
    const walls: Body[] = [];
    const wall = (x1: number, y1: number, x2: number, y2: number, r = 4) => walls.push(capsule(world, x1, y1, x2, y2, r, 'wall'));
    // the round top: a half circle from the left wall over to the outer right wall
    const cx = W / 2;
    const cy = 150;
    const R = cx - 6;
    let prev = { x: cx - R, y: cy };
    for (let i = 1; i <= 18; i++) {
        const a = Math.PI + (i / 18) * Math.PI;
        const p = { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R };
        wall(prev.x, prev.y, p.x, p.y);
        prev = p;
    }
    wall(6, cy, 6, H + 40);
    wall(W - 6, cy, W - 6, H + 40);
    wall(PIN.laneX, cy + 10, PIN.laneX, H + 40, 3);
    wall(PIN.laneX, H - 8, W - 6, H - 8, 3); // the lane's floor
    // inlane guides down to the flippers
    wall(6, 405, PIN.pivots.left.x - 8, PIN.pivots.left.y - 6, 3);
    wall(PIN.laneX, 405, PIN.pivots.right.x + 8, PIN.pivots.right.y - 6, 3);
    const bumpers = [
        { x: 95, y: 175 },
        { x: 175, y: 175 },
        { x: 135, y: 240 },
    ].map((p) => world.add({ kind: 'static', shape: { type: 'circle', radius: 17 }, ...p, restitution: 0.6, friction: 0.02, tag: 'bumper' }));
    // slingshot kickers: a triangle each; only the long face kicks
    const kickers: Body[] = [];
    for (const side of [1, -1]) {
        const mx = (x: number) => (side > 0 ? x : PIN.laneX + 6 - x);
        // A ball must clear the bottom corner before it meets the sloping guide.
        const { x, y, width, height, radius } = PIN.kicker;
        wall(mx(x), y, mx(x), y + height, 3);
        wall(mx(x), y + height, mx(x + width), y + height, 3);
        kickers.push(capsule(world, mx(x), y, mx(x + width), y + height, radius, 'kicker', 0.4));
    }
    const targets = [262, 290, 318].map((y) => world.add({ kind: 'static', shape: { type: 'box', width: 6, height: 20 }, x: 12, y, restitution: 0.5, tag: 'target' }));
    const flipper = (side: FlipperSide) => {
        const pivot = PIN.pivots[side];
        const a = flipperAngle(side, false);
        return world.add({ kind: 'kinematic', shape: { type: 'capsule', length: PIN.flipper.length, radius: PIN.flipper.radius }, x: pivot.x + (Math.cos(a) * PIN.flipper.length) / 2, y: pivot.y + (Math.sin(a) * PIN.flipper.length) / 2, angle: a, restitution: 0.3, friction: 0.1, tag: `flipper-${side}` });
    };
    return { walls, bumpers, kickers, targets, flippers: { left: flipper('left'), right: flipper('right') } };
}

/**
 * Turns a flipper one step towards up / rest and gives it the speed of that turn (so it throws the ball).
 * Returns the new angle.
 */
export function driveFlipper(flipper: Body, side: FlipperSide, up: boolean, h: number): void {
    const pivot = PIN.pivots[side];
    const target = flipperAngle(side, up);
    const diff = target - flipper.angle;
    const step = Math.sign(diff) * Math.min(Math.abs(diff), PIN.flipper.speed * h);
    const spin = Math.abs(diff) < 1e-6 ? 0 : step / h;
    const angle = flipper.angle + step;
    const half = PIN.flipper.length / 2;
    // the body turns about its centre; place the centre for the pivot and give it the pivot's turning speed
    flipper.angle = angle - spin * h; // the world adds spin·h this step
    const cx = pivot.x + Math.cos(angle) * half;
    const cy = pivot.y + Math.sin(angle) * half;
    const vx = -spin * Math.sin(angle) * half;
    const vy = spin * Math.cos(angle) * half;
    flipper.x = cx - vx * h;
    flipper.y = cy - vy * h;
    flipper.setVelocity(vx, vy, spin);
}

export function launchBall(world: World, random: () => number): Body {
    const ball = world.add({ shape: { type: 'circle', radius: PIN.ball }, x: PIN.start.x, y: PIN.start.y, restitution: 0.4, friction: 0.05, damping: 0.04, fixedRotation: true, tag: 'ball' });
    ball.setVelocity(0, -(1250 + random() * 150));
    return ball;
}

/** A bumper or a kicker throws the ball away from it. */
export function kick(ball: Body, from: Body, speed: number): void {
    let nx = ball.x - from.x;
    let ny = ball.y - from.y;
    if (from.shape.type === 'capsule') {
        // away from the kicker's face: its normal pointing at the ball
        const ax = Math.cos(from.angle);
        const ay = Math.sin(from.angle);
        nx = -ay;
        ny = ax;
        if (nx * (ball.x - from.x) + ny * (ball.y - from.y) < 0) {
            nx = -nx;
            ny = -ny;
        }
    }
    const l = Math.hypot(nx, ny) || 1;
    ball.setVelocity(ball.vx + (nx / l) * speed, ball.vy + (ny / l) * speed);
}

export function capBall(ball: Body): void {
    const s = ball.speed;
    if (s > PIN.maxSpeed) ball.setVelocity((ball.vx / s) * PIN.maxSpeed, (ball.vy / s) * PIN.maxSpeed);
}

/** The ball fell between / past the flippers. */
export const drained = (ball: Body): boolean => ball.y > PIN.height + 12;

/** The ball is still in the launch lane. */
export const inLane = (ball: Body): boolean => ball.x > PIN.laneX && ball.y > 160;
