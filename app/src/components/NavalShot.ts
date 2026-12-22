import { FillGradient, Graphics } from 'pixi.js';
import type { Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

interface Point { x: number; y: number }
/** How a shell looks: body length / radius / nose, fins, bands, paint, glow and trail length. */
export interface ShellLook {
    length: number;
    radius: number;
    nose: number;
    fins: number;
    bands: number;
    paint: number;
    glow: number;
    trail: number;
}
export interface NavalShotConfig {
    /** One shell per fleet slot (slots stay fixed even when a damaged ship drops out of rotation). */
    rounds: ShellLook[];
    /** The shell fired from the shore (no ship). */
    shore: ShellLook;
}
const DEFAULTS: NavalShotConfig = {
    rounds: [
        { length: 41, radius: 7, nose: 15, fins: 0, bands: 3, paint: 0xf33718, glow: 0xff7623, trail: 18 },
        { length: 43, radius: 5, nose: 21, fins: 0, bands: 2, paint: 0x2384ee, glow: 0x6acaff, trail: 15 },
        { length: 33, radius: 6, nose: 10, fins: 0, bands: 1, paint: 0xffb20c, glow: 0xffd450, trail: 12 },
        { length: 36, radius: 4.5, nose: 14, fins: 5, bands: 1, paint: 0x16bd8a, glow: 0x55ffca, trail: 16 },
        { length: 27, radius: 4, nose: 11, fins: 3, bands: 2, paint: 0xb368ff, glow: 0xd599ff, trail: 9 },
    ],
    shore: { length: 35, radius: 5.5, nose: 13, fins: 0, bands: 2, paint: 0xb8c9da, glow: 0xffae38, trail: 14 },
};

interface Flight {
    slot: number | null;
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
export class NavalShot extends Component<NavalShotConfig, { frame: Flight | null }> {
    private readonly ink = new Graphics();
    private readonly shells = new Map<ShellLook, Graphics>();
    private frame: Flight | null = null;

    /** Cache each profile once. The nose is the pivot at (0, 0). */
    private shellFor(round: ShellLook): Graphics {
        const cached = this.shells.get(round);
        if (cached) return cached;
        const g = new Graphics();
        this.shells.set(round, g);
        this.addChild(g);
        const metal = (colors: number[]) => {
            const gradient = new FillGradient({
                type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
                colorStops: colors.map((color, i) => ({ color, offset: [0, 0.26, 0.47, 0.82, 1][i] })),
            });
            g.once('destroyed', () => gradient.destroy());
            return gradient;
        };
        const steel = metal([0x455b70, 0xe9f7ff, 0x7d93a3, 0x172334, 0x66798a]);
        const copper = metal([0xd57522, 0xfff1ab, 0xf3a340, 0x813611, 0xffcb72]);
        const { length: l, radius: r, nose: n, fins, bands, paint } = round;
        const enamel = metal([0x22293a, 0xffffff, paint, 0x18202d, paint]);
        const tip = () => g.moveTo(-n, -r).bezierCurveTo(-n * 0.55, -r, -2, -r * 0.48, 0, 0)
            .bezierCurveTo(-2, r * 0.48, -n * 0.55, r, -n, r).closePath();
        if (fins) {
            for (const sign of [-1, 1]) {
                g.poly([-l, 0, -l - 1, sign * (r + fins), -l + 4, sign * (r + fins), -l + 13, 0])
                    .fill(paint).stroke({ width: 0.8, color: 0xffedc4 });
            }
        }
        g.roundRect(-l, -r, l - n + 2, r * 2, 1.5).fill(steel).stroke({ color: 0x121c28, width: 1.2 });
        tip().fill(paint).stroke({ color: 0xffedcf, width: 0.8 });
        tip().fill({ fill: enamel, alpha: 0.52 });
        g.poly([-3, -r * 0.4, 0, 0, -3, r * 0.4]).fill(copper);
        for (let i = 0; i < bands; i++) {
            g.rect(-l + 1 + i * 4, -r, 2.4, r * 2).fill(copper).stroke({ width: 0.45, color: 0x432513 });
        }
        g.rect(-n - 4, -r, 4, r * 2).fill(paint);
        g.rect(-n - 1, -r, 1.5, r * 2).fill(copper);
        return g;
    }

    constructor(settings?: Settings<NavalShotConfig>, context?: ComponentContext) {
        super('NavalShot', DEFAULTS, settings, context);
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
        for (const shell of this.shells.values()) shell.visible = false;
        if (this.frame) this.drawFlight(this.frame);
    }

    private drawFlight(f: Flight): void {
        const { start, end, time, duration, scale: k } = f;
        const g = this.ink;
        const sample = (t: number) => ({
            x: start.x + (end.x - start.x) * t,
            y: start.y + (end.y - start.y) * t - f.arc * 4 * t * (1 - t),
        });
        if (f.muzzle && time > -1.05 && time < 0.34) {
            const turn = clamp((time + 1.05) / 0.6);
            const aim = Math.atan2(end.x - start.x, start.y - end.y);
            const angle = aim + (1 - turn) ** 2 * 1.1;
            const dx = Math.sin(angle), dy = -Math.cos(angle);
            const unit = f.mountScale;
            const alpha = clamp((time + 1.05) * 10) * clamp((0.34 - time) * 6);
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
            const size = k * (0.91 + 0.61 * Math.sin(Math.PI * t));
            const angle = Math.atan2(end.y - start.y - 4 * f.arc * (1 - 2 * t), end.x - start.x);
            const dx = Math.cos(angle), dy = Math.sin(angle);
            // The base leaves the muzzle, then the tip reaches the exact target at impact.
            const round = f.slot === null ? this.config.shore : this.config.rounds[f.slot] ?? this.config.shore;
            const shell = this.shellFor(round);
            const length = round.length * size;
            const tail = { x: p.x - dx * length * t, y: p.y - dy * length * t };
            shell.visible = true;
            shell.position.set(tail.x + dx * length, tail.y + dy * length);
            shell.rotation = angle;
            shell.scale.set(size);
            const shadowY = p.y + f.arc * 4 * t * (1 - t);
            g.ellipse(p.x, shadowY, size * 4, size * 2.5).fill({ color: 0x001526, alpha: 0.45 });
            for (let j = round.trail; j > 0; j--) {
                const u = t - j * 0.012;
                if (u < 0) continue;
                const a = sample(u);
                const heat = 1 - j / (round.trail + 1);
                g.circle(tail.x + a.x - p.x + Math.sin(j * 3) * size, tail.y + a.y - p.y, (6 - heat * 4) * size)
                    .fill({ color: round.glow, alpha: heat * 0.5 });
            }
            for (const [radius, alpha] of [[9, 0.15], [6, 0.36], [3, 0.9]]) {
                g.circle(tail.x, tail.y, radius * size).fill({ color: round.glow, alpha });
            }
            g.moveTo(tail.x, tail.y).lineTo(tail.x - dx * 9 * size, tail.y - dy * 9 * size)
                .stroke({ width: 2.3 * size, color: 0xfff5dc, alpha: 0.85, cap: 'round' });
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
