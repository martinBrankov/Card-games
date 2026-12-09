/**
 * The physics of „Верижна машина“ (pure, on the physics `World`): the workshop with its walls, the pipe the
 * ball drops from, the basket (its inside a sensor), the placed parts – a plank, a spring (it throws the
 * ball back harder) and a fan (its stream pushes the ball) – and how a run ends.
 */
import { World, type Body } from '../physics';
import { SHOP, type MachineLevel, type PartKind } from './levels';

export const BALL = 9;
export const BASKET = { width: 46, height: 30, wall: 6 };

/**
 * Sizes of the parts (box), how far each tap turns them, and the turn after which a part is the same again
 * (`period`): a plank or a spring is a box that works the same upside down (half a turn), a fan blows one way
 * (a whole turn).
 */
export const PART: Record<PartKind, { w: number; h: number; turn: number; period: number }> = {
    plank: { w: 88, h: 9, turn: Math.PI / 8, period: Math.PI },
    spring: { w: 52, h: 12, turn: Math.PI / 4, period: Math.PI },
    fan: { w: 30, h: 30, turn: Math.PI / 2, period: 2 * Math.PI },
};
export const STREAM = { length: 190, width: 46, push: 1500 };
const SPRING = 1.25;
/** Still this long = stopped, s; any run ends after `LIMIT_S`. */
const STILL_S = 1.6;
const LIMIT_S = 15;

/** A part as placed: its kind, middle and turn (a fan blows along its turn: 0 = right). */
export interface Placed {
    kind: PartKind;
    x: number;
    y: number;
    angle: number;
}

export interface Shop {
    world: World;
    walls: Body[];
    basket: Body[];
    goal: Body;
    ball: Body | null;
    parts: Map<Placed, Body>;
}

export function newShop(level: MachineLevel): Shop {
    const world = new World({ gravity: { x: 0, y: 900 }, hz: 240, iterations: 10 });
    for (const x of [-10, SHOP.width + 10]) world.add({ kind: 'static', shape: { type: 'box', width: 20, height: SHOP.height * 2 }, x, y: SHOP.height / 2, friction: 0.3, restitution: 0.3, tag: 'side' });
    const walls = level.walls.map((w) => world.add({ kind: 'static', shape: { type: 'box', width: w.w, height: w.h }, x: w.x, y: w.y, angle: w.angle ?? 0, friction: 0.4, restitution: 0.2, tag: 'wall' }));
    const { x, y } = level.basket;
    const basket = [
        world.add({ kind: 'static', shape: { type: 'box', width: BASKET.width + 2 * BASKET.wall, height: BASKET.wall }, x, y: y - BASKET.wall / 2, friction: 0.6, restitution: 0.1, tag: 'basket' }),
        world.add({ kind: 'static', shape: { type: 'box', width: BASKET.wall, height: BASKET.height }, x: x - BASKET.width / 2 - BASKET.wall / 2, y: y - BASKET.height / 2, friction: 0.6, restitution: 0.1, tag: 'basket' }),
        world.add({ kind: 'static', shape: { type: 'box', width: BASKET.wall, height: BASKET.height }, x: x + BASKET.width / 2 + BASKET.wall / 2, y: y - BASKET.height / 2, friction: 0.6, restitution: 0.1, tag: 'basket' }),
    ];
    const goal = world.add({ kind: 'static', shape: { type: 'box', width: BASKET.width - 6, height: BASKET.height - BASKET.wall - 4 }, x, y: y - BASKET.wall - (BASKET.height - BASKET.wall) / 2, sensor: true, tag: 'goal' });
    const shop: Shop = { world, walls, basket, goal, ball: null, parts: new Map() };
    // the fans' streams push the ball
    world.forces = (body, h) => {
        if (body.tag !== 'ball') return;
        for (const part of shop.parts.keys()) {
            if (part.kind !== 'fan') continue;
            const ax = Math.cos(part.angle);
            const ay = Math.sin(part.angle);
            const dx = body.x - part.x;
            const dy = body.y - part.y;
            const along = dx * ax + dy * ay;
            const across = Math.abs(-dx * ay + dy * ax);
            if (along < 0 || along > STREAM.length || across > STREAM.width / 2) continue;
            const k = STREAM.push * (1 - along / STREAM.length) * h;
            body.vx += ax * k;
            body.vy += ay * k;
        }
    };
    return shop;
}

