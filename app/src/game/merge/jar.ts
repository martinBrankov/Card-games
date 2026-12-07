/**
 * The physical chest of „Сливане“ (pure: no drawing): walls and a floor, treasures as circles, and the
 * merges – two touching treasures of one level become one of the next level between them.
 */
import { World, type Body } from '../physics';
import { LEVELS, radiusOf } from './rules';

/** Sizes of the chest, px (= the field). */
export const JAR = {
    width: 320,
    height: 470,
    /** Inside of the chest: from `wall` to `width - wall`, down to `floor`. */
    wall: 14,
    floor: 456,
    /** Treasures are dropped from here. */
    dropY: 54,
    /** A treasure resting above this line (its top) ends the game. */
    dangerY: 86,
    gravity: 1500,
} as const;

/** How far the walls reach above the field, px. */
const WALL_ABOVE = 600;

/** Treasures tag their level in `data`. */
export const levelOf = (body: Body): number => (typeof body.data === 'number' ? body.data : 0);

export function buildJar(world: World): Body[] {
    world.gravity = { x: 0, y: JAR.gravity };
    const wood = { kind: 'static' as const, restitution: 0.1, friction: 0.5, tag: 'wall' };
    // the walls go far above the field: a treasure pushed up never falls out over them
    const wallHeight = JAR.height + WALL_ABOVE;
    return [
        world.add({ ...wood, shape: { type: 'box', width: JAR.wall, height: wallHeight }, x: JAR.wall / 2, y: JAR.height - wallHeight / 2 }),
        world.add({ ...wood, shape: { type: 'box', width: JAR.wall, height: wallHeight }, x: JAR.width - JAR.wall / 2, y: JAR.height - wallHeight / 2 }),
        world.add({ ...wood, shape: { type: 'box', width: JAR.width, height: JAR.height - JAR.floor }, x: JAR.width / 2, y: (JAR.floor + JAR.height) / 2 }),
    ];
}

/** Where a treasure of `level` may be dropped: `x` kept inside the walls. */
export function dropX(x: number, level: number): number {
    const r = radiusOf(level);
    return Math.max(JAR.wall + r + 1, Math.min(JAR.width - JAR.wall - r - 1, x));
}

export function addTreasure(world: World, level: number, x: number, y: number, vx = 0, vy = 0): Body {
    const body = world.add({ shape: { type: 'circle', radius: radiusOf(level) }, x, y, vx, vy, restitution: 0.12, friction: 0.35, density: 1, angularDamping: 1.5, tag: 'treasure' });
    body.data = level;
    return body;
}

/** A merge to make: two treasures of one level that touch. */
export interface MergePair {
    a: Body;
    b: Body;
    level: number;
}

/** The touching pairs of equal treasures, each treasure in at most one pair (the lower pairs first). */
export function findMerges(world: World): MergePair[] {
    const pairs: MergePair[] = [];
    for (const c of world.contacts()) {
        const la = levelOf(c.a);
        if (c.a.tag === 'treasure' && c.b.tag === 'treasure' && la > 0 && la === levelOf(c.b)) pairs.push({ a: c.a, b: c.b, level: la });
    }
    pairs.sort((p, q) => Math.max(q.a.y, q.b.y) - Math.max(p.a.y, p.b.y));
    const used = new Set<Body>();
    return pairs.filter((p) => {
        if (used.has(p.a) || used.has(p.b)) return false;
        used.add(p.a);
        used.add(p.b);
        return true;
    });
}

/**
 * Makes one merge in the world: both go, one of the next level appears between them (with their mean
 * speed); two of the largest level just vanish. Returns the new treasure (or null).
 */
export function merge(world: World, pair: MergePair): Body | null {
    const { a, b, level } = pair;
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    const vx = (a.vx + b.vx) / 2;
    const vy = (a.vy + b.vy) / 2;
    world.remove(a);
    world.remove(b);
    if (level >= LEVELS) return null;
    return addTreasure(world, level + 1, Math.max(JAR.wall + radiusOf(level + 1), Math.min(JAR.width - JAR.wall - radiusOf(level + 1), x)), y, vx, vy);
}
