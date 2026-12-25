import { World } from '../physics';
import { NO_SPIN, SpinTracker, type Spin } from './spin';
import { ShotTracker, addBall, buildTable, numberOf, type CueShotResult, type CueTableSpec } from './table';

/** A ball on the table, by its number (0 = the cue ball). */
export interface BallPlace {
    n: number;
    x: number;
    y: number;
}

/** A stroke at a table of the server: the players' screens and the server roll the same balls with it. */
export interface CueShot {
    angle: number;
    /** px/s */
    speed: number;
    spin?: Spin;
}

/** A shot is played in frames of this length, s: the same on every screen and on the server. */
export const CUE_FRAME = 1 / 60;
const LONGEST_S = 25;

export const placesOf = (world: World): BallPlace[] =>
    world.bodies.filter((b) => b.tag === 'ball').map((b) => ({ n: numberOf(b), x: b.x, y: b.y }));

export function tableOf(spec: CueTableSpec, balls: readonly BallPlace[]): World {
    const world = new World({ hz: spec.hz, iterations: 8 });
    buildTable(world, spec);
    for (const { n, x, y } of balls) addBall(world, spec, n, x, y);
    return world;
}

/** Rolls a shot to its end: what happened, how long it takes (s) and the table after it. */
export function playShot(spec: CueTableSpec, balls: readonly BallPlace[], shot: CueShot): { result: CueShotResult; seconds: number; world: World } {
    const world = tableOf(spec, balls);
    const cue = world.bodies.find((b) => numberOf(b) === 0);
    if (!cue) return { result: { pocketed: [], firstHit: null, scratch: true }, seconds: 0, world };
    cue.setVelocity(Math.cos(shot.angle) * shot.speed, Math.sin(shot.angle) * shot.speed);
    const tracker = new ShotTracker(spec);
    const spin = new SpinTracker(shot.spin ?? NO_SPIN);
    let seconds = 0;
    while (seconds < LONGEST_S && !tracker.done) {
        spin.before(world);
        const events = world.run(Math.round(world.hz * CUE_FRAME));
        spin.after(world, events);
        tracker.read(world, events, CUE_FRAME);
        seconds += CUE_FRAME;
    }
    return { result: tracker.result, seconds, world };
}

/** A shot from outside, checked; null: not a shot. */
export function readShot(value: unknown, maxSpeed: number): CueShot | null {
    const { angle, speed, spin } = (value ?? {}) as Record<string, any>;
    if (!Number.isFinite(angle) || !Number.isFinite(speed) || speed <= 0) return null;
    const part = (v: unknown) => (Number.isFinite(v) ? (v as number) : 0);
    let [x, y] = [part(spin?.x), part(spin?.y)];
    const length = Math.hypot(x, y);
    if (length > 1) [x, y] = [x / length, y / length];
    return { angle, speed: Math.min(maxSpeed, speed), spin: { x, y } };
}