/**
 * The part's angle brought into (-period / 2, period / 2]: a plank or a spring half a turn on is the same
 * part, so it is kept the right way up (its picture never ends upside down).
 */
export function settle(kind: PartKind, angle: number): number {
    const period = PART[kind].period;
    const a = angle - Math.round(angle / period) * period;
    return a <= -period / 2 + 1e-9 ? a + period : a;
}

/** Puts a part into the workshop (a static body). */
export function placePart(shop: Shop, part: Placed): Body {
    const size = PART[part.kind];
    const body = shop.world.add({ kind: 'static', shape: { type: 'box', width: size.w, height: size.h }, x: part.x, y: part.y, angle: part.angle, friction: part.kind === 'plank' ? 0.4 : 0.3, restitution: part.kind === 'spring' ? SPRING : 0.15, tag: part.kind });
    shop.parts.set(part, body);
    return body;
}

export function removePart(shop: Shop, part: Placed): void {
    const body = shop.parts.get(part);
    if (body) shop.world.remove(body);
    shop.parts.delete(part);
}

/** Whether a part may go there: inside the workshop (above the box), not on a wall, the basket, the pipe or another part. */
export function fits(shop: Shop, level: MachineLevel, part: Placed, ignore: Placed | null = null): boolean {
    const size = PART[part.kind];
    const r = Math.hypot(size.w, size.h) / 2;
    const reach = Math.max(size.w, size.h) / 2;
    if (part.x < 6 || part.x > SHOP.width - 6 || part.y - size.h / 2 < 50 || part.y + reach * Math.abs(Math.sin(part.angle)) > SHOP.tray - 6) return false;
    if (Math.hypot(part.x - level.pipe.x, part.y - level.pipe.y) < r + 22) return false;
    const near = (b: Body) => Math.hypot(b.x - part.x, b.y - part.y);
    for (const [other, body] of shop.parts) if (other !== ignore && near(body) < (r + Math.hypot(PART[other.kind].w, PART[other.kind].h) / 2) * 0.55) return false;
    for (const body of shop.basket) if (near(body) < r * 0.6 + 16) return false;
    for (const wall of shop.walls) if (near(wall) < 12) return false;
    return true;
}

/** The ball out of the pipe. */
export function dropBall(shop: Shop, level: MachineLevel): Body {
    if (shop.ball) shop.world.remove(shop.ball);
    shop.ball = shop.world.add({ shape: { type: 'circle', radius: BALL }, x: level.pipe.x, y: level.pipe.y + 14, vx: level.push, density: 1, friction: 0.4, restitution: 0.3, tag: 'ball' });
    return shop.ball;
}

export type RunResult = 'basket' | 'fell' | 'stopped' | null;

/** Watches one run of the machine. */
export class Run {
    private still = 0;
    private time = 0;

    constructor(private readonly shop: Shop) {}

    update(dt: number, sensors: { sensor: Body; body: Body }[]): RunResult {
        const ball = this.shop.ball;
        if (!ball) return null;
        this.time += dt;
        if (sensors.some((s) => s.body === ball && s.sensor === this.shop.goal)) return 'basket';
        if (ball.y > SHOP.tray + 10) return 'fell';
        this.still = ball.speed < 6 ? this.still + dt : 0;
        if (this.still > STILL_S || this.time > LIMIT_S) return 'stopped';
        return null;
    }
}

/** A run from the parts as placed (simulations): how it ended. */
export function tryMachine(level: MachineLevel, parts: Placed[], seconds = 16): RunResult {
    const shop = newShop(level);
    for (const part of parts) placePart(shop, part);
    dropBall(shop, level);
    const run = new Run(shop);
    for (let i = 0; i < 60 * seconds; i++) {
        const result = run.update(1 / 60, shop.world.step(1 / 60).sensors);
        if (result) return result;
    }
    return null;
}
