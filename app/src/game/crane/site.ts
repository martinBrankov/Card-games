/**
 * The building site of „Кран“ (pure, on the physics `World`): the foundation, the swinging hook (where
 * the block hangs at a given time), a dropped block (a box that falls, lands and may tip off an edge),
 * and what counts as landed (still on the tower), perfect (right over the one below) or missed.
 */
import { World, type Body } from '../physics';

export interface CraneMode {
    /** Swing: how far the hook goes from the middle (px) and how long one swing there and back takes (s). */
    reach: number;
    period: number;
    /** The block's width, px. */
    block: number;
}

export const SITE = {
    width: 360,
    height: 460,
    gravity: 900,
    hz: 240,
    /** The foundation's top and width. */
    ground: 420,
    foundation: 120,
    /** A block's height. */
    blockH: 30,
    /** The hook hangs the block this far above the tower's top, px. */
    drop: 190,
    /** The block keeps this share of the hook's sideways speed when let go. */
    carry: 0.3,
    /** A landing this close to the middle of the block below is perfect (snapped over it), px. */
    perfect: 5,
} as const;

/** The three modes (menu levels): slow and wide, quicker, fast and narrow. */
export const MODES: CraneMode[] = [
    { reach: 90, period: 3.2, block: 72 },
    { reach: 110, period: 2.4, block: 64 },
    { reach: 125, period: 1.8, block: 56 },
];

export function newSite(): { world: World; foundation: Body } {
    const world = new World({ gravity: { x: 0, y: SITE.gravity }, hz: SITE.hz, iterations: 12 });
    const foundation = world.add({ kind: 'static', shape: { type: 'box', width: SITE.foundation, height: 40 }, x: SITE.width / 2, y: SITE.ground + 20, friction: 0.9, restitution: 0, tag: 'foundation' });
    return { world, foundation };
}

/** Where the hook holds the block at time `t` (its centre) and how fast it moves sideways. */
export function hook(mode: CraneMode, t: number, top: number): { x: number; y: number; vx: number } {
    const w = (2 * Math.PI) / mode.period;
    return { x: SITE.width / 2 + mode.reach * Math.sin(w * t), y: top - SITE.drop, vx: mode.reach * w * Math.cos(w * t) };
}

/** A block let go at the hook. */
export function dropBlock(world: World, mode: CraneMode, at: { x: number; y: number; vx: number }): Body {
    return world.add({ shape: { type: 'box', width: mode.block, height: SITE.blockH }, x: at.x, y: at.y, vx: at.vx * SITE.carry, density: 1, friction: 0.9, restitution: 0.02, angularDamping: 1, tag: 'block' });
}

/** A landed block made part of the tower: fixed where it lies (snapped over `below` when perfect). */
export function fixBlock(world: World, block: Body, mode: CraneMode, snapX: number | null): Body {
    world.remove(block);
    return world.add({ kind: 'static', shape: { type: 'box', width: mode.block, height: SITE.blockH }, x: snapX ?? block.x, y: block.y, angle: snapX === null ? block.angle : 0, friction: 0.9, restitution: 0, tag: 'tower' });
}

/** Still this long on the tower = landed, s; a drop ends anyway after `GIVE_UP_S`. */
const SETTLE_S = 0.25;
const GIVE_UP_S = 5;

/** How a drop ended: on the tower (perfect: right over the one below, then snapped to `centre`) or missed. */
export type DropResult = { landed: true; perfect: boolean } | { landed: false } | null;

/** Watches one dropped block until it rests on the tower or falls past its top. */
export class Drop {
    private still = 0;
    private flight = 0;

    constructor(
        readonly block: Body,
        /** The tower's top (y) and the middle of its top block when it was let go. */
        readonly top: number,
        readonly centre: number,
    ) {}

    update(dt: number): DropResult {
        const b = this.block;
        this.flight += dt;
        if (b.y > this.top + SITE.blockH * 1.5 || this.flight > GIVE_UP_S) return { landed: false };
        this.still = b.speed < 4 && Math.abs(b.spin) < 0.2 ? this.still + dt : 0;
        if (this.still < SETTLE_S) return null;
        return { landed: true, perfect: Math.abs(b.x - this.centre) < SITE.perfect };
    }
}
