/**
 * Spin on the cue ball (pure, on top of the shared table physics, which has no spin of its own): where the cue's
 * tip meets the ball, `x` to the right and `y` up (−1…1 inside the reach of the tip; 0, 0 = the middle). Top
 * spin („горен фалц“) makes the cue ball follow the ball it hits, back spin („долен“) draws it back, side spin
 * („страничен“) bends its way off a cushion. The effect fades with the distance the ball has rolled.
 */
import type { Body, StepEvents, World } from '../physics';
import { clothOf, numberOf, type CueTableSpec } from './table';

export interface Spin {
    x: number;
    y: number;
}

export const NO_SPIN: Spin = { x: 0, y: 0 };

/** How strong spin is: follow / draw at the first ball (a part of the speed it hit with), side off a cushion (a part of its speed); it fades as e^(−rolled / range), px. */
export const SPIN = { follow: 0.8, side: 0.35, range: 900 } as const;

/** What is left of the spin after rolling `distance` px. */
export const spinLeft = (distance: number): number => Math.exp(-distance / SPIN.range);

/** The cue ball's way just after it hits a ball: it was rolling along `dir`, the hit ball goes along `normal` (from the contact to its centre). */
export function cueAfterContact(dir: { x: number; y: number }, normal: { x: number; y: number }, spin: Spin, rolled: number): { x: number; y: number } | null {
    const along = dir.x * normal.x + dir.y * normal.y;
    // the cue ball keeps the part across the line of centres (and a little of the rest: restitution 0.94)
    const keep = 0.03 * along;
    const follow = spin.y * SPIN.follow * spinLeft(rolled);
    const v = { x: dir.x - along * normal.x + keep * normal.x + follow * dir.x, y: dir.y - along * normal.y + keep * normal.y + follow * dir.y };
    const length = Math.hypot(v.x, v.y);
    // a stun (almost nothing left) has no way to draw
    return length > 0.1 ? { x: v.x / length, y: v.y / length } : null;
}

/** Applies a struck cue ball's spin while a shot rolls: call `before` ahead of each world step and `after` with its events. */
export class SpinTracker {
    private left: Spin;
    private rolled = 0;
    private hitBall = false;
    private last: { x: number; y: number; vx: number; vy: number } | null = null;

    constructor(spin: Spin) {
        this.left = { ...spin };
    }

    private cue(world: World): Body | undefined {
        return world.bodies.find((b) => numberOf(b) === 0);
    }

    before(world: World): void {
        const cue = this.cue(world);
        this.last = cue ? { x: cue.x, y: cue.y, vx: cue.vx, vy: cue.vy } : null;
    }

    after(world: World, events: StepEvents): void {
        const cue = this.cue(world);
        const last = this.last;
        if (!cue || !last) return;
        this.rolled += Math.hypot(cue.x - last.x, cue.y - last.y);
        const speed = Math.hypot(last.vx, last.vy);
        if (speed < 1) return;
        const dir = { x: last.vx / speed, y: last.vy / speed };
        const fade = spinLeft(this.rolled);
        for (const hit of events.began) {
            const other = hit.a === cue ? hit.b : hit.b === cue ? hit.a : null;
            if (!other) continue;
            if (other.tag === 'ball' && !this.hitBall) {
                // follow or draw: along the way it came, as much as it had
                this.hitBall = true;
                const push = this.left.y * SPIN.follow * speed * fade;
                cue.setVelocity(cue.vx + dir.x * push, cue.vy + dir.y * push);
                this.left.y = 0;
            } else if (other.tag === 'cushion' && Math.abs(this.left.x) > 0.02) {
                // side: off the cushion a little to the side of the spin (seen along the way it came)
                const t = { x: Math.cos(other.angle), y: Math.sin(other.angle) };
                const right = { x: -dir.y, y: dir.x };
                const k = Math.max(-1, Math.min(1, (right.x * t.x + right.y * t.y) * 2));
                const push = this.left.x * SPIN.side * Math.hypot(cue.vx, cue.vy) * fade * k;
                cue.setVelocity(cue.vx + t.x * push, cue.vy + t.y * push);
                this.left.x *= 0.5;
            }
        }
    }
}

