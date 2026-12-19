/**
 * „Небесни мостове“: floating islands of blocks over the clouds. The player digs blocks and crystals and lays bridges
 * from island to island, to light the beacon on the last one before the sun sets.
 *
 * The world is a voxel grid (`Uint8Array`, one byte per cell, index `(y * d + z) * w + x`); the player is a box
 * 0.6 × 1.7 standing at its feet (`x`, `y`, `z`). Everything here is plain data: the rules are pure functions in
 * `moves.ts`, the islands come from `world.ts`.
 */

/** Block ids of the grid. The view gets each one's look from the factory (`SkyBridgesFactory.PALETTE`). */
export const AIR = 0;
export const MOSS = 1;
export const SOIL = 2;
export const STONE = 3;
export const LOG = 4;
export const LEAVES = 5;
export const CRYSTAL = 6;
export const PLANK = 7;
export const BEACON = 8;
export const BASALT = 9;
export type Block = number;

/** Seconds of digging per block; a block that is missing here cannot be dug (air, the beacon, basalt). */
export const DIG_TIME: Readonly<Record<number, number>> = {
    [MOSS]: 0.22,
    [SOIL]: 0.2,
    [LEAVES]: 0.14,
    [LOG]: 0.32,
    [PLANK]: 0.26,
    [STONE]: 0.42,
    [CRYSTAL]: 0.5,
};

export interface Vec {
    x: number;
    y: number;
    z: number;
}

export interface WorldSize {
    w: number;
    h: number;
    d: number;
}

/** One island of the generated world (its centre, radius and the height of its top). */
export interface Island {
    x: number;
    z: number;
    r: number;
    top: number;
    /** On the way from the start to the beacon (the others are optional, with crystals). */
    path: boolean;
}

/** What the player does in one frame: stick (−1…1, relative to the camera), camera turn (radians), buttons held. */
export interface Input {
    forward: number;
    side: number;
    turn: number;
    dig: boolean;
    place: boolean;
}

export const idle = (): Input => ({ forward: 0, side: 0, turn: 0, dig: false, place: false });

/** The cell the buttons act on: a block to dig or an empty cell to fill. */
export interface Target extends Vec {
    kind: 'dig' | 'place';
}

/** Messages of the rules; the game turns them into words (config texts). */
export type Notice = 'start' | 'crystal' | 'empty' | 'need' | 'lit' | 'sunset' | 'fell';

export type Phase = 'playing' | 'won' | 'lost';

export interface State {
    seed: number;
    size: WorldSize;
    grid: Uint8Array;
    /** Grows with every change of the grid (the view rebuilds the parts that changed). */
    edits: number;
    islands: Island[];
    beacon: Vec;
    /** Where the player stood last on solid ground (a fall into the clouds starts there again). */
    safe: Vec;
    x: number;
    y: number;
    z: number;
    vy: number;
    ground: boolean;
    /** Where the body faces and where the camera looks (radians; forward is (sin, −cos)). */
    yaw: number;
    view: number;
    /** Stride phase of the legs, time left of the arm's swing. */
    walk: number;
    swing: number;
    /** Digging progress of `digging` (seconds), cooldown of the place button. */
    dig: number;
    digging: Vec | null;
    cooldown: number;
    blocks: number;
    crystals: number;
    goal: number;
    time: number;
    /** Seconds until sunset. */
    limit: number;
    lit: boolean;
    phase: Phase;
    notice: Notice | null;
    noticeAt: number;
    /** Counters for the sounds and the result. */
    dug: number;
    placed: number;
    falls: number;
    /** The id of the block dug last (sounds). */
    lastDug: Block;
}
