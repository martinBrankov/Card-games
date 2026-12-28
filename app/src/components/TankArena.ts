import { DOMAdapter, Rectangle, Sprite, Texture, type FederatedPointerEvent } from 'pixi.js';
import type { Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

type Point = { x: number; y: number };
type Unit = Point & { dir: number; heavy: boolean; flash: number };
export interface TankFrame {
    hero: Unit;
    foes: Unit[];
    level: number;
    score: number;
    left: number;
    lives: number;
    bonus: Point | null;
    time: number;
    shield: number;
    tiles: string[];
    shots: (Point & { enemy: boolean })[];
    effects: (Point & { points: number; age: number })[];
    phase: string;
}
type Size = { width: number; height: number; topInset?: number };
type Config = { assets: { atlas: string; tanks: string; sky: string } };
type Inputs = { control: { relative: boolean; turn: number; dir: number; fire: boolean }; confirm: void; pause: void };
type Commands = { resize: Size; paint: { frame: TankFrame; best: number }; release: void };
const crops = [
    [31, 175, 680, 374],
    [738, 175, 680, 374],
    [1448, 175, 694, 374],
    [32, 444, 369, 338],
    [448, 434, 354, 354],
    [826, 412, 410, 394],
    [15, 800, 400, 410],
    [423, 807, 401, 398],
    [850, 805, 378, 424],
];
const keys: Record<string, number> = {
    ArrowUp: 0,
    KeyW: 0,
    ArrowRight: 1,
    KeyD: 1,
    ArrowDown: 2,
    KeyS: 2,
    ArrowLeft: 3,
    KeyA: 3,
    Space: 4,
    KeyX: 4,
};

export class TankArena extends Component<Config, Commands, Inputs> {
    private canvas = DOMAdapter.get().createCanvas(1, 1) as HTMLCanvasElement;
    private screen = new Sprite();
    private w = 1;
    private h = 1;
    private top = 0;
    private scaleFactor = 1;
    private board = 1;
    private boardY = 0;
    private pad = 0;
    private padY = 0;
    private padX = 0;
    private active = new Map<string, number>();
    private frame?: TankFrame;
    private record = 0;
    private corridor?: import('./TankCorridor').TankCorridor;
    private in3D = false;
    private previous = -1;
    readonly sceneReady: Promise<void>;
    constructor(settings?: Settings<Config>, context?: ComponentContext) {
        super('TankArena', { assets: { atlas: '', tanks: '', sky: '' } }, settings, context);
        this.addChild(this.screen);
        this.sceneReady = this.prepare3D();
        this.eventMode = 'static';
        this.onCommand('resize', (s) => this.resizeArena(s));
        this.onCommand('paint', ({ frame, best }) => {
            this.frame = frame;
            this.record = best;
            this.render();
        });
        this.onCommand('release', () => this.release());
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            const { x, y } = e.getLocalPosition(this);
            if (this.overlay()) {
                if (
                    Math.abs(x - this.w / 2) < this.board * 0.31 &&
                    Math.abs(y - this.boardY - (this.board * 15) / 26 - this.board * 0.11) < this.board * 0.07
                )
                    this.notify('confirm');
                return;
            }
            if (
                this.corridor &&
                Math.abs(x - this.w / 2) < this.pad * 0.46 &&
                Math.abs(y - this.padY + this.pad * 0.73) < this.pad * 0.32
            ) {
                this.switchView();
                return;
            }
            if (y < this.padY - this.pad * 1.1) return;
            if (Math.abs(x - this.w / 2) < this.pad * 0.39) {
                this.notify('pause');
                return;
            }
            this.setKey(String(e.pointerId), x < this.w / 2 ? this.direction(x, y) : 4);
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => {
            const id = String(e.pointerId);
            if (!this.active.has(id) || this.active.get(id) === 4) return;
            const p = e.getLocalPosition(this);
            this.setKey(id, this.direction(p.x, p.y));
        });
        for (const name of ['pointerup', 'pointerupoutside', 'pointercancel'] as const)
            this.on(name, (e: FederatedPointerEvent) => this.unset(String(e.pointerId)));
        const down = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input,textarea,button,select'))
                return;
            if (e.code === 'KeyV' && !e.repeat && !this.overlay()) {
                this.switchView();
                return;
            }
            if (e.code === 'KeyP' || e.code === 'Escape') {
                if (!e.repeat) this.notify('pause');
                return;
            }
            if (this.overlay() && e.code === 'Enter') {
                if (!e.repeat) this.notify('confirm');
                return;
            }
            if (keys[e.code] === undefined) return;
            e.preventDefault();
            if (!e.repeat && !this.overlay()) this.setKey(e.code, keys[e.code]);
        };
        const up = (e: KeyboardEvent) => this.unset(e.code);
        const blur = () => this.release();
        globalThis.addEventListener?.('keydown', down);
        globalThis.addEventListener?.('keyup', up);
        globalThis.addEventListener?.('blur', blur);
        this.once('destroyed', () => {
            globalThis.removeEventListener?.('keydown', down);
            globalThis.removeEventListener?.('keyup', up);
            globalThis.removeEventListener?.('blur', blur);
            this.corridor?.destroy();
            this.screen.texture.destroy(true);
        });
    }
    private async prepare3D() {
        const image = this.loadedTexture(this.config.assets.sky)?.source.resource as HTMLImageElement;
        if (!image || typeof WebGL2RenderingContext === 'undefined') return;
        try {
            const { TankCorridor } = await import('./TankCorridor');
            if (this.destroyed) return;
            this.corridor = new TankCorridor(image, () =>
                queueMicrotask(() => {
                    if (this.destroyed) return;
                    this.corridor?.view.removeFromParent();
                    this.corridor?.destroy();
                    this.corridor = undefined;
                    this.in3D = false;
                    this.release();
                    this.render();
                }),
            );
            this.addChildAt(this.corridor.view, 0);
            this.in3D = true;
            this.release();
            this.render();
        } catch (error) {
            console.warn('Tank corridor unavailable', error);
        }
    }
    private switchView() {
        if (!this.corridor) return;
        this.in3D = !this.in3D;
        this.release();
        this.render();
    }
    private direction(x: number, y: number) {
        const a = x - this.padX,
            b = y - this.padY;
        if (Math.hypot(a, b) < this.pad * 0.16) return -1;
        return Math.abs(a) > Math.abs(b) ? (a > 0 ? 1 : 3) : b > 0 ? 2 : 0;
    }
    private setKey(id: string, key: number) {
        if (this.active.get(id) === key) return;
        this.active.set(id, key);
        this.report();
    }
    private unset(id: string) {
        if (this.active.delete(id)) this.report();
    }
    private report() {
        const values = [...this.active.values()];
        const key = values.filter((k) => k >= 0 && k < 4).at(-1) ?? -1;
        const turning = this.in3D && (key === 1 || key === 3);
        const turn = turning && key !== this.previous ? (key === 1 ? 1 : -1) : 0;
        this.previous = key;
        this.notify('control', { relative: this.in3D, turn, dir: turning ? -1 : key, fire: values.includes(4) });
    }
    private release() {
        this.active.clear();
        this.report();
    }
    private overlay() {
        return ['pause', 'lost', 'clear'].includes(this.frame?.phase ?? '');
    }
    private resizeArena(s: Size) {
        this.w = s.width;
        this.h = s.height;
        this.top = s.topInset ?? 0;
        this.hitArea = new Rectangle(0, 0, this.w, this.h);
        const density = (this.scaleFactor = Math.min(2, 1440 / Math.max(this.w, this.h)));
        if (this.screen.texture !== Texture.EMPTY) this.screen.texture.destroy(true);
        this.canvas.width = Math.ceil(this.w * density);
        this.canvas.height = Math.ceil((this.h + this.top) * density);
        this.screen.texture = Texture.from(this.canvas, true);
        this.screen.scale.set(1 / density);
        this.screen.y = -this.top;
        this.board = Math.min(this.w * 0.966, this.h * 0.552);
        const spare = this.h - (this.board * 15) / 13;
        this.pad = Math.min(this.board * 0.202, spare * 0.33);
        this.padX = this.w / 2 - this.board * 0.286;
        this.boardY = spare * 0.25;
        this.padY = this.h - spare * 0.377;
        this.render();
    }
    protected render() {
        const b = this.frame;
        if (!b || this.w <= 1) return;
        const c = this.canvas.getContext('2d')!;
        const tanks = this.loadedTexture(this.config.assets.tanks)?.source.resource as CanvasImageSource;
        const art = this.loadedTexture(this.config.assets.atlas)?.source.resource as CanvasImageSource;
        const w = this.w,
            h = this.h,
            B = this.board,
            u = B / 13,
            X = (w - B) / 2,
            Y = this.boardY,
            H = 15 * u;
        const gold = '#ffc446',
            white = '#fff4d8',
            cyan = '#53efea';
        c.setTransform(this.scaleFactor, 0, 0, this.scaleFactor, 0, this.top * this.scaleFactor);
        c.imageSmoothingEnabled = true;
        c.imageSmoothingQuality = 'medium';
        function rect(x: number, y: number, width: number, height: number, color: string, r = 0) {
            c.fillStyle = color;
            if (!r) {
                c.fillRect(x, y, width, height);
                return;
            }
            c.beginPath();
            c.roundRect(x, y, width, height, r);
            c.fill();
        }
        function circle(x: number, y: number, r: number, color: string) {
            c.beginPath();
            c.arc(x, y, r, 0, Math.PI * 2);
            c.fillStyle = color;
            c.fill();
        }
        function text(t: string, x: number, y: number, size: number, color = white) {
            c.font = '900 ' + size + 'px Arial, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillStyle = color;
            c.fillText(t, x, y);
        }
        function icon(i: number, x: number, y: number, width: number, height = width, angle = 0) {
            const unit = i < 3;
            const source = unit ? tanks : art;
            if (!source) return;
            const [sx, sy, sw, sh] = crops[i];
            c.save();
            c.translate(x, y);
            // Hull centre is 40% along the east-facing image. The barrel projects ahead.
            if (unit) {
                c.rotate(angle - Math.PI / 2);
                c.drawImage(source, sx, sy, sw, sh, -height * 0.4, -width / 2, height, width);
            } else {
                c.rotate(angle);
                c.drawImage(source, sx, sy, sw, sh, -width / 2, -height / 2, width, height);
            }
            c.restore();
        }
        rect(0, -this.top, w, h + this.top, '#0e1624');
        for (let i = 0; i < h; i += 4) rect(0, i, w, 1, '#ffffff05');
        const hud = Y * 0.44;
        text('НИВО  ' + String(b.level).padStart(2, '0'), w / 2, hud - u * 0.34, u * 0.38, gold);
        text(String(b.score).padStart(6, '0'), w / 2, hud + u * 0.36, u * 0.79);
        icon(0, X + u * 0.83, hud, u * 0.92, u * 1.12);
        text('× ' + b.lives, X + u * 2.15, hud, u * 0.72);
        icon(1, X + B - u * 2.35, hud, u * 0.87, u * 1.1, Math.PI);
        text('× ' + (b.foes.length + b.left), X + B - u * 0.96, hud, u * 0.71);
        rect(X - 5, Y - 5, B + 10, H + 10, '#05080f', 5);
        rect(X - 3, Y - 3, B + 6, H + 6, '#526277', 3);
        rect(X, Y, B, H, '#202834');
        for (let j = 0; j < 4; j++) {
            const l = j % 2 ? X + B : X,
                top = j > 1 ? Y + H : Y;
            rect(l - (j % 2 ? u * 0.68 : 4), top - 4, u * 0.68 + 4, 7, gold);
            rect(l - 4, top - (j > 1 ? u * 0.68 : 4), 7, u * 0.68 + 4, gold);
        }
        if (this.corridor) this.corridor.view.visible = this.in3D;
        if (this.in3D && this.corridor) {
            c.clearRect(X, Y, B, H);
            this.corridor.update(b, X, Y, B, H);
            const cell = B * 0.0195,
                mx = X + B * 0.022,
                my = Y + B * 0.022;
            rect(mx - 3, my - 3, 13 * cell + 6, 15 * cell + 6, '#ffe9ae', 4);
            rect(mx - 2, my - 2, 13 * cell + 4, 15 * cell + 4, '#101929f5', 3);
            const colors: Record<string, string> = { B: '#c27650', b: '#784532', S: '#9caac0', T: '#36734f', H: cyan };
            b.tiles.forEach((v, i) => {
                if (colors[v]) rect(mx + (i % 13) * cell, my + Math.floor(i / 13) * cell, cell - 0.4, cell - 0.4, colors[v]);
            });
            for (const t of b.foes) {
                const x = mx + (t.x + 0.5) * cell,
                    y = my + (t.y + 0.5) * cell;
                circle(x, y, cell * 0.55, '#ff4245');
                circle(
                    x + Math.sin((t.dir * Math.PI) / 2) * cell * 0.54,
                    y - Math.cos((t.dir * Math.PI) / 2) * cell * 0.54,
                    cell * 0.2,
                    white,
                );
            }
            for (const shot of b.shots)
                circle(mx + (shot.x + 0.5) * cell, my + (shot.y + 0.5) * cell, cell * 0.21, shot.enemy ? '#ff8b67' : gold);
            if (b.bonus) circle(mx + (b.bonus.x + 0.5) * cell, my + (b.bonus.y + 0.5) * cell, cell * 0.5, cyan);
            c.save();
            c.translate(mx + (b.hero.x + 0.5) * cell, my + (b.hero.y + 0.5) * cell);
            c.rotate((b.hero.dir * Math.PI) / 2);
            c.beginPath();
            c.moveTo(0, -cell);
            c.lineTo(0.79 * cell, 0.63 * cell);
            c.lineTo(0, 0.35 * cell);
            c.lineTo(-0.79 * cell, 0.63 * cell);
            c.closePath();
            c.fillStyle = gold;
            c.fill();
            c.strokeStyle = '#211508';
            c.lineWidth = 1;
            c.stroke();
            c.restore();
            for (const e of b.effects) if (e.points) text('+' + e.points, w / 2, Y + H * 0.44 - e.age * u, u * 0.66, gold);
        } else {
            c.save();
            c.translate(X + u * 0.5, Y + u * 0.5);
            c.scale(u, u);
            c.beginPath();
            c.rect(-0.5, -0.5, 13, 15);
            c.clip();
            for (let i = 0; i < b.tiles.length; i++) {
                const x = i % 13,
                    y = Math.floor(i / 13),
                    v = b.tiles[i];
                rect(x - 0.5, y - 0.5, 0.98, 0.98, (x + y) % 2 ? '#242c37' : '#252f3b');
                for (let k = 1; k <= 4; k++)
                    rect(
                        x - 0.43 + ((i * 71 + k * 41) % 83) / 100,
                        y - 0.42 + ((i * 53 + k * 31) % 81) / 100,
                        0.085,
                        0.065,
                        '#121c2877',
                    );
                if (v === 'B' || v === 'S') icon(v === 'S' ? 4 : 3, x, y, 1.015);
                if (v === 'b') {
                    c.save();
                    c.beginPath();
                    c.rect(x - 0.5, y, 0.99, 0.5);
                    c.rect(x - 0.5, y - 0.5, 0.45, 0.51);
                    c.clip();
                    icon(3, x, y, 1);
                    c.restore();
                }
                if (v === 'H') icon(6, x, y, 1.02);
            }
            const unit = (t: Unit, i: number) => {
                if (t.flash > 0 && Math.floor(t.flash * 30) % 2) return;
                circle(t.x, t.y + 0.1, 0.44, '#04080ca8');
                icon(i, t.x, t.y, 0.8, 1.1, (t.dir * Math.PI) / 2);
            };
            for (const t of b.foes) unit(t, t.heavy ? 2 : 1);
            if (b.lives > 0) unit(b.hero, 0);
            b.tiles.forEach((v, i) => {
                if (v === 'T') {
                    c.globalAlpha = 0.82;
                    icon(5, i % 13, Math.floor(i / 13), 1.1);
                    c.globalAlpha = 1;
                }
            });
            if (b.shield > 0 && b.lives > 0) {
                c.strokeStyle = cyan;
                c.lineWidth = 0.043;
                c.beginPath();
                c.arc(b.hero.x, b.hero.y, 0.59, 0, Math.PI * 2);
                c.stroke();
            }
            if (b.bonus) icon(8, b.bonus.x, b.bonus.y, 0.96 + 0.09 * Math.sin(b.time * 6));
            for (const s of b.shots) {
                circle(s.x, s.y, 0.185, s.enemy ? '#fc281c88' : '#ffc64588');
                circle(s.x, s.y, 0.11, s.enemy ? '#ff6439' : gold);
                circle(s.x, s.y, 0.065, '#fff');
            }
            for (const e of b.effects) {
                if (e.age < 0.33) {
                    c.globalAlpha = 1 - e.age * 2.5;
                    icon(7, e.x, e.y, (e.points ? 1.85 : 0.82) * (0.55 + Math.sin(e.age * 9)));
                    c.globalAlpha = 1;
                }
            }
            c.restore();
            for (const e of b.effects)
                if (e.points) text('+' + e.points, X + (e.x + 0.5) * u, Y + (e.y + 0.3 - e.age * 1.6) * u, 0.56 * u, gold);
        }
        if (this.corridor) {
            const r = this.pad,
                sy = this.padY - r * 0.73;
            rect(w / 2 - 0.41 * r, sy - 0.246 * r, r * 0.82, r * 0.492, gold, 7);
            rect(w / 2 - 0.41 * r + 1, sy - 0.246 * r + 1, r * 0.82 - 2, r * 0.492 - 2, '#0c182b', 6);
            text(this.in3D ? '2D' : '3D', w / 2, sy + 0.015 * r, 0.28 * r, white);
        }
        this.controls(c, rect, circle);
        if (this.overlay()) {
            const cy = Y + H / 2;
            rect(X, Y, B, H, '#040a13a6');
            rect(w / 2 - B * 0.415, cy - B * 0.21, B * 0.83, B * 0.42, gold, 10);
            rect(w / 2 - B * 0.415 + 2, cy - B * 0.21 + 2, B * 0.83 - 4, B * 0.42 - 4, '#101d30', 9);
            const pause = b.phase === 'pause',
                won = b.phase === 'clear';
            text(
                pause ? 'ПАУЗА' : won ? 'БАЗАТА Е СПАСЕНА' : b.lives ? 'БАЗАТА ПАДНА' : 'КРАЙ НА ИГРАТА',
                w / 2,
                cy - B * 0.112,
                B * 0.061,
                gold,
            );
            text(b.score + ' т.   •   Рекорд ' + this.record, w / 2, cy - B * 0.02, B * 0.043);
            rect(w / 2 - B * 0.3, cy + B * 0.05, B * 0.6, B * 0.12, gold, 6);
            text(pause ? 'Продължи' : won ? 'Следващо ниво' : 'Нова игра', w / 2, cy + B * 0.112, B * 0.046, '#221913');
        }
        this.screen.texture.source.update();
    }
    private controls(
        c: CanvasRenderingContext2D,
        rect: (x: number, y: number, w: number, h: number, color: string, r?: number) => void,
        circle: (x: number, y: number, r: number, color: string) => void,
    ) {
        const mid = this.w / 2,
            y = this.padY,
            x = this.padX,
            r = this.pad,
            held = [...this.active.values()];
        circle(x, y, r * 1.08, '#050a12');
        circle(x, y, r * 1.035, '#465874');
        circle(x, y, r, '#172334');
        c.save();
        c.translate(x, y);
        c.scale(r, r);
        for (let i = 0; i < 4; i++) {
            rect(-0.335, -0.94, 0.67, 0.95, '#070d17', 0.08);
            rect(-0.296, -0.89, 0.592, 0.94, held.includes(i) ? '#bc791e' : '#42546d', 0.055);
            rect(-0.286, -0.82, 0.572, 0.82, held.includes(i) ? '#ffc543' : '#2c3a50', 0.04);
            c.beginPath();
            c.moveTo(0, -0.76);
            c.lineTo(0.18, -0.49);
            c.lineTo(-0.18, -0.49);
            c.fillStyle = '#fff4d8';
            c.fill();
            c.rotate(Math.PI / 2);
        }
        circle(0, 0, 0.305, '#1b2435');
        circle(0, 0, 0.245, '#303e53');
        c.restore();
        circle(mid, y, r * 0.33, '#35445b');
        circle(mid, y, r * 0.3, '#151e2f');
        for (const d of [-1, 1]) rect(mid + r * (d * 0.074 - 0.035), y - r * 0.126, r * 0.07, r * 0.252, '#ffcf60');
        c.save();
        c.translate(this.w - x, y);
        c.scale(r, r);
        circle(0, 0, 0.88, '#050910');
        circle(0, 0, 0.83, '#596a82');
        circle(0, 0, 0.775, '#17202b');
        circle(0, 0.015, 0.69, '#7f1724');
        if (!held.includes(4)) c.translate(0, -0.08);
        circle(0, 0, 0.657, '#ff8250');
        circle(0, 0.038, 0.62, '#e53629');
        c.strokeStyle = '#fff5d5';
        c.lineWidth = 0.051;
        c.beginPath();
        c.arc(0, 0, 0.28, 0, Math.PI * 2);
        c.stroke();
        for (let i = 0; i < 4; i++) {
            rect(-0.03, -0.41, 0.06, 0.22, '#fff5d5');
            c.rotate(Math.PI / 2);
        }
        circle(0, 0, 0.068, '#fff5d5');
        c.restore();
    }
}
