import { drawPath, gradient, grid, HALF_PI, HOME, PALETTES, pick, project, round } from './CubeProjection';

export interface CubeFrame {
    level: number;
    size: number;
    cells: readonly number[];
    paths: readonly (readonly number[])[];
    remaining: number;
    effect: { kind: 'new' } | { kind: 'blocked'; id: number; obstacle: number }
        | { kind: 'fly'; id: number } | { kind: 'hint'; id: number };
}
export type CubeAction = { type: 'tap'; id: number } | { type: 'hint'; face: number } | { type: 'next' } | { type: 'restart' };
export const EMPTY_TEXTS = {
    title: '', dimension: '', level: '', left: '', hint: '', drag: '', tap: '',
    blocked: '', clear: '', won: '', next: '', done: '', restart: '', home: '',
};
type Point = { x: number; y: number };
type Button = Point & { w: number; h: number; press: () => void };
type Plane = ReturnType<typeof project>[number];
type Flight = { plane: Plane; path: readonly number[]; time: number; travel: number; duration: number };
type Brush = CanvasRenderingContext2D;
const INK = '#101632';
const GOLD = '#ffe27b';
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

/** Projected cube, transient visual feedback and touch targets. No game decisions. */
export class ArrowCubeScene {
    private yaw = HOME.yaw;
    private pitch = HOME.pitch;
    private turn?: { yaw: number; pitch: number; dx: number; dy: number; time: number };
    private state?: CubeFrame;
    private faces: Plane[] = [];
    private buttons: Button[] = [];
    private flights: Flight[] = [];
    private effectAt = 0;
    private hintId = -1;
    private gesture?: { point: Point; yaw: number; pitch: number; drag: boolean; button?: Button };
    private sensitivity = 0.01;
    private sideClear = false;
    private emit: (action: CubeAction) => void;

    constructor(emit: (action: CubeAction) => void) { this.emit = emit; }

    update(state: CubeFrame) {
        const previous = this.state;
        this.state = state;
        this.hintId = -1;
        const { effect, size: n } = state;
        this.effectAt = performance.now();
        this.sideClear = false;
        if (effect.kind === 'new') {
            this.resetMotion();
            this.yaw = HOME.yaw;
            this.pitch = HOME.pitch;
            return;
        }
        const face = Math.floor(effect.id / (n * n));
        if (effect.kind === 'hint') {
            this.hintId = effect.id;
            this.orient(face);
        }
        if (effect.kind !== 'fly') return;
        this.sideClear = state.cells.slice(face * n * n, (face + 1) * n * n).every(d => d < 0);
        const plane = this.faces.find(f => f.face === face);
        if (!plane || !previous) return;
        const path = previous.paths[previous.cells[effect.id]];
        if (!path) return;
        const col = effect.id % n + 0.5, row = Math.floor(effect.id / n) % n + 0.5;
        const dir = [1, n, -1, -n].indexOf(path[0] - path[1]);
        const travel = [n - col, n - row, col, row][dir] + path.length + 0.5;
        const duration = Math.min(1050, 360 + 32 * travel);
        this.flights.push({ plane, path, travel, duration, time: this.effectAt });
    }

    resetMotion() {
        this.flights = [];
        this.turn = this.gesture = undefined;
    }

    private orient(face: number) {
        const yaw = [0, -HALF_PI, 0, Math.PI, HALF_PI, 0][face] ?? HOME.yaw;
        const pitch = [0, 0, HALF_PI, 0, 0, -HALF_PI][face] ?? HOME.pitch;
        const a = yaw - this.yaw;
        this.turn = { yaw: this.yaw, pitch: this.pitch, dx: Math.atan2(Math.sin(a), Math.cos(a)), dy: pitch - this.pitch, time: performance.now() };
    }

    down(point: Point) {
        const button = this.buttons.find(b => Math.abs(point.x - b.x) < b.w / 2 && Math.abs(point.y - b.y) < b.h / 2);
        this.gesture = { point, button, yaw: this.yaw, pitch: this.pitch, drag: false };
    }

    move(point: Point) {
        const start = this.gesture;
        if (!start) return;
        const dx = point.x - start.point.x, dy = point.y - start.point.y;
        if (!start.drag && Math.hypot(dx, dy) < 7) return;
        start.drag = true;
        if (start.button || !this.state?.remaining) return;
        this.turn = undefined;
        this.yaw = start.yaw + dx * this.sensitivity;
        this.pitch = clamp(start.pitch + dy * this.sensitivity, -HALF_PI, HALF_PI);
    }

    up(point: Point) {
        this.move(point);
        const start = this.gesture;
        this.gesture = undefined;
        if (!start || start.drag || !this.state) return;
        if (start.button) return start.button.press();
        if (this.turn || !this.state.remaining) return;
        const id = pick(this.faces, this.state.size, point);
        if (id >= 0 && this.state.cells[id] >= 0) this.emit({ type: 'tap', id });
    }

