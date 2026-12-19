/**
 * The physical table of „Снукър“ (pure: no drawing): a full-size table's proportions on the cloth (1 : 2), its
 * markings (the baulk line, the D, the six colour spots), rounded pockets and small balls; the reds in a triangle
 * behind the pink. The physics is the shared `cue-kit/table.ts`, here bound to this table.
 */
import type { Body, World } from '../physics';
import * as cue from '../cue-kit/table';
import { COLOURS, COLOUR_ID, redIds, type Colour } from './rules';

/** Sizes, px (= the field): the cloth from `rail` to `width - rail`, `rail` to `height - rail`. */
export const TABLE = {
    width: 320,
    height: 576,
    rail: 32,
    /** Shared radius for rendering, contacts, rack spacing and aim prediction. */
    ball: 5,
    cornerGap: 17,
    sideGap: 14,
    hz: 240,
    maxSpeed: 1700,
} as const;

const L = TABLE.rail;
const R = TABLE.width - TABLE.rail;
const T = TABLE.rail;
const B = TABLE.height - TABLE.rail;
const LONG = B - T;
const MID = (T + B) / 2;
const CX = TABLE.width / 2;

export const CLOTH = { left: L, right: R, top: T, bottom: B };
/** The baulk line (737 of 3569 mm from the bottom cushion) and the D on it (radius 292 of 1778 mm), px. */
export const BAULK_Y = Math.round(B - LONG * 0.2065);
export const D_RADIUS = Math.round((R - L) * 0.1642);
/** The colour spots: yellow, brown and green on the baulk line (yellow on the right seen from baulk), blue in the middle, pink halfway up, black 324 mm from the top cushion. */
export const SPOTS: Record<Colour, { x: number; y: number }> = {
    yellow: { x: CX + D_RADIUS, y: BAULK_Y },
    green: { x: CX - D_RADIUS, y: BAULK_Y },
    brown: { x: CX, y: BAULK_Y },
    blue: { x: CX, y: MID },
    pink: { x: CX, y: T + LONG / 4 },
    black: { x: CX, y: Math.round(T + LONG * 0.0908) },
};
/** Where the cue ball starts (in the D, between the brown and the yellow). */
export const CUE_START = { x: CX + D_RADIUS / 2, y: BAULK_Y };

/** Pocket centres (a little outside the cloth) and their size. */
export const POCKETS = [
    { x: L - 4, y: T - 4, r: 10 },
    { x: R + 4, y: T - 4, r: 10 },
    { x: L - 7, y: MID, r: 10 },
    { x: R + 7, y: MID, r: 10 },
    { x: L - 4, y: B + 4, r: 10 },
    { x: R + 4, y: B + 4, r: 10 },
];

/** This table for the shared physics. */
export const SPEC: cue.CueTableSpec = { ...TABLE, mid: MID, jaw: 9, pockets: POCKETS };

export const numberOf = cue.numberOf;

/** Inside the D (the cue ball in hand goes there). */
export function inD(p: { x: number; y: number }): boolean {
    return p.y >= BAULK_Y && Math.hypot(p.x - CX, p.y - BAULK_Y) <= D_RADIUS;
}

/** The cushions and pockets into an empty world. */
export function buildTable(world: World): { cushions: Body[]; pockets: Body[] } {
    return cue.buildTable(world, SPEC);
}

export function addBall(world: World, n: number, x: number, y: number): Body {
    return cue.addBall(world, SPEC, n, x, y);
}

/** Where the reds stand: a triangle whose apex is just behind the pink (towards the black). */
export function redPlaces(count: number): { x: number; y: number }[] {
    const d = TABLE.ball * 2 + 0.2;
    const apex = SPOTS.pink.y - d - 0.6;
    const places: { x: number; y: number }[] = [];
    for (let row = 0; places.length < count; row++) for (let k = 0; k <= row && places.length < count; k++) places.push({ x: CX + (k - row / 2) * d, y: apex - row * d * 0.866 });
    return places;
}

/** A frame's balls: the reds in their triangle, the six colours on their spots and the cue ball in the D. */
export function rack(world: World, reds: number): Body[] {
    const places = redPlaces(reds);
    const balls = redIds(reds).map((n, i) => addBall(world, n, places[i].x, places[i].y));
    for (const colour of COLOURS) balls.push(addBall(world, COLOUR_ID[colour], SPOTS[colour].x, SPOTS[colour].y));
    balls.push(addBall(world, 0, CUE_START.x, CUE_START.y));
    return balls;
}

/** A free place for the cue ball in hand: in the D, as near its start as can be. */
export function cueSpot(world: World): { x: number; y: number } {
    return cue.freeSpot(world, SPEC, CUE_START, inD);
}

/** A potted colour goes back on its own spot (or as near it as is free). */
export function colourSpot(world: World, colour: Colour): { x: number; y: number } {
    return cue.freeSpot(world, SPEC, SPOTS[colour], undefined, COLOUR_ID[colour]);
}

/** Tracks one shot as it rolls: the first ball touched, the balls that fell, rest. */
export class ShotTracker extends cue.ShotTracker {
    constructor() {
        super(SPEC);
    }
}

/** Plays a shot (`angle`, `speed`) on a copy of the table to its end: what would happen. */
export function simulate(from: World, angle: number, speed: number, maxSeconds = 8): cue.CueShotResult {
    return cue.simulate(from, SPEC, angle, speed, maxSeconds);
}

/** Where a shot at `angle` first meets something: the ghost ball at a ball, or the cushion. */
export function aimLine(world: World, angle: number): cue.AimLine | null {
    return cue.aimLine(world, SPEC, angle);
}
