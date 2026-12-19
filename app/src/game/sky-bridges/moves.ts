import {
    AIR, BEACON, CRYSTAL, DIG_TIME, PLANK, idle, type Input, type Notice, type State, type Vec,
} from './types';
import { blockAt, cell, generate, inside } from './world';

/**
 * The rules of „Небесни мостове“ as pure functions: `step` moves the player (walking, climbing one block, falling,
 * never off a deep edge by walking), digs and places blocks, counts the crystals and lights the beacon. It returns a
 * new state; the grid is copied only in a frame that changes it.
 */

/** The player's box: half its width and its height. */
const HALF = 0.3;
const HEIGHT = 1.7;
const SPEED = 4.3;
const GRAVITY = 26;
const FALL = 30;
/** The deepest drop that walking may take; deeper edges stop the player. */
const DROP = 3;
/** Below this height the player has fallen into the clouds and starts again where they stood last. */
const VOID = -6;
const PLACE_COOLDOWN = 0.2;
const SWING = 0.28;
const TURN_RATE = 12;
/** Distance from the player's middle to the beacon's at which it lights. */
const BEACON_REACH = 2.7;
const NOTICE_GAP = 3;
const SUBSTEP = 0.02;
const EPS = 1e-4;

export const GOAL = 6;
export const LIMIT = 300;
export const START_BLOCKS = 4;

/** A new game on the islands of `seed`. */
export function fresh(seed: number): State {
    const world = generate(seed);
    return {
        seed,
        size: world.size,
        grid: world.grid,
        edits: 0,
        islands: world.islands,
        beacon: world.beacon,
        safe: { ...world.spawn },
        ...world.spawn,
        vy: 0,
        ground: true,
        yaw: Math.PI / 2,
        view: Math.PI / 2,
        walk: 0,
        swing: 0,
        dig: 0,
        digging: null,
        cooldown: 0,
        blocks: START_BLOCKS,
        crystals: 0,
        goal: GOAL,
        time: 0,
        limit: LIMIT,
        lit: false,
        phase: 'playing',
        notice: 'start',
        noticeAt: 0,
        dug: 0,
        placed: 0,
        falls: 0,
        lastDug: AIR,
    };
}

/** Solid for the player: blocks, and the world's sides (it never walks out of the grid). */
function solid(s: State, x: number, y: number, z: number): boolean {
    if (x < 0 || z < 0 || x >= s.size.w || z >= s.size.d) return true;
    return blockAt(s.size, s.grid, x, y, z) !== AIR;
}

/** Whether the player's box at (x, y, z) overlaps a solid cell. */
function overlaps(s: State, x: number, y: number, z: number): boolean {
    for (let cx = Math.floor(x - HALF + EPS); cx <= Math.floor(x + HALF - EPS); cx++)
        for (let cy = Math.floor(y + EPS); cy <= Math.floor(y + HEIGHT - EPS); cy++)
            for (let cz = Math.floor(z - HALF + EPS); cz <= Math.floor(z + HALF - EPS); cz++) if (solid(s, cx, cy, cz)) return true;
    return false;
}

/** The columns under the player's box. */
function footprint(x: number, z: number): [number, number][] {
    const out: [number, number][] = [];
    for (let cx = Math.floor(x - HALF + EPS); cx <= Math.floor(x + HALF - EPS); cx++)
        for (let cz = Math.floor(z - HALF + EPS); cz <= Math.floor(z + HALF - EPS); cz++) out.push([cx, cz]);
    return out;
}

/** Ground at most `DROP` blocks under the feet at (x, y, z): walking there is safe. */
function safeFooting(s: State, x: number, y: number, z: number): boolean {
    const feet = Math.round(y);
    return footprint(x, z).some(([cx, cz]) => {
        for (let k = 1; k <= DROP + 1; k++) if (solid(s, cx, feet - k, cz)) return true;
        return false;
    });
}

/** One horizontal move along x or z: blocked, climbed one block up, or stopped at a deep edge. */
function slide(s: State, p: Vec, axis: 'x' | 'z', amount: number, ground: boolean): Vec {
    if (!amount) return p;
    const next = { ...p, [axis]: p[axis] + amount };
    if (overlaps(s, next.x, next.y, next.z)) {
        const up = Math.floor(p.y + EPS) + 1;
        if (ground && !overlaps(s, p.x, up, p.z) && !overlaps(s, next.x, up, next.z)) return { ...next, y: up };
        return p;
    }
    if (ground && !safeFooting(s, next.x, next.y, next.z)) return p;
    return next;
}