    /** Return true only while a new frame is needed. */
    draw(g: Brush, w: number, h: number, t: typeof EMPTY_TEXTS, now: number): boolean {
        const s = this.state;
        if (!s) return false;
        const age = now - this.effectAt;
        if (this.turn) {
            const a = this.turn, k = 1 - (1 - clamp((now - a.time) / 370, 0, 1)) ** 3;
            this.yaw = a.yaw + k * a.dx;
            this.pitch = a.pitch + k * a.dy;
            if (k === 1) this.turn = undefined;
        }
        const wide = w > h * 1.18;
        const scale = wide ? Math.min(1.45, w / 790, h / 372) : Math.min(1.4, w / 374, h / 685);
        const panel = wide ? 356 * scale : 0;
        const cx = (w - panel) / 2, cy = wide ? h / 2 : (h - 94 * scale) / 2;
        const cw = Math.min((w - panel) * 0.935, (wide ? h : h - 318 * scale) * 0.95);
        const ch = wide ? h * 0.91 : h - 316 * scale;
        this.sensitivity = 3.5 / cw;
        this.faces = project(this.yaw, this.pitch, cw, ch, cx, cy, s.size);
        this.buttons = [];
        g.clearRect(0, 0, w, h);
        const glow = g.createRadialGradient(cx, cy, 0, cx, cy, cw * 0.73);
        glow.addColorStop(0, '#5064ff99');
        glow.addColorStop(0.7, '#136cff3b');
        glow.addColorStop(1, '#2244ff00');
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
        const hit = s.effect.kind === 'blocked' && age < 480;
        for (const plane of this.faces) this.drawFace(g, s, plane, age);
        this.flights = this.flights.filter(f => now - f.time < f.duration);
        if (this.flights.length) {
            // Let the arrows fly off the cube without covering the controls.
            g.save();
            g.beginPath();
            if (wide) g.rect(0, 0, w - panel, h);
            else g.rect(0, 110 * scale, w, h - 314 * scale);
            g.clip();
            for (const f of this.flights) this.fly(g, f, (now - f.time) / f.duration);
            g.restore();
        }
        const won = !s.remaining && !this.flights.length;
        const blocked = s.effect.kind === 'blocked' && age < 1200;
        const clear = this.sideClear && age < 1400;
        const px = wide ? w - panel / 2 - 10 * scale : w / 2;
        const py = wide ? (h - scale * 344) / 2 : 0;
        const bottom = wide ? 344 : h / scale;
        g.save();
        g.translate(px, py);
        g.scale(scale, scale);
        const text = (value: string, x: number, y: number, size: number, color = '#fff', weight = 700) => {
            g.font = weight + ' ' + size + 'px Arial, "Liberation Sans", sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillStyle = color;
            g.fillText(value, x, y);
        };
        const target = (x: number, y: number, width: number, height: number, press: () => void) => {
            this.buttons.push({ x: px + x * scale, y: py + y * scale, w: width * scale, h: height * scale, press });
        };
        g.save();
        g.transform(1, 0, -0.105, 1, 2, 0);
        g.font = '900 38px Arial, "Liberation Sans", sans-serif';
        const badge = (g.measureText(t.title).width - 54 + 10) / 2;
        text(t.title, -32, 36, 38, '#5861ad', 900);
        text(t.title, -32, 33, 38, '#fff', 900);
        round(g, badge, 15, 54, 35, 10, '#c87a06');
        round(g, badge, 13, 54, 34, 10, gradient(g, 13, 34, ['#fff48d', '#ffba21']));
        text(t.dimension, badge + 27, 32, 27, INK, 900);
        g.restore();
        text(t.level + ' ' + s.level, -107, 81, 19, GOLD);
        text(t.left + '  ' + s.remaining, 90, 81, 18);
        round(g, -143, 101, 286, 7, 4, '#485381aa');
        const progress = 1 - s.remaining / s.paths.length;
        if (progress) round(g, -143, 101, 286 * progress, 7, 4, GOLD);

        if (won) {
            text(t.won, 0, bottom - 157, 36, GOLD, 900);
            text(t.level + ' ' + s.level + ' ' + t.done, 0, bottom - 112, 19);
            this.goldButton(g, bottom - 53, 246);
            text(t.next + '  ›', 0, bottom - 52, 20, INK);
            target(0, bottom - 53, 246, 56, () => this.emit({ type: 'next' }));
        } else {
            const y = bottom - 187;
            if (blocked || clear) text(blocked ? t.blocked : t.clear, 0, y + 9, 19, blocked ? '#ff99a7' : '#9bffc9');
            else {
                text(t.drag, 0, y, 16);
                text(t.tap, 0, y + 22, 15, '#c3d2fc', 500);
            }
            const n = s.size * s.size;
            PALETTES.forEach((colors, i) => {
                const count = s.paths.filter(([head]) => Math.floor(head / n) === i && s.cells[head] >= 0).length;
                const x = (i - 2.5) * 50, y = bottom - 117;
                const active = this.faces[0].face === i && this.faces[0].depth > 0.999;
                if (active) round(g, x - 23, y - 23, 46, 46, 13, '#fff');
                round(g, x - 20, y - 20, 40, 41, 11, colors[3]);
                round(g, x - 20, y - 20, 40, 38, 11, gradient(g, y - 20, 38, colors.slice(0, 3)));
                text(count ? String(count) : '✓', x, y, 18, INK, 900);
                target(x, y, 48, 48, () => this.orient(i));
            });
            const actionY = bottom - 49;
            this.goldButton(g, actionY, 170);
            text(t.hint, 14, actionY, 18, INK, 800);
            g.save();
            g.translate(-57, actionY);
            g.lineCap = 'round';
            g.lineWidth = 2.3;
            g.strokeStyle = INK;
            g.stroke(new Path2D('M-3 5 C-3 0 -8 0 -8 -5 A8 8 0 0 1 8 -5 C8 0 3 0 3 5 Z M-2 9H2 M0 12h0.1'));
            g.restore();
            target(0, actionY, 170, 55, () => this.emit({ type: 'hint', face: this.faces[0].face }));
            for (const x of [-124, 124]) {
                const home = x > 0;
                round(g, x - 28, actionY - 27, 56, 54, 16, '#6d7dc0');
                round(g, x - 27, actionY - 26, 54, 52, 15, gradient(g, actionY - 26, 52, ['#35467f', '#172048']));
                g.save();
                g.translate(x, actionY - 6);
                g.lineJoin = g.lineCap = 'round';
                g.strokeStyle = '#fff';
                g.lineWidth = 2;
                g.stroke(new Path2D(home ? 'M0 -11 L10 -6 V5 L0 11 L-10 5 V-6 Z M-10 -6 L0 -1 L10 -6 M0 -1V11' : 'M-9 -3 A9 9 0 1 1 -9 3 M-9 -10 V-3 H-2'));
                g.restore();
                text(home ? t.home : t.restart, x, actionY + 14, 10);
                target(x, actionY, 58, 56, () => home ? this.orient(-1) : this.emit({ type: 'restart' }));
            }
        }
        g.restore();
        return !!this.turn || !!this.flights.length || hit || blocked || clear || (!s.remaining && !won);
    }

