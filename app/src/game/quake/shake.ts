/**
 * The test of „Земетресение“ (pure): the water tank is put on its seat – the white mark on the line over the
 * foundation's middle, `SEAT_WIDTH` wide (Martin: „the tower must be built up to the marked place; if it is
 * not there, the tank falls to the ground“). The tower's highest joints over the seat hold it and share its
 * weight when they reach from its left end to its right end at the line; otherwise the tank falls – onto a
 * lower top under the seat, or onto the foundation – and the tower has failed. Held, after a moment of calm
 * the ground sways (stronger and stronger, then calming), then the wind blows. The tower passes when the
 * tank is still at the line at the end; it fails when the tank falls below it.
 */
import type { Truss, TrussNode } from '../truss';
import { GRID } from '../build-kit/blueprint';
import type { Structure } from '../build-kit/structure';
import type { Vec } from '../physics/vec';
import { GROUND, type QuakeLevel } from './levels';

/** The calm, the quake, the wind, and the end, s. */
export const CALM_S = 1;
export const QUAKE_S = 6;
export const WIND_S = 3;
export const END_S = CALM_S + QUAKE_S + WIND_S + 1;
/** The tank may sag this far below the line, px; this far below it the tower has fallen. */
const SAG = 14;
const FALLEN = 60;
/** Joints this close below the highest one are the platform the tank stands on, px. */
const PLATFORM = 3;
/** The seat's width: two grid squares – the tank's feet are about 45 px apart. */
export const SEAT_WIDTH = 2 * GRID;
/** Joints this far (x) past the seat's ends still hold it: a joint a square or two out, with a beam across. */
const SEAT_REACH = 2 * GRID;
/** How fast a tank that nothing holds falls, px/s². */
const FALL_G = 900;
/** Where a falling tank's feet land without a tower under them: on the foundation slab (2 px above the ground). */
const SLAB_TOP = GROUND - 2;

export type ShakeStage = 'calm' | 'quake' | 'wind' | 'still';
export type ShakeResult = 'stood' | 'fell' | null;
export type TankPose = { x: number; y: number; angle: number };

/** The top joint (the highest; of equal ones the one nearest the middle), or null when there is none. */
export function topJoint(s: Structure, middle: number): TrussNode | null {
    let best: TrussNode | null = null;
    for (const node of s.nodes.values()) {
        if (node.fixed) continue;
        if (!best || node.y < best.y - 0.5 || (Math.abs(node.y - best.y) <= 0.5 && Math.abs(node.x - middle) < Math.abs(best.x - middle))) best = node;
    }
    return best;
}

/** The highest of these points (within `PLATFORM` px of the top one); none without any. */
export function topOf<T extends { x: number; y: number }>(points: readonly T[]): T[] {
    if (!points.length) return [];
    const top = Math.min(...points.map((p) => p.y));
    return points.filter((p) => p.y <= top + PLATFORM);
}

/** The middle of the tank's seat (x): over the middle of the foundation. */
export function seatOf(level: { anchors: readonly Vec[] }): number {
    const xs = level.anchors.map((a) => a.x);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
}

/**
 * The joints that would catch the tank coming down on the seat at `seat`: the highest free joints over it
 * (up to `SEAT_REACH` past its ends), if they reach from its left end to its right end; none otherwise.
 */
export function holders<T extends { x: number; y: number }>(free: readonly T[], seat: number): T[] {
    const half = SEAT_WIDTH / 2;
    const top = topOf(free.filter((p) => Math.abs(p.x - seat) <= half + SEAT_REACH));
    if (!top.length) return [];
    const xs = top.map((p) => p.x);
    return Math.min(...xs) <= seat - half + 0.5 && Math.max(...xs) >= seat + half - 0.5 ? top : [];
}

/** Where a tank on these joints stands: their middle, and how the line from the left one to the right one leans. */
export function standOn(nodes: readonly TrussNode[]): TankPose {
    if (!nodes.length) return { x: 0, y: Infinity, angle: 0 };
    const x = nodes.reduce((sum, n) => sum + n.x, 0) / nodes.length;
    const y = nodes.reduce((sum, n) => sum + n.y, 0) / nodes.length;
    const left = nodes.reduce((a, b) => (b.x < a.x ? b : a));
    const right = nodes.reduce((a, b) => (b.x > a.x ? b : a));
    return { x, y, angle: left === right ? 0 : Math.atan2(right.y - left.y, right.x - left.x) };
}

