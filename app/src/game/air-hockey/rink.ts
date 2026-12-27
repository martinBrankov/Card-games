/**
 * The physical air hockey table of „Аерохокей“ (pure: no drawing): walls as capsules with cut corners,
 * two goal mouths, the puck and two kinematic mallets; the goals (the puck's centre past a goal line
 * between the posts) and Георги's mallet (defend on the predicted line, attack a puck in his half).
 */
import { World, type Body } from '../physics';
import type { Side } from './rules';

/** Sizes, px (= the field). The ice from `rail` to `width - rail`, `rail` to `height - rail`. */
export const RINK = {
    width: 290,
    height: 520,
    rail: 14,
    /** Half the goal mouth (= the slot of GPT's table: x 388–635 of the ice's 140–882 → 87 of 262 px). */
    goal: 43.5,
    puck: 14,
    mallet: 22,
    hz: 240,
    /** The puck is never faster than this, px/s. */
    puckMax: 1500,
} as const;

/** Border around the physics world in the full 648 × 1124 table texture at 2x. */
export const TABLE_FRAME = { x: 17, y: 21 } as const;

const L = RINK.rail;
const R = RINK.width - RINK.rail;
const T = RINK.rail;
const B = RINK.height - RINK.rail;
const CX = RINK.width / 2;
export const MID_Y = RINK.height / 2;
export const ICE = { left: L, right: R, top: T, bottom: B };
const WALL = 4;
/** Cut corners, px along each side. */
const CORNER = 26;

/** Where each mallet waits. */
export const HOME: Record<Side, { x: number; y: number }> = {
    player: { x: CX, y: B - 70 },
    bot: { x: CX, y: T + 70 },
};

export interface RinkBodies {
    walls: Body[];
    puck: Body;
    mallets: Record<Side, Body>;
}

export function buildRink(world: World): RinkBodies {
    world.gravity = { x: 0, y: 0 };
    const walls: Body[] = [];
    const wall = (x1: number, y1: number, x2: number, y2: number) =>
        walls.push(world.add({ kind: 'static', shape: { type: 'capsule', length: Math.hypot(x2 - x1, y2 - y1), radius: WALL }, x: (x1 + x2) / 2, y: (y1 + y2) / 2, angle: Math.atan2(y2 - y1, x2 - x1), restitution: 0.9, friction: 0.02, tag: 'wall' }));
    const o = WALL;
    wall(L - o, T + CORNER, L - o, B - CORNER);
    wall(R + o, T + CORNER, R + o, B - CORNER);
    for (const y of [T - o, B + o]) {
        wall(L + CORNER, y, CX - RINK.goal, y);
        wall(CX + RINK.goal, y, R - CORNER, y);
    }
    wall(L - o, T + CORNER, L + CORNER, T - o);
    wall(R - CORNER, T - o, R + o, T + CORNER);
    wall(L - o, B - CORNER, L + CORNER, B + o);
    wall(R - CORNER, B + o, R + o, B - CORNER);
    // the goal pockets: side walls and a back wall behind each mouth
    for (const [y, back] of [[T - o, T - 34], [B + o, B + 34]] as const) {
        wall(CX - RINK.goal, y, CX - RINK.goal, back);
        wall(CX + RINK.goal, y, CX + RINK.goal, back);
        wall(CX - RINK.goal, back, CX + RINK.goal, back);
    }
    const puck = world.add({ shape: { type: 'circle', radius: RINK.puck }, x: CX, y: MID_Y, restitution: 0.9, friction: 0.02, damping: 0.12, fixedRotation: true, density: 0.6, tag: 'puck' });
    const mallet = (side: Side) => world.add({ kind: 'kinematic', shape: { type: 'circle', radius: RINK.mallet }, ...HOME[side], restitution: 0.6, friction: 0.05, tag: `mallet-${side}` });
    return { walls, puck, mallets: { player: mallet('player'), bot: mallet('bot') } };
}

/** The goal the puck is in now: `bot` = into Георги's goal (the top) = the player scored. */
export function goalOf(puck: Body): Side | null {
    if (Math.abs(puck.x - CX) > RINK.goal) return null;
    if (puck.y < T - RINK.puck * 0.6) return 'player';
    if (puck.y > B + RINK.puck * 0.6) return 'bot';
    return null;
}

/** Keeps a point in a mallet's half, on the ice. */
/** A puck squeezed between a mallet and a corner can jump over the wall: then it is nowhere on the ice. */
export const strayed = (puck: Body): boolean => puck.x < 0 || puck.x > RINK.width || puck.y < -40 || puck.y > RINK.height + 40;