/** The grid direction the camera looks along: the buttons act on the cells that way. */
export function aim(view: number): { dx: number; dz: number } {
    const fx = Math.sin(view);
    const fz = -Math.cos(view);
    return Math.abs(fx) >= Math.abs(fz) ? { dx: Math.sign(fx) || 1, dz: 0 } : { dx: 0, dz: Math.sign(fz) || 1 };
}

/** Whether the cell (cx, cy, cz) overlaps the player's box. */
function inPlayer(s: State, cx: number, cy: number, cz: number): boolean {
    return cx + 1 > s.x - HALF && cx < s.x + HALF && cy + 1 > s.y && cy < s.y + HEIGHT && cz + 1 > s.z - HALF && cz < s.z + HALF;
}

/**
 * The column next to the player along the grid direction (dx, dz): counted from the front of the box (`front`, for
 * digging) or from its back (placing: at a bridge's end the box hangs over the gap, still standing on the last block).
 */
function ahead(s: State, dx: number, dz: number, front: boolean): { x: number; z: number } {
    const lean = (front ? 1 : -1) * (HALF - EPS);
    return { x: Math.floor(s.x + dx * lean) + dx, z: Math.floor(s.z + dz * lean) + dz };
}

/**
 * The cells the buttons act on, in front of the player along the camera's grid direction. Dig: the block at the
 * feet, else at the head, else under the front (digging down). Place: under the front when it is empty (a bridge),
 * else at the feet (a step up), never where the player stands.
 */
export function targets(s: State): { dig: Vec | null; place: Vec | null } {
    const { dx, dz } = aim(s.view);
    const py = Math.floor(s.y + EPS);
    const block = (v: Vec) => blockAt(s.size, s.grid, v.x, v.y, v.z);
    const front = ahead(s, dx, dz, true);
    const dig = [py, py + 1, py - 1].map((y) => ({ x: front.x, y, z: front.z }))
        .find((v) => inside(s.size, v.x, v.y, v.z) && DIG_TIME[block(v)] !== undefined) ?? null;
    const back = ahead(s, dx, dz, false);
    const feet = { x: back.x, y: py, z: back.z };
    const below = { x: back.x, y: py - 1, z: back.z };
    const empty = (v: Vec) => inside(s.size, v.x, v.y, v.z) && block(v) === AIR && !inPlayer(s, v.x, v.y, v.z);
    const place = s.blocks > 0 ? (empty(below) ? below : empty(feet) ? feet : null) : null;
    return { dig, place };
}

function say(s: State, notice: Notice): State {
    return { ...s, notice, noticeAt: s.time };
}

/** One frame of play. A finished game does not change. */
export function step(s: State, input: Input = idle(), dt: number): State {
    if (s.phase !== 'playing' || dt <= 0) return s;
    let next: State = { ...s, time: s.time + dt, view: s.view + input.turn };
    if (next.time >= next.limit) return { ...say({ ...next, time: next.limit }, 'sunset'), phase: 'lost' };
    next = walk(next, input, dt);
    next = act(next, input, dt);
    return beacon(next);
}

/** Walking relative to the camera, gravity, landing; a fall into the clouds goes back to the last firm ground. */
function walk(s: State, input: Input, dt: number): State {
    let mx = Math.sin(s.view) * input.forward + Math.cos(s.view) * input.side;
    let mz = -Math.cos(s.view) * input.forward + Math.sin(s.view) * input.side;
    const length = Math.hypot(mx, mz);
    if (length > 1) {
        mx /= length;
        mz /= length;
    }
    let p: Vec = { x: s.x, y: s.y, z: s.z };
    let { vy, ground } = s;
    for (let left = dt; left > EPS; left -= SUBSTEP) {
        const t = Math.min(SUBSTEP, left);
        p = slide(s, p, 'x', mx * SPEED * t, ground);
        p = slide(s, p, 'z', mz * SPEED * t, ground);
        vy = Math.max(-FALL, vy - GRAVITY * t);
        const y = p.y + vy * t;
        if (overlaps(s, p.x, y, p.z)) {
            p = { ...p, y: Math.floor(y + EPS) + 1 };
            if (overlaps(s, p.x, p.y, p.z)) p = { ...p, y: s.y };
            vy = 0;
            ground = true;
        } else {
            p = { ...p, y };
            ground = false;
        }
    }
    const moved = Math.hypot(p.x - s.x, p.z - s.z);
    const heading = length > 0.05 ? Math.atan2(mx, -mz) : s.yaw;
    const turn = Math.atan2(Math.sin(heading - s.yaw), Math.cos(heading - s.yaw));
    let out: State = {
        ...s,
        ...p,
        vy,
        ground,
        yaw: s.yaw + turn * Math.min(1, TURN_RATE * dt),
        walk: ground ? s.walk + moved * 2.4 : s.walk,
        safe: ground ? { ...p } : s.safe,
    };
    if (p.y < VOID) out = { ...say(out, 'fell'), ...out.safe, vy: 0, ground: true, falls: out.falls + 1, digging: null, dig: 0 };
    return out;
}

