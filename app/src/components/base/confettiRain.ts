import { Container, Graphics, Ticker } from 'pixi.js';

const BITS = 36;

export interface ConfettiRain {
    /** The strip it falls in: this wide, from `top` down to `bottom`. */
    width: number;
    top: number;
    bottom: number;
    colours: readonly number[];
    /** The slowest bit, px/s. */
    speed: number;
    /** How long it lasts, ms. */
    duration: number;
}

/** Confetti falling over a children's board when a round ends well. It goes by itself, also when the board is destroyed. */
export function confettiRain(layer: Container, { width, top, bottom, colours, speed, duration }: ConfettiRain): void {
    const bits = Array.from({ length: BITS }, (_, k) => {
        const g = new Graphics().rect(-4, -2.5, 8, 5).fill(colours[k % colours.length]);
        g.position.set(20 + ((k * 97) % (width - 40)), top - 10 - ((k * 53) % 60));
        g.rotation = k;
        layer.addChild(g);
        return { g, vx: ((k % 7) - 3) * 12, vy: speed + ((k * 31) % 120), spin: ((k % 5) - 2) * 3 };
    });
    let age = 0;
    const step = (ticker: Ticker) => {
        const dt = ticker.deltaMS / 1000;
        age += ticker.deltaMS;
        const alpha = Math.max(0, 1 - Math.max(0, age - duration * 0.6) / (duration * 0.4));
        for (const { g, vx, vy, spin } of bits) {
            if (g.destroyed) continue;
            g.x += vx * dt;
            g.y += vy * dt;
            g.rotation += spin * dt;
            g.alpha = g.y > bottom ? 0 : alpha;
        }
        if (age >= duration || layer.destroyed) {
            Ticker.shared.remove(step);
            for (const { g } of bits) if (!g.destroyed) g.destroy();
        }
    };
    Ticker.shared.add(step);
}
