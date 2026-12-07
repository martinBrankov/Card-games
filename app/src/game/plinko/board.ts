/**
 * The physical board of „Плинко“ (pure: no drawing): pegs in a triangle of ROWS rows, rails along its
 * sides, dividers between the slots under it and a floor. The game shows these bodies; the simulation
 * drops thousands of balls through the same board.
 */
import { World, type Body, type StepEvents } from '../physics';
import { ROWS, SLOTS } from './rules';

/** Sizes of the board, px (= the field). */
export const BOARD = {
    width: 360,
    height: 480,
    /** Peg spacing across and down. */
    dx: 24,
    dy: 29,
    /** Centre of the first row. */
    top: 58,
    pegRadius: 3.5,
    ballRadius: 7,
    /** Where the balls are dropped from. */
    dropY: 20,
    /** Where the slots begin (a ball below this has landed). */
    slotTop: 396,
    slotHeight: 56,
    /** Physics steps per second (fast balls between small pegs). */
    hz: 240,
    gravity: 3300,
} as const;

export const CENTER = BOARD.width / 2;
const RAIL_RADIUS = 2.5;
/**
 * Bounciness of balls and pegs, the air's slow-down (keeps a ball from flying across many pegs), and the
 * random sideways push at each peg hit, px/s (the chaos of a real bounce: ≈ 50 : 50 at every peg, and never
 * balanced on top of one). Tuned with the simulation: a fall takes ≈ 2.5 s, the spread is close to fair coins.
 */
const BOUNCE = 0.35;
const AIR = 3.5;
const NUDGE = 60;
/** A ball this far into the slots has landed (the slot is decided), px below `slotTop`. */
export const LANDED_DEPTH = 4;

/** Centre of peg `i` of row `r` (row r has r + 3 pegs). */
export function pegAt(r: number, i: number): { x: number; y: number } {
    const n = r + 3;
    return { x: CENTER + (i - (n - 1) / 2) * BOARD.dx, y: BOARD.top + r * BOARD.dy };
}

/** Centre x of a slot. */
export function slotX(slot: number): number {
    return CENTER + (slot - (SLOTS - 1) / 2) * BOARD.dx;
}

/** The slot under a point. */
export function slotOf(x: number): number {
    return Math.max(0, Math.min(SLOTS - 1, Math.round((x - CENTER) / BOARD.dx + (SLOTS - 1) / 2)));
}

export interface PlinkoBoard {
    pegs: Body[];
    rails: Body[];
    dividers: Body[];
    floor: Body;
}

/** Puts the board into an empty world (gravity down). */
export function buildBoard(world: World): PlinkoBoard {
    world.gravity = { x: 0, y: BOARD.gravity };
    const pegs: Body[] = [];
    for (let r = 0; r < ROWS; r++)
        for (let i = 0; i < r + 3; i++) {
            const { x, y } = pegAt(r, i);
            pegs.push(world.add({ kind: 'static', shape: { type: 'circle', radius: BOARD.pegRadius }, x, y, restitution: BOUNCE, friction: 0, tag: 'peg' }));
        }
    // rails along both sides of the triangle, flush against its outer pegs: a ball can neither slip
    // between rail and peg nor lodge in the notch they would make
    const rails = [-1, 1].map((side) => {
        const a = pegAt(0, side < 0 ? 0 : 2);
        const b = pegAt(ROWS - 1, side < 0 ? 0 : ROWS + 1);
        const length0 = Math.hypot(b.x - a.x, b.y - a.y);
        // outward normal of the line of outer pegs
        const n = { x: (side * (b.y - a.y)) / length0, y: (-side * (b.x - a.x)) / length0 };
        if (n.x * side < 0) {
            n.x = -n.x;
            n.y = -n.y;
        }
        const off = BOARD.pegRadius + RAIL_RADIUS;
        const along = { x: (b.x - a.x) / length0, y: (b.y - a.y) / length0 };
        const from = { x: a.x + n.x * off - along.x * 30, y: a.y + n.y * off - along.y * 30 };
        const to = { x: b.x + n.x * off + along.x * 14, y: b.y + n.y * off + along.y * 14 };
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        return world.add({ kind: 'static', shape: { type: 'capsule', length, radius: RAIL_RADIUS }, x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, angle: Math.atan2(to.y - from.y, to.x - from.x), restitution: 0.3, friction: 0, tag: 'rail' });
    });
    // round-topped dividers: a ball never rests on one
    const dividers: Body[] = [];
    for (let k = 0; k <= SLOTS; k++) {
        const x = CENTER + (k - SLOTS / 2) * BOARD.dx;
        dividers.push(world.add({ kind: 'static', shape: { type: 'capsule', length: BOARD.slotHeight - 3, radius: 1.5 }, x, y: BOARD.slotTop + BOARD.slotHeight / 2, angle: Math.PI / 2, restitution: 0.2, tag: 'divider' }));
    }
    const floor = world.add({ kind: 'static', shape: { type: 'box', width: SLOTS * BOARD.dx + 6, height: 10 }, x: CENTER, y: BOARD.slotTop + BOARD.slotHeight + 5, restitution: 0.1, tag: 'floor' });
    return { pegs, rails, dividers, floor };
}

/** A new ball at the top, a little off the middle (`random` 0…1 → the bounce of each drop). */
export function dropBall(world: World, random: () => number): Body {
    return world.add({
        shape: { type: 'circle', radius: BOARD.ballRadius },
        x: CENTER + (random() - 0.5) * 4,
        y: BOARD.dropY,
        vx: (random() - 0.5) * 52,
        restitution: BOUNCE,
        friction: 0,
        damping: AIR,
        fixedRotation: true,
        group: 1, // balls pass through each other
        tag: 'ball',
    });
}

/** The random sideways push of every ball that hit a peg in these steps. */
export function nudgeBalls(events: StepEvents, random: () => number): void {
    for (const hit of events.began) {
        const ball = hit.a.tag === 'ball' && hit.b.tag === 'peg' ? hit.a : hit.b.tag === 'ball' && hit.a.tag === 'peg' ? hit.b : null;
        if (ball) ball.vx += (random() - 0.5) * 2 * NUDGE;
    }
}