/** The two buttons: dig the target (held for the block's time), place a block (one per cooldown). */
function act(s: State, input: Input, dt: number): State {
    const aimed = targets(s);
    let out: State = { ...s, cooldown: Math.max(0, s.cooldown - dt), swing: Math.max(0, s.swing - dt) };
    let grid: Uint8Array | null = null;
    const write = (v: Vec, block: number) => {
        grid ??= out.grid.slice();
        grid[cell(out.size, v.x, v.y, v.z)] = block;
    };
    if (input.dig && aimed.dig) {
        const same = out.digging && out.digging.x === aimed.dig.x && out.digging.y === aimed.dig.y && out.digging.z === aimed.dig.z;
        const progress = (same ? out.dig : 0) + dt;
        const block = blockAt(out.size, out.grid, aimed.dig.x, aimed.dig.y, aimed.dig.z);
        out = { ...out, digging: aimed.dig, dig: progress, swing: out.swing > 0 ? out.swing : SWING, yaw: facing(out) };
        if (progress >= DIG_TIME[block]) {
            write(aimed.dig, AIR);
            out = { ...out, digging: null, dig: 0, blocks: out.blocks + 1, dug: out.dug + 1, lastDug: block };
            if (block === CRYSTAL) out = say({ ...out, crystals: out.crystals + 1 }, 'crystal');
        }
    } else if (out.digging) {
        out = { ...out, digging: null, dig: 0 };
    }
    if (input.place && out.cooldown <= 0 && !input.dig) {
        if (aimed.place) {
            write(aimed.place, PLANK);
            out = { ...out, blocks: out.blocks - 1, placed: out.placed + 1, cooldown: PLACE_COOLDOWN, swing: SWING, yaw: facing(out) };
        } else if (out.blocks === 0 && (out.notice !== 'empty' || out.time - out.noticeAt > NOTICE_GAP)) {
            out = { ...say(out, 'empty'), cooldown: PLACE_COOLDOWN };
        }
    }
    return grid ? { ...out, grid, edits: out.edits + 1 } : out;
}

/** The body turns to the cells it works on. */
function facing(s: State): number {
    const { dx, dz } = aim(s.view);
    return Math.atan2(dx, -dz);
}

/** Near the beacon: it lights with enough crystals (the game is won), else it says how many are missing. */
function beacon(s: State): State {
    const b = s.beacon;
    const near = Math.hypot(s.x - (b.x + 0.5), s.y + 0.9 - (b.y + 0.5), s.z - (b.z + 0.5)) < BEACON_REACH;
    if (!near || s.lit) return s;
    if (s.crystals >= s.goal) return { ...say(s, 'lit'), lit: true, phase: 'won', grid: s.grid };
    if (s.notice === 'need' && s.time - s.noticeAt < NOTICE_GAP) return s;
    return say(s, 'need');
}

/** Whether the beacon block is still there (it cannot be dug; used by the checks). */
export function beaconStands(s: State): boolean {
    return blockAt(s.size, s.grid, s.beacon.x, s.beacon.y, s.beacon.z) === BEACON;
}

/** Stars of a won game: the share of daylight left. */
export function stars(s: State): number {
    if (s.phase !== 'won') return 0;
    const left = 1 - s.time / s.limit;
    return left > 0.5 ? 3 : left > 0.25 ? 2 : 1;
}
