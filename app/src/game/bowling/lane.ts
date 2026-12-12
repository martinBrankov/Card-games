/**
 * The bowling lane seen from above, in the shared physics `World` (no gravity): a wooden lane between two gutters
 * (or kerbs), ten pins in their triangle at the far end, the ball rolled from the foul line. A pin counts as
 * down when it was pushed more than a little off its spot or left the lane; a ball that drops into a gutter runs
 * straight on in it.
 */
import { World, type Body } from '../physics';

export const FIELD = { width: 360, height: 560 };
export const LANE = { left: 112, right: 248, top: 56, foul: 486 };
export const GUTTER = 20;
export const BALL_R = 12;
export const PIN_R = 7;
/** A pin pushed more than this off its spot is down, px. */
export const DOWN = 8;
/** Where the ball waits before a roll. */
export const START_Y = LANE.foul + 30;
const MID = (LANE.left + LANE.right) / 2;

/** The pins' spots: the head pin nearest, then rows of 2, 3 and 4 further up. */
export const PIN_SPOTS: { x: number; y: number }[] = (() => {
    const spots: { x: number; y: number }[] = [];
    const head = LANE.top + 120;
    for (let row = 0; row < 4; row++) for (let k = 0; k <= row; k++) spots.push({ x: MID + (k - row / 2) * 27, y: head - row * 23 });
    return spots;
})();

export interface LaneBodies {
    world: World;
    ball: Body;
    /** One per spot; null = swept away. */
    pins: (Body | null)[];
}

/** A lane with the ball at `x` and the pins that still stand (the rest swept away). */
export function buildLane(bumpers: boolean, standing: boolean[], ballX = MID): LaneBodies {
    const world = new World({ hz: 240, iterations: 10 });
    const wall = (x: number, width: number) => world.add({ kind: 'static', shape: { type: 'box', width, height: LANE.foul - LANE.top + 200 }, x, y: (LANE.top + LANE.foul) / 2 - 60, restitution: 0.3, friction: 0.1, tag: 'wall' });
    if (bumpers) {
        wall(LANE.left - 5, 10);
        wall(LANE.right + 5, 10);
    } else {
        wall(LANE.left - GUTTER - 5, 10);
        wall(LANE.right + GUTTER + 5, 10);
    }
    const ball = world.add({ shape: { type: 'circle', radius: BALL_R }, x: ballX, y: START_Y, density: 6, restitution: 0.2, friction: 0.05, damping: 0.05, drag: 6, fixedRotation: true, tag: 'ball' });
    const pins = PIN_SPOTS.map((spot, i) => (standing[i] ? world.add({ shape: { type: 'circle', radius: PIN_R }, x: spot.x, y: spot.y, density: 1.6, restitution: 0.55, friction: 0.2, damping: 1.6, drag: 30, fixedRotation: true, tag: 'pin' }) : null));
    return { world, ball, pins };
}

/** Rolls the ball: `angle` from straight up (radians, + to the right), `speed` px/s. */
export function roll(lane: LaneBodies, angle: number, speed: number): void {
    lane.ball.setVelocity(Math.sin(angle) * speed, -Math.cos(angle) * speed);
}

/** The ball is in a gutter (off the lane's wood). */
export const inGutter = (lane: LaneBodies): boolean => lane.ball.x < LANE.left - 2 || lane.ball.x > LANE.right + 2;

/**
 * Per-step forces: the hook (`curve` −1…1, felt while the ball rolls on the wood, more in the last part) and the
 * oil's pull; a ball in a gutter only runs straight on.
 */
export function steer(lane: LaneBodies, curve: number, oil: number): (body: Body, h: number) => void {
    return (body, h) => {
        if (body !== lane.ball) return;
        // past the pins it drops into the pit and stays there
        if (body.y < LANE.top - 30) {
            body.setVelocity(0, 0);
            return;
        }
        if (inGutter(lane)) {
            body.setVelocity(0, Math.min(body.vy, -120));
            return;
        }
        if (body.vy >= 0) return;
        const far = Math.max(0, Math.min(1, (LANE.foul - body.y) / (LANE.foul - LANE.top)));
        body.setVelocity(body.vx + (curve * 260 * far * far + oil) * h, body.vy);
    };
}

/** Which pins are down now: pushed off their spot, off the lane, or swept already. */
export function knocked(lane: LaneBodies): boolean[] {
    return lane.pins.map((pin, i) => {
        if (!pin) return true;
        const spot = PIN_SPOTS[i];
        const off = Math.hypot(pin.x - spot.x, pin.y - spot.y);
        return off > DOWN || pin.x < LANE.left || pin.x > LANE.right || pin.y < LANE.top - 30;
    });
}

/** The roll is over: the ball passed the pins (or stopped) and everything is still, or it took too long. */
export function settled(lane: LaneBodies, time: number): boolean {
    const past = lane.ball.y < LANE.top - 10 || Math.hypot(lane.ball.vx, lane.ball.vy) < 5;
    return time > 8 || (past && lane.world.resting(4, (b) => b.tag === 'pin'));
}

/** Runs a roll to its end without drawing (the sim; a preview): the pins down. */
export function playOut(bumpers: boolean, standing: boolean[], x: number, angle: number, speed: number, curve: number, oil: number): boolean[] {
    const lane = buildLane(bumpers, standing, x);
    lane.world.forces = steer(lane, curve, oil);
    roll(lane, angle, speed);
    for (let t = 0; t < 10; t += 1 / 60) {
        lane.world.step(1 / 60);
        if (settled(lane, t)) break;
    }
    return knocked(lane);
}
