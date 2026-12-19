import { Graphics } from 'pixi.js';
import type { Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

interface Point { x: number; y: number }
interface Flight {
    start: Point;
    end: Point;
    /** Time since launch in seconds, and duration to impact. */
    time: number;
    duration: number;
    scale: number;
    mountScale: number;
    hit: boolean;
    muzzle: boolean;
    arc: number;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** Project a ballistic arc in the current camera, including the trail's older samples. */
export class NavalShot extends Component<object, { frame: Flight | null }> {
    private readonly ink = new Graphics();
    private frame: Flight | null = null;

    constructor(settings?: Settings<object>, context?: ComponentContext) {
        super('NavalShot', {}, settings, context);
        this.eventMode = 'none';
        this.addChild(this.ink);
        this.onCommand('frame', frame => {
            this.frame = frame;
            this.render();
        });
        this.render();
    }

    protected render(): void {
        this.ink.clear();
        if (this.frame) this.drawFlight(this.frame);
    }

    private drawFlight(f: Flight): void {
        const { start, end, time, duration, scale: k } = f;
        const g = this.ink;
        const sample = (t: number) => ({
            x: start.x + (end.x - start.x) * t,
            y: start.y + (end.y - start.y) * t - f.arc * 4 * t * (1 - t),
        });
        if (f.muzzle && time > -0.5 && time < 0.34) {
            const turn = clamp((time + 0.5) / 0.42);
            const aim = Math.atan2(end.x - start.x, start.y - end.y);
            const angle = aim + (1 - turn) ** 2 * 1.1;
            const dx = Math.sin(angle), dy = -Math.cos(angle);
            const unit = f.mountScale;
            const alpha = clamp((time + 0.5) * 10) * clamp((0.34 - time) * 6);
            const length = (13 - 3.5 * Math.sin(Math.PI * clamp(time / 0.2))) * unit;
            // Twin barrels pivot on the deck. Recoil is in ship space, independent of the camera zoom.
            for (const side of [-1, 1]) {
                const x = start.x - dy * side * 1.75 * unit;
                const y = start.y + dx * side * 1.75 * unit;
                for (const [width, color] of [[3.1, 0x191c20], [1.9, 0xa39b8d], [0.7, 0xffedc4]]) {
                    g.moveTo(x, y).lineTo(x + dx * length, y + dy * length).stroke({ width: unit * width, color, alpha });
                }
            }
            g.circle(start.x, start.y, 5.1 * unit).fill({ color: 0x3e3832, alpha }).stroke({ color: 0xdcb880, width: 0.8 * unit, alpha });
            g.circle(start.x - unit, start.y - unit, 3.1 * unit).fill({ color: 0x847769, alpha });
            if (time >= 0) this.burst({ x: start.x + dx * length, y: start.y + dy * length }, time / 0.34, k, true);
        }
        if (time < 0) return;
        const t = time / duration;
        if (t <= 1) {
            const p = sample(t);
            const size = k * (1 + 0.65 * Math.sin(Math.PI * t));
            const angle = Math.atan2(end.y - start.y - 4 * f.arc * (1 - 2 * t), end.x - start.x);
            const dx = Math.cos(angle), dy = Math.sin(angle);
            const shadowY = p.y + f.arc * 4 * t * (1 - t);
            g.ellipse(p.x, shadowY, size * 4, size * 2.5).fill({ color: 0x001526, alpha: 0.45 });
            for (let j = 14; j > 0; j--) {
                const u = t - j * 0.012;
                if (u < 0) continue;
                const a = sample(u), b = sample(u + 0.012);
                const heat = 1 - j / 15;
                g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: (2 + 5 * heat) * size, color: 0xff932d, alpha: heat * 0.65, cap: 'round' });
                g.circle(a.x + Math.sin(j * 3) * size, a.y, (6 - heat * 4) * size).fill({ color: 0xffeed1, alpha: heat * 0.4 });
            }
            for (const [radius, alpha] of [[15, 0.12], [10, 0.28], [6, 0.85]]) {
                g.circle(p.x, p.y, radius * size).fill({ color: 0xffb12c, alpha });
            }
            const shell = (width: number, color: number) => g.moveTo(p.x - dx * 6 * size, p.y - dy * 6 * size)
                .lineTo(p.x + dx * 5 * size, p.y + dy * 5 * size).stroke({ color, width: width * size, cap: 'round' });
            shell(7, 0x49240e);
            shell(5, 0xf6b64e);
            shell(2, 0xfffbdf);
        } else if (time - duration < 0.64) this.burst(end, (time - duration) / 0.64, k, f.hit);
    }

    private burst(p: Point, t: number, k: number, fire: boolean): void {
        const g = this.ink;
        const a = clamp(1 - t);
        const r = k * (1 - a * a);
        const light = fire ? 0xffc457 : 0xb5f5ff;
        for (const lag of [0, 0.22]) {
            if (t < lag) continue;
            g.circle(p.x, p.y, 47 * k * (t - lag)).stroke({ color: light, width: 3 * k * a, alpha: a });
        }
        for (let i = 0; i < 22; i++) {
            const angle = i * 2.4;
            const travel = (19 + (i * 13) % 35) * r;
            const x = p.x + Math.cos(angle) * travel;
            const y = p.y + Math.sin(angle) * travel * 0.7 - 76 * k * t * (1 - t);
            if (i % 3 === 0) g.circle(x, y, (4 + 8 * t) * k).fill({ color: fire ? 0x393341 : 0xe9ffff, alpha: 0.55 * a });
            else g.moveTo(x, y).lineTo(x - Math.cos(angle) * 7 * k * a, y - Math.sin(angle) * 7 * k * a)
                .stroke({ width: k * (1 + i % 3), color: i % 2 ? light : 0xffffff, alpha: a, cap: 'round' });
        }
        g.circle(p.x, p.y, 32 * k * a).fill({ color: fire ? 0xff6017 : 0x52dafa, alpha: 0.7 * a });
        g.circle(p.x, p.y, 18 * k * a).fill({ color: 0xfff9d9, alpha: a });
    }
}
