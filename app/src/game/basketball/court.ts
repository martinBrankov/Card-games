/**
 * The court seen from the side, in the shared physics `World` (gravity down): the floor, the backboard and the
 * rim (its two ends as small round posts, so the ball rolls round them), the ball. A basket is the ball's middle
 * crossing the rim's line downwards between its ends; the hoop can sway up and down (kinematic bodies).
 */
import { World, type Body } from '../physics';

export const FIELD = { width: 360, height: 560 };
export const GRAVITY = 900;
export const BALL_R = 14;
export const FLOOR_Y = 520;
/** The rim: its two ends and its height (at rest). */
export const RIM = { front: 252, back: 308, y: 210, post: 3 };
export const BOARD = { x: 312, width: 6, top: 120, bottom: 232 };
/** The ball waits this high above the floor at its spot. */
export const HOLD_Y = FLOOR_Y - 70;
/** The slingshot: px of pull → px/s, and the longest pull. */
export const PULL_POWER = 6.6;
export const MAX_PULL = 140;

export interface Court {
    world: World;
    ball: Body;
    front: Body;
    back: Body;
    board: Body;
    /** The hoop's lift now (px, + = higher) and the time it sways by. */
    sway: { amount: number; time: number; lift: number };
}

/** The court with the ball held at a spot. */
export function buildCourt(spotX: number, sway: number): Court {
    const world = new World({ gravity: { x: 0, y: GRAVITY }, hz: 240, iterations: 10 });
    world.add({ kind: 'static', shape: { type: 'box', width: FIELD.width * 3, height: 40 }, x: FIELD.width / 2, y: FLOOR_Y + 20, restitution: 0.6, friction: 0.5, tag: 'floor' });
    const kind = sway ? 'kinematic' : 'static';
    const board = world.add({ kind, shape: { type: 'box', width: BOARD.width, height: BOARD.bottom - BOARD.top }, x: BOARD.x + BOARD.width / 2, y: (BOARD.top + BOARD.bottom) / 2, restitution: 0.55, friction: 0.3, tag: 'board' });
    const front = world.add({ kind, shape: { type: 'circle', radius: RIM.post }, x: RIM.front, y: RIM.y, restitution: 0.5, friction: 0.3, tag: 'rim' });
    const back = world.add({ kind, shape: { type: 'circle', radius: RIM.post }, x: RIM.back, y: RIM.y, restitution: 0.5, friction: 0.3, tag: 'rim' });
    // the wall behind the shooter keeps the ball on the court
    world.add({ kind: 'static', shape: { type: 'box', width: 40, height: FIELD.height * 2 }, x: -20, y: FIELD.height / 2, restitution: 0.4, tag: 'wall' });
    const ball = world.add({ kind: 'kinematic', shape: { type: 'circle', radius: BALL_R }, x: spotX, y: HOLD_Y, density: 1, restitution: 0.68, friction: 0.35, damping: 0.05, tag: 'ball' });
    const court: Court = { world, ball, front, back, board, sway: { amount: sway, time: 0, lift: 0 } };
    if (sway) world.beforeStep = (h) => swayHoop(court, h);
    return court;
}

/** Moves the hoop (board and rim) up and down. */
function swayHoop(court: Court, h: number): void {
    const s = court.sway;
    s.time += h;
    const lift = Math.sin(s.time * 0.9) * s.amount;
    const v = -(lift - s.lift) / h;
    s.lift = lift;
    for (const body of [court.board, court.front, court.back]) body.setVelocity(0, v);
}

/** The rim's height now. */
export const rimY = (court: Court): number => court.front.y;

/** Throws the held ball with the slingshot's pull (dx, dy = from the ball to the finger, px). */
export function launch(court: Court, dx: number, dy: number): { vx: number; vy: number } {
    const len = Math.hypot(dx, dy);
    const k = len > MAX_PULL ? MAX_PULL / len : 1;
    const vx = -dx * k * PULL_POWER;
    const vy = -dy * k * PULL_POWER;
    const old = court.ball;
    court.world.remove(old);
    court.ball = court.world.add({ shape: { type: 'circle', radius: BALL_R }, x: old.x, y: old.y, vx, vy, density: 1, restitution: 0.68, friction: 0.35, damping: 0.05, tag: 'ball' });
    return { vx, vy };
}

/** The ball's flight for the aiming dots: points every `every` s for `time` s (no bounces). */
export function arc(x: number, y: number, vx: number, vy: number, time: number, every = 0.06): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (let t = every; t <= time; t += every) out.push({ x: x + vx * t, y: y + vy * t + (GRAVITY * t * t) / 2 });
    return out;
}

export interface Watch {
    prevY: number;
    made: boolean;
    touched: boolean;
    time: number;
}

/** After each step: a basket (crossing the rim's line downwards between its ends), a touch of rim or board. */
export function watch(court: Court, w: Watch, h: number, touched: boolean): void {
    w.time += h;
    if (touched) w.touched = true;
    const b = court.ball;
    const y = rimY(court);
    if (!w.made && w.prevY < y && b.y >= y && b.vy > 0 && b.x > court.front.x + 2 && b.x < court.back.x - 2) w.made = true;
    w.prevY = b.y;
}

/** The shot is over: the ball is gone, lies still, or it took long enough. */
export function shotOver(court: Court, w: Watch): boolean {
    const b = court.ball;
    if (b.x > FIELD.width + 40 || b.y > FIELD.height + 40) return true;
    if (w.made && w.time > 0.6) return true;
    return w.time > 4 || (w.time > 0.5 && b.y > FLOOR_Y - BALL_R - 2 && Math.abs(b.vy) < 30 && Math.abs(b.vx) < 30);
}

/** A headless shot (the sim): made, clean. */
export function playShot(spotX: number, dx: number, dy: number, sway = 0): { made: boolean; clean: boolean } {
    const court = buildCourt(spotX, sway);
    launch(court, dx, dy);
    const w: Watch = { prevY: court.ball.y, made: false, touched: false, time: 0 };
    const h = 1 / court.world.hz;
    for (let k = 0; k < 240 * 6; k++) {
        const ev = court.world.run(1);
        const touched = ev.began.some((c) => (c.a === court.ball || c.b === court.ball) && (c.a.tag === 'rim' || c.b.tag === 'rim' || c.a.tag === 'board' || c.b.tag === 'board'));
        watch(court, w, h, touched);
        if (shotOver(court, w)) break;
    }
    return { made: w.made, clean: w.made && !w.touched };
}