/** How far a ball of the table's size rolls from `from` along `dir` to the line of a cushion (balls ignored). */
function toCushion(spec: CueTableSpec, from: { x: number; y: number }, dir: { x: number; y: number }): number {
    const { left: L, right: R, top: T, bottom: B } = clothOf(spec);
    const r = spec.ball;
    const tx = dir.x > 1e-9 ? (R - r - from.x) / dir.x : dir.x < -1e-9 ? (L + r - from.x) / dir.x : Infinity;
    const ty = dir.y > 1e-9 ? (B - r - from.y) / dir.y : dir.y < -1e-9 ? (T + r - from.y) / dir.y : Infinity;
    return Math.max(0, Math.min(tx, ty));
}

/** How far a ball of the table's size rolls from `from` along `dir` before it meets a cushion or another ball (not in `skip`). */
export function cast(world: World, spec: CueTableSpec, from: { x: number; y: number }, dir: { x: number; y: number }, skip: readonly Body[]): { distance: number; ball: Body | null } {
    const r = spec.ball;
    let distance = toCushion(spec, from, dir);
    let ball: Body | null = null;
    for (const b of world.bodies) {
        if (b.tag !== 'ball' || skip.includes(b)) continue;
        const m = { x: b.x - from.x, y: b.y - from.y };
        const along = m.x * dir.x + m.y * dir.y;
        const disc = along * along - (m.x * m.x + m.y * m.y) + 4 * r * r;
        if (along <= 0 || disc < 0) continue;
        const t = along - Math.sqrt(disc);
        if (t > 0 && t < distance) {
            distance = t;
            ball = b;
        }
    }
    return { distance, ball };
}

/** How far past a cushion's line a ball is checked on its way into a side pocket (the jaws turn a slanting one away), px over its radius. */
const SIDE_DEPTH = 4;
/** The pocket whose mouth a ball rolling along `dir` meets at `end` on the line of a cushion, or null (a cushion or a jaw). */
function mouthAt(spec: CueTableSpec, end: { x: number; y: number }, dir: { x: number; y: number }): { x: number; y: number; r: number } | null {
    const { left: L, right: R, top: T, bottom: B } = clothOf(spec);
    const r = spec.ball;
    // A diagonal can clear the rounded corner tip, but a side shot must clear both jaws.
    const corner = spec.cornerGap;
    const nearest = () => spec.pockets.reduce((a, b) => (Math.hypot(b.x - end.x, b.y - end.y) < Math.hypot(a.x - end.x, a.y - end.y) ? b : a));
    if (Math.abs(end.x - (L + r)) < 1 || Math.abs(end.x - (R - r)) < 1) {
        if (end.y < T + corner || end.y > B - corner) return nearest();
        const deeper = end.y + (Math.abs(dir.x) > 1e-6 ? (dir.y / Math.abs(dir.x)) * (r + SIDE_DEPTH) : Infinity);
        if (Math.abs(end.y - spec.mid) < spec.sideGap - r * 1.2 && Math.abs(deeper - spec.mid) < spec.sideGap - r / 2) return nearest();
    }
    if (Math.abs(end.y - (T + r)) < 1 || Math.abs(end.y - (B - r)) < 1) {
        if (end.x < L + corner || end.x > R - corner) return nearest();
    }
    return null;
}

/**
 * The pocket a ball drops into when its straight way ends at `end` (from `cast`: on the line of a cushion), rolling
 * along `dir`, or null: it meets a pocket's mouth there (a side pocket only fairly square on). Careful by design: a
 * ball that rattles in off a jaw or runs in along a cushion is not promised (the physics there is a matter of luck).
 */
export function pocketAt(spec: CueTableSpec, end: { x: number; y: number }, dir: { x: number; y: number }): { x: number; y: number; r: number } | null {
    return mouthAt(spec, end, dir);
}
