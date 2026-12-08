/**
 * The physics of „Начертай пътя“ (pure, on the physics `World`): a page with its walls, spikes and cup
 * (its inside a sensor), the ball, the player's lines (each piece a static capsule), and how a roll ends.
 */
import { World, type Body } from '../physics';
import type { Vec } from '../physics/vec';
import { PAGE, type DrawLevel } from './levels';

export const BALL = 9;
/** A line's half thickness, px; pieces are at least this long. */
export const LINE = 3;
export const PIECE = 8;
/** The cup: inner width, wall height, thickness. */
export const CUP = { width: 44, height: 28, wall: 6 };
const PUSH = 90;
/** Still this long (not in the cup) = stopped, s; any roll ends after `LIMIT_S`. */
const STILL_S = 1.6;
const LIMIT_S = 15;

export interface Page {
    world: World;
    ball: Body;
    walls: Body[];
    spikes: Body[];
    cup: Body[];
    goal: Body;
}

export function newPage(level: DrawLevel): Page {
    const world = new World({ gravity: { x: 0, y: 900 }, hz: 240, iterations: 10 });
    // the page's sides: the ball bounces back from them
    for (const x of [-10, PAGE.width + 10]) world.add({ kind: 'static', shape: { type: 'box', width: 20, height: PAGE.height * 2 }, x, y: PAGE.height / 2, friction: 0.3, restitution: 0.3, tag: 'side' });
    const walls = level.walls.map((w) => world.add({ kind: 'static', shape: { type: 'box', width: w.w, height: w.h }, x: w.x, y: w.y, angle: w.angle ?? 0, friction: 0.5, restitution: 0.2, tag: 'wall' }));
    const spikes = level.spikes.map((s) => world.add({ kind: 'static', shape: { type: 'box', width: s.w, height: s.h }, x: s.x, y: s.y, sensor: true, tag: 'spikes' }));
    const { x, y } = level.cup;
    const cup = [
        world.add({ kind: 'static', shape: { type: 'box', width: CUP.width + 2 * CUP.wall, height: CUP.wall }, x, y: y - CUP.wall / 2, friction: 0.6, restitution: 0.1, tag: 'cup' }),
        world.add({ kind: 'static', shape: { type: 'box', width: CUP.wall, height: CUP.height }, x: x - CUP.width / 2 - CUP.wall / 2, y: y - CUP.height / 2, friction: 0.6, restitution: 0.1, tag: 'cup' }),
        world.add({ kind: 'static', shape: { type: 'box', width: CUP.wall, height: CUP.height }, x: x + CUP.width / 2 + CUP.wall / 2, y: y - CUP.height / 2, friction: 0.6, restitution: 0.1, tag: 'cup' }),
    ];
    const goal = world.add({ kind: 'static', shape: { type: 'box', width: CUP.width - 6, height: CUP.height - CUP.wall - 4 }, x, y: y - CUP.wall - (CUP.height - CUP.wall) / 2, sensor: true, tag: 'goal' });
    const ball = world.add({ kind: 'static', shape: { type: 'circle', radius: BALL }, x: level.ball.x, y: level.ball.y, tag: 'ball' });
    return { world, ball, walls, spikes, cup, goal };
}

/** The ball let go: a dynamic ball in its place, pushed sideways. */
export function release(page: Page, level: DrawLevel): Body {
    page.world.remove(page.ball);
    page.ball = page.world.add({ shape: { type: 'circle', radius: BALL }, x: level.ball.x, y: level.ball.y, vx: PUSH * level.push, density: 1, friction: 0.4, restitution: 0.25, tag: 'ball' });
    return page.ball;
}

/** A piece of a line from `a` to `b` (a static capsule). */
export function addPiece(world: World, a: Vec, b: Vec): Body {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return world.add({ kind: 'static', shape: { type: 'capsule', length, radius: LINE }, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle: Math.atan2(b.y - a.y, b.x - a.x), friction: 0.5, restitution: 0.1, tag: 'line' });
}

export type RollResult = 'cup' | 'spikes' | 'fell' | 'stopped' | null;

/** Watches one roll. */
export class Roll {
    private still = 0;
    private time = 0;

    constructor(private readonly page: Page) {}

    update(dt: number, sensors: { sensor: Body; body: Body }[]): RollResult {
        const ball = this.page.ball;
        this.time += dt;
        for (const s of sensors) {
            if (s.body !== ball) continue;
            if (s.sensor === this.page.goal) return 'cup';
            if (s.sensor.tag === 'spikes') return 'spikes';
        }
        if (ball.y > PAGE.height + 30 || ball.x < -30 || ball.x > PAGE.width + 30) return 'fell';
        this.still = ball.speed < 6 ? this.still + dt : 0;
        if (this.still > STILL_S || this.time > LIMIT_S) return 'stopped';
        return null;
    }
}
