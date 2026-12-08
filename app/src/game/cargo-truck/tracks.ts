/**
 * The six roads of „Камион с товар“ (pure data): the ground as a line of points (hills, bumps, rocks),
 * water in the gaps, plank bridges over them, the finish. Built from a few shapes so they stay readable.
 */
import type { Vec } from '../physics/vec';

/** A plank bridge hanging between two ground points (it sags under the truck). */
export interface PlankBridge {
    from: Vec;
    to: Vec;
    planks: number;
}

export interface Track {
    name: string;
    /** The ground, left to right (y down). */
    ground: Vec[];
    /** Water surfaces: from x to x at height y (below the ground line there is water). */
    water: { x0: number; x1: number; y: number }[];
    bridges: PlankBridge[];
    /** The truck has delivered when its front passes this x. */
    finish: number;
    /** The track's length (the camera stops there). */
    length: number;
    /** Crates on the bed: three side by side, more on top of them. */
    crates: number;
}

/** The level ground's height. */
export const LEVEL = 330;

/** A road being written from left to right. */
class Road {
    readonly points: Vec[] = [];
    readonly water: Track['water'] = [];
    readonly bridges: PlankBridge[] = [];

    constructor(y = LEVEL) {
        this.points.push({ x: -40, y }, { x: 120, y });
    }

    private get end(): Vec {
        return this.points[this.points.length - 1];
    }

    /** Straight on (to a new height) over `dx`. */
    to(dx: number, dy = 0): this {
        this.points.push({ x: this.end.x + dx, y: this.end.y + dy });
        return this;
    }

    /** A smooth hill (up then down, `height` > 0 up) over `width`, in steps. */
    hill(width: number, height: number, steps = 10): this {
        const { x, y } = this.end;
        for (let i = 1; i <= steps; i++) this.points.push({ x: x + (width * i) / steps, y: y - height * Math.sin((Math.PI * i) / steps) });
        return this;
    }

    /** Small bumps (rocks) over `width`. */
    bumps(width: number, height: number, count: number): this {
        const step = width / (count * 2);
        for (let i = 0; i < count; i++) this.to(step, -height).to(step, height);
        return this;
    }

    /** A step down of `h` px (a ledge). */
    drop(h: number): this {
        return this.to(3, h);
    }

    /** A log or a rock across the road: a round bump of radius `r`. */
    log(r: number, steps = 8): this {
        const { x, y } = this.end;
        for (let i = 1; i <= steps; i++) {
            const a = Math.PI - (Math.PI * i) / steps;
            this.points.push({ x: x + r + Math.cos(a) * r, y: y - Math.sin(a) * r * 0.8 });
        }
        return this;
    }

    /** A gap with water `depth` below, bridged by planks (or not). */
    gap(width: number, depth: number, planks = 0): this {
        const left = { ...this.end };
        this.to(4, depth).to(width - 8, 0).to(4, -depth);
        const right = { ...this.end };
        this.water.push({ x0: left.x, x1: right.x, y: left.y + depth * 0.45 });
        if (planks) this.bridges.push({ from: left, to: right, planks });
        return this;
    }

    done(name: string, crates: number, tail = 260): Track {
        this.to(tail);
        const length = this.end.x;
        this.to(200);
        return { name, ground: this.points, water: this.water, bridges: this.bridges, finish: length - 120, length, crates };
    }
}

export const TRACKS: Track[] = [
    new Road().to(80).hill(220, 26).to(60).hill(260, 38).to(80).hill(200, 22).to(60).done('Поляна', 3),
    new Road().to(60).hill(260, 50).to(40).hill(280, 58).to(30).hill(160, 34).to(40).hill(200, 36).done('Хълмове', 4),
    new Road().to(80).hill(200, 30).to(40).log(8).to(60).gap(150, 90, 8).to(60).log(8).to(60).hill(160, 40).to(40).done('Мостче', 4),
    new Road().to(60).bumps(260, 8, 6).to(60).hill(160, 40).drop(14).to(60).bumps(240, 9, 5).to(40).log(8).to(30).done('Камъни', 5),
    new Road().to(40).to(140, -60).to(30).drop(20).to(60).to(120, 60).to(40).to(120, -50).to(20).drop(22).to(60).log(8).to(60).done('Стръмно', 5),
    new Road().to(60).hill(140, 34).to(30).gap(240, 110, 12).to(40).bumps(160, 8, 4).drop(16).to(40).gap(130, 80, 6).to(40).log(8).to(60).done('Висящ мост', 5),
];