/** How strong the quake is at test time `t` (0…1): it grows for two thirds of its time, then calms. */
export function quakeStrength(t: number): number {
    const q = (t - CALM_S) / QUAKE_S;
    if (q <= 0 || q >= 1) return 0;
    return q < 0.67 ? q / 0.67 : (1 - q) / 0.33;
}

/** Runs one tower's test: puts the tank on its seat (or lets it fall), moves the anchors, blows the wind. */
export class Shake {
    /** The joints that hold the tank on the seat (they share its weight); none when the tower is not there. */
    private readonly under: TrussNode[];
    /** A lower top under the seat that a falling tank lands on; none = it lands on the foundation. */
    private readonly below: TrussNode[];
    /** The seat's middle (x), and where it is from the middle of the joints the tank ends on (along them). */
    private readonly seat: number;
    private readonly shift: number;
    private readonly anchors: { node: TrussNode; x: number }[];
    private time = 0;
    private down = false;

    constructor(
        truss: Truss,
        s: Structure,
        private readonly level: QuakeLevel,
    ) {
        this.seat = seatOf(level);
        const caught = holders([...s.nodes.values()].filter((n) => !n.fixed), this.seat);
        const high = caught.length > 0 && Math.min(...caught.map((n) => n.y)) <= level.mark + SAG;
        this.under = high ? caught : [];
        this.below = high ? [] : caught;
        this.shift = caught.length ? this.seat - standOn(caught).x : 0;
        for (const node of this.under) node.setMass(node.mass + level.weight / this.under.length);
        this.anchors = [...s.nodes.values()].filter((n) => n.fixed).map((node) => ({ node, x: node.x }));
        truss.beforeSubstep = (_h, time) => {
            const dx = level.sway * quakeStrength(time) * Math.sin(2 * Math.PI * level.hz * (time - CALM_S));
            for (const a of this.anchors) a.node.x = a.x + dx;
        };
        truss.forces = (node, h) => {
            const t = truss.time;
            if (t < CALM_S + QUAKE_S || t > CALM_S + QUAKE_S + WIND_S) return;
            // gusts: the wind rises and falls twice
            const gust = 0.6 + 0.4 * Math.sin(((t - CALM_S - QUAKE_S) / WIND_S) * Math.PI * 4);
            node.vx += level.wind * gust * h;
        };
    }

    /** True when nothing held the tank on its seat: it fell (`landed` once it is down). */
    get missed(): boolean {
        return !this.under.length;
    }

    get landed(): boolean {
        return this.down;
    }

    /** Where the tank's feet are now (their middle) and how it leans. */
    get tank(): TankPose {
        if (this.under.length) return this.on(this.under);
        const floor = this.below.length ? this.on(this.below) : { x: this.seat + this.sway(), y: SLAB_TOP, angle: 0 };
        if (this.down) return floor;
        const y = this.level.mark + (FALL_G * this.time * this.time) / 2;
        return y >= floor.y ? floor : { x: this.seat, y, angle: 0 };
    }

    stage(t: number): ShakeStage {
        return t < CALM_S ? 'calm' : t < CALM_S + QUAKE_S ? 'quake' : t < CALM_S + QUAKE_S + WIND_S ? 'wind' : 'still';
    }

    /** After a frame at test time `t`: stood (at the end, the tank at the line), fell, or null. */
    update(t: number): ShakeResult {
        this.time = t;
        if (this.missed) {
            if (!this.down && this.tank.y >= (this.below.length ? this.on(this.below).y : SLAB_TOP)) this.down = true;
            return this.down ? 'fell' : null;
        }
        const y = this.tank.y;
        if (y > this.level.mark + FALLEN) return 'fell';
        if (t < END_S) return null;
        return y <= this.level.mark + SAG ? 'stood' : 'fell';
    }

    /** How far the ground (and the foundation slab on it) is moved now, px. */
    private sway(): number {
        const a = this.anchors[0];
        return a ? a.node.x - a.x : 0;
    }

    /** The tank on these joints: over the seat's place on them, leaning with them. */
    private on(nodes: readonly TrussNode[]): TankPose {
        const at = standOn(nodes);
        return { x: at.x + Math.cos(at.angle) * this.shift, y: at.y + Math.sin(at.angle) * this.shift, angle: at.angle };
    }
}