    private goldButton(g: Brush, y: number, w: number) {
        round(g, -w / 2, y - 24, w, 52, 18, '#b96100');
        round(g, -w / 2, y - 27, w, 51, 18, gradient(g, y - 27, 51, ['#fff6bc', '#ffd958', '#ffac22']));
        round(g, -w / 2 + 2, y - 24, w - 4, 46, 16, gradient(g, y - 24, 46, ['#ffec85', '#ffb921']));
    }

    private drawFace(g: Brush, s: CubeFrame, plane: Plane, age: number) {
        const { face, origin, u, v } = plane;
        const { size: n, effect } = s;
        const hit = effect.kind === 'blocked' && age < 480;
        g.save();
        g.transform(u.x, u.y, v.x, v.y, origin.x, origin.y);
        grid(g, PALETTES[face], n);
        for (const path of s.paths) {
            const head = path[0], owner = s.cells[head];
            if (owner < 0 || Math.floor(head / (n * n)) !== face) continue;
            const obstacle = hit && s.cells[effect.obstacle] === owner;
            const bump = hit && effect.id === head;
            const hint = this.hintId === head;
            if (obstacle || hint) {
                for (const id of path) {
                    round(g, id % n + 0.04, Math.floor(id / n) % n + 0.04, 0.92, 0.92, 0.16, obstacle ? '#fff3f0' : '#f1fff8');
                }
            }
            const shift = bump ? Math.sin(Math.min(1, age / 320) * Math.PI) * 0.18 : 0;
            drawPath(g, path, n, shift, obstacle ? '#df103b' : hint ? '#007956' : bump ? '#fff' : INK);
        }
        g.restore();
    }

    /** Keep the departing line on its launch plane while the cube turns. */
    private fly(g: Brush, f: Flight, k: number) {
        const { origin, u, v } = f.plane;
        g.save();
        g.transform(u.x, u.y, v.x, v.y, origin.x, origin.y);
        g.globalAlpha = Math.min(1, 5 * (1 - k));
        g.shadowBlur = 7;
        g.shadowColor = '#126be2';
        drawPath(g, f.path, this.state!.size, f.travel * k * (0.72 + 0.28 * k), '#fff');
        g.restore();
    }
}
