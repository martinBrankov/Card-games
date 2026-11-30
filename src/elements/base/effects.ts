import { Container, Graphics, Text, Ticker } from 'pixi.js';
import { ease, tween } from './tween';
import { mixColor } from './color';
import { DEFAULT_THEME as theme } from './theme';

export interface ConfettiOptions {
    /** Burst origin in `layer` coordinates. */
    x: number;
    y: number;
    /** Number of pieces. Default 90. */
    count?: number;
    /** Launch speed. Default 9. */
    power?: number;
    colors?: number[];
    /** ms until everything is gone. Default 2600. */
    duration?: number;
}

const CONFETTI_COLORS = [0xf5b642, 0xf06a67, 0x6ea2f8, 0x81c784, 0xba68c8, 0x4fc3f7, 0xffffff];

/** Burst of confetti that falls with gravity and fades out. Resolves when done. */
export function confetti(layer: Container, options: ConfettiOptions): Promise<void> {
    const count = options.count ?? 90;
    const power = options.power ?? 9;
    const colors = options.colors ?? CONFETTI_COLORS;
    const duration = options.duration ?? 2600;
    const box = new Container({ label: 'confetti' });
    box.eventMode = 'none';
    layer.addChild(box);

    type P = { g: Graphics; vx: number; vy: number; vr: number; wobble: number };
    const parts: P[] = [];
    for (let i = 0; i < count; i++) {
        const g = new Graphics();
        const w = 6 + Math.random() * 6;
        const h = 3 + Math.random() * 5;
        g.rect(-w / 2, -h / 2, w, h).fill(colors[i % colors.length]);
        g.position.set(options.x, options.y);
        g.rotation = Math.random() * Math.PI;
        box.addChild(g);
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
        const speed = power * (0.45 + Math.random() * 0.75);
        parts.push({ g, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vr: (Math.random() - 0.5) * 0.4, wobble: Math.random() * 10 });
    }

    return new Promise((resolve) => {
        let t = 0;
        const finish = () => {
            Ticker.shared.remove(step);
            if (!box.destroyed) box.destroy({ children: true });
            resolve();
        };
        const step = (ticker: Ticker) => {
            if (box.destroyed) return finish(); // the layer was torn down mid-flight
            const dt = ticker.deltaMS / 16.67;
            t += ticker.deltaMS;
            for (const p of parts) {
                p.vy += 0.32 * dt; // gravity
                p.vx *= Math.pow(0.985, dt); // air
                p.vy *= Math.pow(0.985, dt);
                p.g.x += (p.vx + Math.sin(t / 120 + p.wobble) * 0.6) * dt;
                p.g.y += p.vy * dt;
                p.g.rotation += p.vr * dt;
                p.g.scale.y = Math.cos(t / 90 + p.wobble); // flutter
            }
            box.alpha = t > duration * 0.7 ? Math.max(0, 1 - (t - duration * 0.7) / (duration * 0.3)) : 1;
            if (t >= duration) finish();
        };
        Ticker.shared.add(step);
    });
}

/** Shake a container left-right (wrong move, error…). */
export function shake(target: Container, options: { intensity?: number; duration?: number } = {}): Promise<void> {
    const intensity = options.intensity ?? 8;
    const duration = options.duration ?? 400;
    const baseX = target.x;
    const state = { t: 0 };
    return tween(state, { t: 1 }, duration, ease.linear, () => {
        if (target.destroyed) return;
        const decay = 1 - state.t;
        target.x = baseX + Math.sin(state.t * Math.PI * 10) * intensity * decay;
    }).done.then(() => {
        if (!target.destroyed) target.x = baseX;
    });
}

/** Tint a container with a color for a moment, then back to normal. */
export function flash(target: Container, options: { color?: number; duration?: number } = {}): Promise<void> {
    const color = options.color ?? theme.error;
    const duration = options.duration ?? 450;
    const state = { t: 0 };
    return tween(state, { t: 1 }, duration, ease.inQuad, () => {
        if (!target.destroyed) target.tint = mixColor(color, 0xffffff, state.t);
    }).done.then(() => {
        if (!target.destroyed) target.tint = 0xffffff;
    });
}

/** Quick scale bounce to draw attention. */
export function pop(target: Container, amount = 1.2): Promise<void> {
    const sx = target.scale.x;
    const sy = target.scale.y;
    target.scale.set(sx * amount, sy * amount);
    return tween(target.scale, { x: sx, y: sy }, 280, ease.outBack).done;
}

/** Text that floats up and fades, e.g. "+10" over a player. Position in `layer` coordinates. */
export function floatText(
    layer: Container,
    text: string,
    x: number,
    y: number,
    options: { color?: number; size?: number; rise?: number; duration?: number } = {},
): Promise<void> {
    const t = new Text({
        text,
        style: {
            fontFamily: theme.font,
            fontWeight: '800',
            fontSize: options.size ?? 26,
            fill: options.color ?? theme.accent,
            stroke: { color: 0x000000, width: 4 },
        },
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    t.eventMode = 'none';
    layer.addChild(t);
    const duration = options.duration ?? 900;
    t.scale.set(0.6);
    tween(t.scale, { x: 1, y: 1 }, 200, ease.outBack);
    return Promise.all([
        tween(t, { y: y - (options.rise ?? 60) }, duration, ease.outQuad).done,
        tween(t, { alpha: 0 }, duration, ease.inQuad).done,
    ]).then(() => {
        if (!t.destroyed) t.destroy();
    });
}