export function clampToHalf(side: Side, p: { x: number; y: number }): { x: number; y: number } {
    const r = RINK.mallet;
    const top = side === 'player' ? MID_Y + r : T + r;
    const bottom = side === 'player' ? B - r : MID_Y - r;
    return { x: Math.max(L + r, Math.min(R - r, p.x)), y: Math.max(top, Math.min(bottom, p.y)) };
}

/** Moves a kinematic mallet towards `target` for one step, never faster than `maxSpeed` (its speed hits the puck). */
export function driveMallet(mallet: Body, target: { x: number; y: number }, maxSpeed: number, h: number): void {
    const dx = target.x - mallet.x;
    const dy = target.y - mallet.y;
    const dist = Math.hypot(dx, dy);
    const speed = Math.min(maxSpeed, dist / h);
    mallet.setVelocity(dist > 1e-6 ? (dx / dist) * speed : 0, dist > 1e-6 ? (dy / dist) * speed : 0, 0);
}

/** Never faster than the cap (a hard hit plus a moving mallet can add up). */
export function capPuck(puck: Body): void {
    const s = puck.speed;
    if (s > RINK.puckMax) puck.setVelocity((puck.vx / s) * RINK.puckMax, (puck.vy / s) * RINK.puckMax);
}

/** Where the puck will cross the line `y` (bouncing off the side walls), or null if it moves away from it. */
export function crossingX(puck: Body, y: number): number | null {
    if (Math.abs(puck.vy) < 1 || Math.sign(y - puck.y) !== Math.sign(puck.vy)) return null;
    const t = (y - puck.y) / puck.vy;
    const span = R - L - 2 * RINK.puck;
    let x = puck.x - L - RINK.puck + puck.vx * t;
    // unfold the bounces off the side walls
    x = ((x % (2 * span)) + 2 * span) % (2 * span);
    if (x > span) x = 2 * span - x;
    return L + RINK.puck + x;
}

/**
 * How Георги plays on each level: his mallet's top speed, how exactly he goes to the crossing point
 * (1 = exactly, less = nearer the middle, with a larger error), how hard he attacks, and from how far
 * (px from his defence line) he starts to react to a puck coming at him.
 */
export const BOT_LEVELS: Record<string, { speed: number; reaction: number; attack: number; reach: number }> = {
    easy: { speed: 400, reaction: 0.15, attack: 0.35, reach: 140 },
    medium: { speed: 600, reaction: 0.4, attack: 0.65, reach: 190 },
    hard: { speed: 1500, reaction: 1, attack: 1, reach: 1000 },
};

/**
 * Where Георги's mallet goes now: a puck coming at his goal → the point on his defence line where it will
 * cross (with a reaction error); a slow puck in his half → behind it, pushing it towards the player's goal;
 * otherwise home. `wobble` 0…1 makes him less exact.
 */
export function botTarget(puck: Body, mallet: Body, level: string, wobble: number): { x: number; y: number } {
    const s = BOT_LEVELS[level] ?? BOT_LEVELS.medium;
    const defenceY = HOME.bot.y;
    const inHalf = puck.y < MID_Y;
    if (inHalf && puck.speed < 520 * s.attack + 120 && puck.y > T + RINK.puck + 6) {
        // attack: get behind the puck on the line from the player's goal through it
        const goal = { x: CX, y: B + 20 };
        const d = Math.hypot(goal.x - puck.x, goal.y - puck.y) || 1;
        const behind = { x: puck.x - ((goal.x - puck.x) / d) * (RINK.puck + RINK.mallet - 8), y: puck.y - ((goal.y - puck.y) / d) * (RINK.puck + RINK.mallet - 8) };
        const close = Math.hypot(mallet.x - behind.x, mallet.y - behind.y) < 12;
        return clampToHalf('bot', close ? { x: puck.x, y: puck.y } : behind);
    }
    if (puck.vy < -40 && puck.y - defenceY < s.reach) {
        const x = crossingX(puck, defenceY);
        if (x !== null) return clampToHalf('bot', { x: CX + (x - CX) * s.reaction + (wobble - 0.5) * 130 * (1 - s.reaction), y: defenceY });
    }
    return clampToHalf('bot', { x: CX + (puck.x - CX) * 0.35, y: defenceY });
}

/** The puck for a new face-off in the half of `side` (who conceded serves). */
export function servePuck(puck: Body, side: Side): void {
    puck.x = CX;
    puck.y = side === 'player' ? MID_Y + 70 : MID_Y - 70;
    puck.setVelocity(0, 0, 0);
}
