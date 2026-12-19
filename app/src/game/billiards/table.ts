/**
 * The physical table of „Билярд“ (pure: no drawing): its sizes and pockets, the fifteen balls in a triangle;
 * the physics itself (cushions, the shot tracker, `simulate()` for Георги, the aim line) is the shared
 * `cue-kit/table.ts`, here bound to this table.
 */
import type { Body, World } from '../physics';
import * as cue from '../cue-kit/table';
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

/** This table for the shared physics. */
export const SPEC: cue.CueTableSpec = { ...TABLE, mid: MID, jaw: 12, pockets: POCKETS };

export const numberOf = cue.numberOf;
export type AimLine = cue.AimLine;

/** The cushions and pockets into an empty world. */
export function buildTable(world: World): { cushions: Body[]; pockets: Body[] } {
    return cue.buildTable(world, SPEC);
}

export function addBall(world: World, n: number, x: number, y: number): Body {
    return cue.addBall(world, SPEC, n, x, y);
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
    return cue.freeSpot(world, SPEC, near);
}

/** Tracks one shot as it rolls: the first ball touched, the balls that fell, rest. */
export class ShotTracker extends cue.ShotTracker {
    constructor() {
        super(SPEC);
    }
}

/** A world with the same table and balls as `from` (all still) – for trying shots. */
export function copyTable(from: World): World {
    return cue.copyTable(from, SPEC);
}

/** Plays a shot (`angle`, `speed`) on a copy of the table to its end: what would happen. */
export function simulate(from: World, angle: number, speed: number, maxSeconds = 8): ShotResult {
    return cue.simulate(from, SPEC, angle, speed, maxSeconds);
}

/** Where a shot at `angle` first meets something: the ghost ball at a ball, or the cushion. */
export function aimLine(world: World, angle: number): AimLine | null {
    return cue.aimLine(world, SPEC, angle);
}
