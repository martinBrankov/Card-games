import { bridgeAt, floorAt } from './sprintTrack';
import { slidePose } from './slidePose';
import type { SprintState } from './SprintView';

// Perspective renderer for devices that cannot allocate a second WebGL context.
// World distances, lane indices and obstacle heights come from the same simulation.
export class SprintCanvas {
    readonly canvas = document.createElement('canvas');
    private g = this.canvas.getContext('2d', { alpha: false })!;
    private readonly coin = new Image();
    constructor(models = '') {
        if (models) this.coin.src = models + '../gold/games/forest-sprint/coin@2x.webp';
    }
    resize(w: number, h: number) {
        const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(800000 / (w * h)));
        this.canvas.width = Math.round(w * scale);
        this.canvas.height = Math.round(h * scale);
    }
    destroy() {
        this.canvas.width = this.canvas.height = 1;
    }
    /** Where a thing of the track is on the picture (parts of its width and height), and how big a metre is there. */
    project(s: SprintState, at: number, lane: number, height: number) {
        const { width: w, height: h } = this.canvas;
        const d = at - s.distance, k = 8 / (8 + d), u = Math.min(w / 7.8, h / 7.5) * k;
        const x = w / 2 + u * (-s.x * 1.35 + Math.sin((s.distance + d * 0.32) * 0.041) * Math.min(1, (d * d) / 1300) * 6 + lane * 2.35);
        return { x: x / w, y: 0.31 + 0.46 * k - ((height - s.cameraFloor) * u) / h, unit: u / w };
    }
    draw(s: SprintState, t: number) {
        const g = this.g,
            { width: w, height: h } = this.canvas;
        const horizon = h * 0.31,
            unit = Math.min(w / 7.8, h / 7.5);
        const scale = (d: number) => 8 / (8 + d);
        const mid = (d: number) =>
            w / 2 + unit * scale(d) * (-s.x * 1.35 + Math.sin((s.distance + d * 0.32) * 0.041) * Math.min(1, (d * d) / 1300) * 6);
        const ground = (d: number) => horizon + (h * 0.46 + s.cameraFloor * unit) * scale(d);
        const poly = (colour: string, ...a: number[]) => {
            g.fillStyle = colour;
            g.beginPath();
            g.moveTo(a[0], a[1]);
            for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
            g.closePath();
            g.fill();
        };
        const oval = (colour: string, x: number, y: number, rx: number, ry: number) => {
            g.fillStyle = colour;
            g.beginPath();
            g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
            g.fill();
        };
        const sky = g.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, '#51befe');
        sky.addColorStop(1, '#ffecbb');
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        oval('#fff9cd', w * 0.74, h * 0.17, h * 0.055, h * 0.055);
        for (let i = -1; i <= 6; i++) {
            const x = i * w * 0.2,
                y = h * (0.1 + 0.08 * Math.sin(i * 53));
            poly('#78b3be', x - w * 0.24, horizon, x, y, x + w * 0.24, horizon);
            poly('#f6fffb', x - w * 0.06, y + (horizon - y) * 0.25, x, y, x + w * 0.06, y + (horizon - y) * 0.25);
        }
        g.fillStyle = '#809b37';
        g.fillRect(0, horizon, w, h);
        for (let i = 0; i < 38; i++) {
            const x = (i * w) / 36,
                base = horizon + h * 0.045;
            poly(i % 2 ? '#2a7660' : '#41915b', x - w * 0.045, base, x, horizon - h * (0.035 + 0.06 * Math.cos(i * 13.4)), x + w * 0.045, base);
        }
        for (let i = Math.floor(s.distance / 2) + 45; i >= Math.floor(s.distance / 2) - 2; i--) {
            const d = i * 2 - s.distance;
            const a = mid(d),
                b = mid(d + 2),
                u = unit * scale(d),
                v = unit * scale(d + 2),
                y = ground(d),
                z = ground(d + 2);
            const strip = (l: number, r: number, c: string) => poly(c, a + l * u, y + 1, b + l * v, z, b + r * v, z, a + r * u, y + 1);
            strip(-3.7, 3.7, i % 2 ? '#e8ad66' : '#f5bf7c');
            for (const k of [-1, 1]) {
                strip(k * 3.55, k * 3.76, '#934b2c');
                if (i % 2) strip(k * 1.13, k * 1.22, '#fff0bd');
                const x = a + k * (5.6 + Math.sin(i * 13 + k) * 0.75) * u;
                g.fillStyle = '#793825';
                g.fillRect(x - u * 0.24, y - 4 * u, u * 0.48, u * 4);
                for (let j = 0; j < 3; j++) {
                    const base = y - u * (1.65 + j * 1.48 + Math.sin(i * 9 + k)),
                        r = u * (2.02 - j * 0.31);
                    poly(
                        (i + k) % 3 ? ['#095954', '#13885c', '#49ae62'][j] : ['#bd4424', '#f4751c', '#ffb421'][j],
                        x - r,
                        base,
                        x,
                        base - r * 2,
                        x + r,
                        base,
                    );
                }
                oval('#55772c', a + k * u * 4.55, y, u * 0.9, u * 0.51);
            }
        }
        for (let at = Math.floor(s.distance) + 72; at >= Math.floor(s.distance) - 4; at--) {
            const b = bridgeAt(at + 0.5);
            if (!b) continue;
            const d = at - s.distance, u = unit * scale(d), v = unit * scale(d + 1);
            const x = mid(d) + b.lane * 2.35 * u, x2 = mid(d + 1) + b.lane * 2.35 * v;
            const y = ground(d) - u * floorAt(at, b.lane), y2 = ground(d + 1) - v * floorAt(at + 1, b.lane);
            if (at % 4 === 0) for (const side of [-1, 1]) {
                g.fillStyle = '#713420';
                g.fillRect(x + side * u - u * 0.1, y, u * 0.2, ground(d) - y);
            }
            poly('#ffbf37', x - u * 1.14, y + 1, x2 - v * 1.14, y2, x2 + v * 1.14, y2, x + u * 1.14, y + 1);
            poly(at % 2 ? '#ac5529' : '#cc7439', x - u, y + 1, x2 - v, y2, x2 + v, y2, x + u, y + 1);
        }
        for (const o of [...s.objects].sort((a, b) => b.at - a.at)) {
            const d = o.at - s.distance;
            if (d < -1.3 || d > 72) continue;
            const u = unit * scale(d),
                x = mid(d) + o.lane * 2.35 * u,
                y = ground(d);
            g.save();
            g.translate(x, y);
            g.scale(u, u);
            oval('#51271b55', 0, -floorAt(o.at, o.lane), o.kind === 'coin' || o.kind === 'heart' ? 0.35 : 1.13, 0.14);
            if (o.kind === 'coin') {
                g.translate(0, -o.height - 0.06 * Math.sin(t * 5 + o.at));
                g.scale(Math.cos(0.85 * Math.sin(t * 3 + o.at * 0.21)), 1);
                oval('#c77613', 0, 0.04, 0.5, 0.5);
                if (this.coin.naturalWidth) g.drawImage(this.coin, -0.5, -0.5, 1, 1);
                else oval('#ffdc1d', 0, 0, 0.45, 0.45);
            } else if (o.kind === 'heart') {
                g.translate(0, -o.height - 0.06 * Math.sin(t * 5 + o.at));
                g.fillStyle = '#ff3d58';
                g.strokeStyle = '#ffe1d2';
                g.lineWidth = 0.07;
                g.beginPath();
                g.moveTo(0, 0.44);
                g.bezierCurveTo(-0.72, -0.02, -0.46, -0.62, 0, -0.26);
                g.bezierCurveTo(0.46, -0.62, 0.72, -0.02, 0, 0.44);
                g.fill();
                g.stroke();
            } else if (o.kind === 'rock') {
                poly('#464e67', -1.11, 0, -0.96, -1.88, -0.43, -2.62, 0.65, -2.51, 1.12, -1.32, 1, 0);
                poly('#727e94', -1.11, 0, -0.96, -1.88, -0.43, -2.62, 0.35, -1.3);
                g.fillStyle = '#ff5944';
                for (const sign of [-1, 1]) {
                    g.save();
                    g.translate(0, -1.26);
                    g.rotate(sign * 0.78);
                    g.fillRect(-0.12, -0.66, 0.24, 1.32);
                    g.restore();
                }
            } else {
                const gate = o.kind === 'gate';
                g.fillStyle = '#6b301a';
                if (gate) for (const edge of [-1, 1]) g.fillRect(edge - 0.1, -2.44, 0.2, 2.44);
                g.translate(0, gate ? -1.75 : -0.52);
                g.fillRect(-1.11, -0.52, 2.22, 1.04);
                g.fillStyle = '#ab5731';
                g.fillRect(-1.11, -0.45, 2.22, 0.5);
                g.scale(1, gate ? -1 : 1);
                poly('#fff1aa', -0.52, 0.11, 0, -0.32, 0.52, 0.11, 0.41, 0.26, 0, -0.06, -0.41, 0.26);
            }
            g.restore();
        }
        g.save();
        g.translate(mid(0) + s.x * unit * 2.35, ground(0) - s.floor * unit);
        g.scale(unit, unit);
        oval('#381d2166', 0, 0, 0.73, 0.27);
        g.translate(0, -s.y);
        const slide = slidePose(s.time - s.slideSince, s.slide);
        if (slide && !s.y) {
            for (let i = 0; i < 10; i++) {
                const p = (s.time * 3 + i * 0.31) % 1;
                const r = slide * (1 - p) * 0.14;
                oval('#ffdf97', (i % 2 ? 1 : -1) * (0.4 + p * 0.68), 0.15 * p, r, r);
            }
        }
        if (s.safe && s.phase === 'running' && Math.sin(t * 26) > 0) g.globalAlpha = 0.5;
        const ready = s.phase === 'ready';
        const stride = ready || s.y ? 0 : Math.sin(s.distance * 2);
        for (const k of [-1, 1]) {
            g.save();
            g.translate(k * (0.24 + 0.19 * slide), -0.24 - 0.12 * stride * k * (1 - slide) + slide * 0.09);
            g.rotate(k * slide * 1.35);
            oval('#381d24', 0, 0, 0.15, 0.25);
            g.restore();
        }
        oval('#e85515', 0, -0.78 + 0.17 * slide, 0.53, 0.61);
        g.translate(0.09 * slide, 0.64 * slide);
        for (const k of [-1, 1]) poly('#472232', k * (0.64 + 0.24 * slide), -2.14 + 0.59 * slide, k * 0.12, -1.58, k * 0.61, -1.32);
        oval('#ff7716', 0, -1.4, 0.7, 0.56);
        if (ready) {
            poly('#c81714', -0.58, -1.02, 0.52, -1.02, 0.36, -0.84, 0, -0.72, -0.43, -0.83);
            poly('#ee3119', -0.39, -0.9, -1.13, -0.78, -0.93, -0.66, -1.01, -0.51, -0.28, -0.81);
            for (const k of [-1, 1]) {
                oval('#fff2cd', k * 0.25, -1.22, 0.38, 0.26);
                oval('#2a1923', k * 0.29, -1.48, 0.093, 0.13);
                oval('#fff', k * 0.29, -1.52, 0.04, 0.05);
            }
            oval('#311921', 0, -1.22, 0.13, 0.09);
        } else {
            poly('#d91823', -0.52, -1.17, 0.52, -1.17, 0.78, -0.59, 0.18, -0.97, -0.52, -0.96);
            g.translate(-0.09 * slide, -0.56 - 0.48 * slide);
            g.rotate((0.75 + 0.43 * Math.cos(t * 7)) * (1 - slide) + slide * (0.09 * Math.sin(s.time * 17) - 0.1));
            oval('#ff7415', 0.48, 0, 0.62, 0.27);
            oval('#fff3cd', 0.95, 0, 0.25, 0.19);
        }
        g.restore();
    }
}
