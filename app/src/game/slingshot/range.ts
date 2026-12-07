/**
 * The physical range of „Прашка“ (pure: no drawing): the ground, a level's blocks and amphorae (boxes that
 * stack, tip over and fall), the stone and its launch from the slingshot's pull, the arc of a shot for the
 * aiming dots, and what breaks – a hit faster than the material can take (glass, wood; stone never), an
 * amphora that is hit, falls hard or tips over, anything that leaves the range.
 */
import { World, type Body, type StepEvents, type Vec } from '../physics';
import { GROUND, JAR, type LevelSpec, type Material } from './levels';

export const RANGE = {
    width: 360,
    height: 500,
    gravity: 900,
    hz: 240,
    /** Where the pouch rests (the stone waits there). */
    sling: { x: 72, y: 388 },
    /** The longest pull, px, and launch speed per px of pull. */
    maxPull: 88,
    power: 11.5,
    stone: 9,
} as const;

/** Approach speed that breaks each material, px/s (stone never breaks). */
export const BREAK_SPEED: Record<Material | 'jar', number> = { glass: 230, wood: 430, stone: Infinity, jar: 150 };
/** An amphora tipped further than this from upright breaks, rad. */
const TIP = 1;
const DENSITY: Record<Material, number> = { wood: 1, stone: 2.4, glass: 0.8 };

export interface RangeBodies {
    ground: Body;
    blocks: Body[];
    jars: Body[];
}

export const materialOf = (body: Body): Material | 'jar' | null => (body.tag === 'jar' ? 'jar' : body.tag === 'block' ? (body.data as Material) : null);

export function buildLevel(world: World, level: LevelSpec): RangeBodies {
    world.gravity = { x: 0, y: RANGE.gravity };
    const ground = world.add({ kind: 'static', shape: { type: 'box', width: 900, height: 60 }, x: RANGE.width / 2, y: GROUND + 30, restitution: 0.05, friction: 0.8, tag: 'ground' });
    const blocks = level.blocks.map((b) => {
        const body = world.add({ shape: { type: 'box', width: b.w, height: b.h }, x: b.x, y: b.y, density: DENSITY[b.material], restitution: 0.05, friction: 0.6, tag: 'block' });
        body.data = b.material;
        return body;
    });
    const jars = level.jars.map((j) => world.add({ shape: { type: 'box', width: JAR.w, height: JAR.h }, x: j.x, y: j.y, density: 0.6, restitution: 0.05, friction: 0.6, tag: 'jar' }));
    return { ground, blocks, jars };
}

/** The pull kept within reach (from the pouch's rest, px). */
export function clampPull(pull: Vec): Vec {
    const l = Math.hypot(pull.x, pull.y);
    return l > RANGE.maxPull ? { x: (pull.x / l) * RANGE.maxPull, y: (pull.y / l) * RANGE.maxPull } : pull;
}

/** The stone's speed for a pull (it flies the other way). */
export function launchVelocity(pull: Vec): Vec {
    const p = clampPull(pull);
    return { x: -p.x * RANGE.power, y: -p.y * RANGE.power };
}

export function launchStone(world: World, pull: Vec): Body {
    const p = clampPull(pull);
    const v = launchVelocity(p);
    return world.add({ shape: { type: 'circle', radius: RANGE.stone }, x: RANGE.sling.x + p.x, y: RANGE.sling.y + p.y, vx: v.x, vy: v.y, density: 3, restitution: 0.25, friction: 0.5, angularDamping: 0.5, tag: 'stone' });
}

/** Points of a shot's arc (no air), every `dt` s, `count` of them. */
export function arc(from: Vec, v: Vec, count = 14, dt = 0.07): Vec[] {
    return Array.from({ length: count }, (_, i) => {
        const t = (i + 1) * dt;
        return { x: from.x + v.x * t, y: from.y + v.y * t + 0.5 * RANGE.gravity * t * t };
    });
}

/** What breaks after these steps: hits too fast for the material, amphorae that tip over or fall hard, anything gone from the range. */
export function breakage(world: World, events: StepEvents): Body[] {
    const broken = new Set<Body>();
    for (const c of events.began) {
        for (const body of [c.a, c.b]) {
            const m = materialOf(body);
            if (m && c.speed > BREAK_SPEED[m]) broken.add(body);
        }
    }
    for (const body of world.bodies) {
        if (body.tag === 'jar' && Math.abs(Math.atan2(Math.sin(body.angle), Math.cos(body.angle))) > TIP) broken.add(body);
        if ((body.tag === 'jar' || body.tag === 'block' || body.tag === 'stone') && (body.x < -80 || body.x > RANGE.width + 80 || body.y > RANGE.height + 80)) broken.add(body);
    }
    return [...broken];
}
