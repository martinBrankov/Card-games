import { glass as frosted } from '../../../../shared/gameSkin';
import { canvasDialog, canvasGlass, paintCaption, captionInk, glassButton, darkInk } from '../../elements/base/glassCanvas';
import { CanvasHint } from '../base/hintTiming';
import { blurHud } from '../base/blurHud';
import { bearing, clamp, distance, missions, objective, reach, type State } from './world';
import { dockingRange, voyageLimit, type VoyageText } from './voyage';
import type { VoyageScene } from './VoyageScene';

export type Action = 'pause' | 'restart';
const ink = '#0b1727',
    white = '#fffcf3',
    glass = 'rgba(8,19,32,.82)';
const liftable = (m: string) => ['space', 'shark', 'dragon'].includes(m);
export class Interface {
    canvas = document.createElement('canvas');
    private c = this.canvas.getContext('2d')!;
    private w = 1;
    private h = 1;
    private unit = 1;
    private keys = new Set<string>();
    private touches = new Map<number, string>();
    private x = 0;
    private y = 0;
    private prev = 0;
    private drag = 0;
    private align = false;
    private state?: State;
    private pressed = 0;
    private mark?: { x: number; y: number };
    private readonly tip = new CanvasHint();
    private readonly help = new CanvasHint();
    get animatingHint() {
        return this.tip.animating || this.help.animating;
    }
    started = false;
    modal = false;
    constructor(
        private send: (a: Action) => void,
        private crest?: HTMLCanvasElement,
        private voyage?: VoyageText | null,
        private leave?: () => void,
    ) {
        window.addEventListener('keydown', this.key);
        window.addEventListener('keyup', this.release);
        window.addEventListener('blur', this.blur);
    }
    private reset() {
        this.keys.clear();
        this.touches.clear();
        this.x = this.y = this.drag = 0;
        this.align = false;
        this.pressed = 0;
    }
    private blur = () => {
        this.reset();
        if (this.state?.phase === 'playing') this.send('pause');
    };
    private key = (e: KeyboardEvent) => {
        if (
            e.ctrlKey ||
            e.altKey ||
            e.metaKey ||
            ![
                'KeyW',
                'KeyS',
                'KeyA',
                'KeyD',
                'ArrowUp',
                'ArrowDown',
                'ArrowLeft',
                'ArrowRight',
                'KeyF',
                'KeyQ',
                'KeyE',
                'Space',
                'KeyP',
                'Escape',
                'Enter',
            ].includes(e.code)
        )
            return;
        e.preventDefault();
        if (e.repeat) return;
        this.started = true;
        if (e.code === 'Escape' || e.code === 'KeyP' || (this.modal && e.code === 'Enter')) {
            this.reset();
            this.send('pause');
            return;
        }
        if (this.voyage && !this.modal && e.code === 'Space') this.pressed = 0.13;
        if (!this.modal && e.code === 'KeyF') this.align = true;
        else if (!this.modal) this.keys.add(e.code);
    };
    private release = (e: KeyboardEvent) => {
        this.keys.delete(e.code);
    };
    resize(width: number, height: number) {
        this.unit = Math.max(0.1, Math.min(width / 354, height / 364, 1.28));
        this.w = width / this.unit;
        this.h = height / this.unit;
        const d = Math.min(2, window.devicePixelRatio || 1, 1600 / Math.max(width, height));
        this.canvas.width = Math.ceil(width * d);
        this.canvas.height = Math.ceil(height * d);
        this.c.setTransform(d * this.unit, 0, 0, d * this.unit, 0, 0);
    }
    down(id: number, px: number, py: number) {
        const x = px / this.unit,
            y = py / this.unit,
            w = this.w,
            h = this.h;
        this.started = true;
        if (this.voyage && x < 82 && y < 62) {
            this.leave?.();
            return;
        }
        if (this.modal) {
            if (Math.abs(x - w / 2) < 114) {
                if (Math.abs(y - h / 2 - 29) < 23) this.send('pause');
                else if (this.state?.phase === 'pause' && Math.abs(y - h / 2 - 79) < 23) this.send('restart');
            }
            return;
        }
        if (x > w - 64 && y < 66) {
            this.reset();
            this.send('pause');
            return;
        }
        if ((this.mark && Math.hypot(x - this.mark.x, y - this.mark.y) < 35) || (y < 122 && (this.voyage || Math.abs(x - w / 2) < 134))) {
            this.align = true;
            return;
        }
        if (liftable(this.state?.mode || '') && x > w - 69 && y < h - 142 && y > h - 242) {
            this.touches.set(id, y < h - 192 ? 'up' : 'down');
            return;
        }
        if (Math.hypot(x - w + 77, y - h + 81) < 67) {
            this.pressed = 0.13;
            this.touches.set(id, 'act');
            return;
        }
        if (x < w * 0.48 && y > h * 0.48) {
            this.touches.set(id, 'stick');
            this.move(id, px, py);
        } else {
            this.touches.set(id, 'turn');
            this.prev = x;
        }
    }
    move(id: number, px: number, py: number) {
        const x = px / this.unit,
            y = py / this.unit,
            k = this.touches.get(id);
        if (k === 'stick') {
            const a = x - 79,
                b = this.h - 81 - y,
                n = Math.max(36, Math.hypot(a, b));
            this.x = a / n;
            this.y = b / n;
        }
        if (k === 'turn') {
            this.drag += (x - this.prev) * 0.009;
            this.prev = x;
        }
    }
    up(id: number) {
        if (this.touches.get(id) === 'stick') this.x = this.y = 0;
        this.touches.delete(id);
    }
    read(dt: number) {
        const held = (...keys: string[]) => Number(keys.some(k => this.keys.has(k) || [...this.touches.values()].includes(k)));
        const input = {
            forward: this.y + held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
            side: this.x,
            turn: this.drag + dt * 2.35 * (held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')),
            act: this.pressed > 0 || !!held('Space', 'act'),
            lift: held('KeyE', 'up') - held('KeyQ', 'down'),
            align: this.align,
        };
        this.pressed = Math.max(0, this.pressed - dt);
        this.drag = 0;
        this.align = false;
        return input;
    }
    draw(s: State, world: unknown, failed: boolean) {
        this.state = s;
        this.modal = ['pause', 'won', 'lost'].includes(s.phase);
        if (this.modal) this.reset();
        const c = this.c,
            w = this.w,
            h = this.h,
            m = s.mode,
            [title, label, total, limit, , tone] = missions[m],
            color = '#' + tone.toString(16).padStart(6, '0');
        c.clearRect(0, 0, w, h);
        const box = (x: number, y: number, width: number, height: number, r: number, fill = glass, line = '') => {
            c.beginPath();
            c.roundRect(x, y, width, height, r);
            c.fillStyle = fill;
            c.fill();
            if (line) {
                c.lineWidth = 1.4;
                c.strokeStyle = line;
                c.stroke();
            }
        };
        const text = (
            v: string,
            x: number,
            y: number,
            size: number,
            fill: string | ReturnType<typeof captionInk> = white,
            align: CanvasTextAlign = 'center',
            max = w - 14,
        ) => {
            c.font = 'bold ' + size + 'px system-ui, sans-serif';
            c.textAlign = align;
            c.textBaseline = 'middle';
            if (typeof fill !== 'string') return paintCaption(c, fill, v, x, y, max);
            c.fillStyle = fill;
            c.fillText(v, x, y, max);
        };
        const circle = (x: number, y: number, r: number, fill: string, line: string) => box(x - r, y - r, 2 * r, 2 * r, r, fill, line);
        const voyage = this.voyage;
        const back = () => {
            if (!voyage) return;
            box(9, 12, 64, 44, 20, glass, color);
            text(voyage.back, 41, 34, 13, white, 'center', 56);
        };
        if (!world) {
            box(0, 0, w, h, 0, ink);
            text(failed ? 'Необходим е браузър с WebGL 2' : 'Зареждане…', w / 2, h / 2, 16, color);
            back();
            return;
        }
        const sailing = s as State & { auto?: boolean; anchored?: boolean };
        const a = s.items[s.goal],
            dist = distance(s, a),
            near = dist <= (voyage ? dockingRange : reach(s)),
            [task, act] = objective(s),
            left = Math.ceil(Math.max(0, (voyage ? voyageLimit : limit) - s.time));
        if (s.flash > 0.92) {
            c.fillStyle = '#ff452633';
            c.fillRect(0, 0, w, h);
        }
        const r = w / 2;
        if (voyage) {
            const panel = Math.min(340, w - 156);
            const leftEdge = r - panel / 2;
            const rightEdge = r + panel / 2;
            box(leftEdge, 10, panel, 50, 16, glass, color);
            text(label + ' ' + Math.min(total, s.score + 1) + '/' + total, leftEdge + 12, 27, 15, white, 'left', panel - 78);
            text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), rightEdge - 12, 27, 17, color, 'right');
            box(leftEdge + 12, 43, panel - 24, 5, 3, '#ffffff33');
            if (left > 0) box(leftEdge + 12, 43, ((panel - 24) * left) / voyageLimit, 5, 3, '#56eabb');
            box(w - 58, 12, 44, 44, 22, glass, color);
            for (const x of [w - 43, w - 33]) box(x, 26, 5, 16, 2, white);
            this.mark = undefined;
            const marker = (world as VoyageScene).marker;
            if (marker.visible) {
                const x = clamp(marker.x * w, 24, w - 24),
                    y = clamp(marker.y * h, 140, h - 134);
                this.mark = { x, y };
                c.save();
                c.translate(x, y);
                c.rotate(Math.PI / 4);
                c.shadowColor = '#ffae00';
                c.shadowBlur = 12;
                box(-15, -15, 30, 30, 4, '#402410ee', color);
                c.restore();
                box(x - 9, y - 6, 18, 13, 3, '#99541c', color);
                box(x - 9, y - 1, 18, 2, 1, color);
                box(x - 2, y - 2, 4, 5, 1, white);
            }
        } else {
            const mw = Math.min(490, w - 76);
            box(12, 12, mw, 47, 15);
            if (frosted) glassButton(c, w - 56, 12, 44, 47);
            else box(w - 56, 12, 44, 47, 15);
            for (const x of [w - 41, w - 31]) box(x, 27, 5, 17, 2, frosted ? darkInk : white);
            text(label + '   ' + s.score + ' / ' + total, 26, 30, 14, white, 'left', mw - 120);
            text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), mw - 2, 35, 18, left < 16 ? '#ff785f' : color, 'right');
            box(26, 44, mw - 90, 5, 3, '#ffffff33');
            box(26, 44, (mw - 90) * clamp(s.hp / 100, 0, 1), 5, 3, s.hp < 35 ? '#ff6458' : '#51e9b0');
        }
        box(r - 143, 70, 286, 40, 20, glass, near ? color : '#ffffff38');
        c.save();
        c.translate(r - 122, 90);
        c.rotate(bearing(s, a) - s.view);
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(0, -11);
        c.lineTo(9, 9);
        c.lineTo(0, 5);
        c.lineTo(-9, 9);
        c.fill();
        c.restore();
        text(
            voyage ? (failed ? voyage.failure : near ? voyage.drop : sailing.auto ? voyage.course : voyage.goal) : task,
            r - 102,
            90,
            13,
            white,
            'left',
            180,
        );
        text((voyage ? Math.ceil(dist) : Math.round(dist)) + ' м', r + 128, 90, 13, color, 'right');
        const resource =
            m === 'kingdom'
                ? Math.floor(s.stock) + ' монети'
                : m === 'island'
                  ? s.stock + '/3 дърво · ' + Math.min(2, s.score - s.stock) + '/2 камък'
                  : m === 'jeep'
                    ? Math.round(s.speed * 3.6) + ' км/ч'
                    : liftable(m)
                      ? Math.round(s.altitude) + ' м ↑'
                      : '';
        if (resource) {
            box(13, 120, 117, 27, 10);
            text(resource, 71, 134, 12, color, 'center', 107);
        }

        const hint =
            s.time < s.until
                ? (voyage?.collected ?? s.notice)
                : voyage
                  ? sailing.anchored
                      ? voyage.anchored
                      : ''
                  : near && m !== 'jeep' && m !== 'city'
                    ? 'Задръж „' + act + '“'
                    : s.phase === 'ready'
                      ? 'Докосни стрелката за посока'
                      : '';
        if (h > 465) {
            const b = Math.min(liftable(m) ? w - 148 : 284, hint.length * 8.6 + 36);
            this.tip.draw(c, hint, r, h - 205, b, () => text(hint, r, h - 205, 13, color, 'center', b - 12));
        }
        circle(79, h - 81, 54, '#0a1a2e66', '#ffffff8c');
        for (let i = 0; i < 4; i++) {
            c.save();
            c.translate(79, h - 81);
            c.rotate((i * Math.PI) / 2);
            text('▲', 0, -41, 12);
            c.restore();
        }
        circle(79 + this.x * 34, h - 81 - this.y * 34, 23, '#ffffffac', white);
        let actionText: string | ReturnType<typeof captionInk> = near || s.action ? ink : color;
        if (voyage) {
            const x = w - 77,
                y = h - 81;
            circle(x, y, 52, near ? '#085759ed' : glass, color);
            circle(x, y, 47, '#ffffff06', color + 'aa');
            c.save();
            c.translate(x, y - 10);
            c.strokeStyle = color;
            c.lineWidth = 3.2;
            c.lineCap = 'round';
            c.beginPath();
            c.arc(0, -12, 4, 0, Math.PI * 2);
            c.moveTo(0, -8);
            c.lineTo(0, 14);
            c.moveTo(-8, -4);
            c.lineTo(8, -4);
            c.moveTo(-14, 4);
            c.quadraticCurveTo(0, 24, 14, 4);
            for (const sign of [-1, 1]) {
                c.moveTo(sign * 14, 10);
                c.lineTo(sign * 14, 4);
                c.lineTo(sign * 8, 6);
            }
            c.stroke();
            c.restore();
            actionText = white;
        } else if (frosted) {
            const active = !!(near || s.action);
            glassButton(c, w - 126, h - 130, 98, 98, active);
            actionText = captionInk(active);
        } else {
            circle(w - 77, h - 81, 52, glass, color);
            circle(w - 77, h - 81, 44, near || s.action ? color : '#ffffff18', color + '66');
        }
        text(voyage && sailing.anchored ? voyage.raise : act, w - 77, h - (voyage ? 60 : 81), 15, actionText, 'center', 80);
        const ring = s.charge || (s.cooldown > 0 ? 1 - s.cooldown / 3 : s.stamina < 100 ? s.stamina / 100 : 0);
        if (ring) {
            c.beginPath();
            c.arc(w - 77, h - 81, 49, -Math.PI / 2, Math.PI * (ring * 2 - 0.5));
            c.lineWidth = 5;
            c.strokeStyle = white;
            c.stroke();
        }
        if (liftable(m))
            for (const d of [-1, 1]) {
                if (frosted) glassButton(c, w - 56, h - 212 + d * 24, 40, 40);
                else circle(w - 36, h - 192 + d * 24, 20, glass, '#ffffff66');
                text(d < 0 ? '+' : '−', w - 36, h - 192 + d * 24, 22, frosted ? captionInk() : color);
            }
        if (s.phase === 'ready' && voyage && h > 465) {
            box(r - 135, h - 33, 270, 25, 12, glass);
            text(voyage.hint, r, h - 21, 12, white, 'center', 252);
        } else if (s.phase === 'ready' && !voyage) {
            const touch = navigator.maxTouchPoints > 0;
            const help = touch ? 'Движение вляво · оглед вдясно' : 'WASD · действие с интервал · F за посока';
            this.help.draw(c, help, r, h - 14, 290, () => text(help, r, h - 14, 12));
        }
        if (this.modal) {
            blurHud(c);
            box(0, 0, w, h, 0, '#06132588');
            if (frosted) canvasDialog(c, r - 155, h / 2 - 119, 310, 238);
            else box(r - 155, h / 2 - 119, 310, 238, 24, '#0b1727f5', color);
            if (this.crest) c.drawImage(this.crest, r - 91, h / 2 - 148, 182, 44.8);
            text((voyage?.title ?? title).toUpperCase(), r, h / 2 - 91, 12, color);
            text(
                s.phase === 'pause' ? 'Пауза' : s.phase === 'won' ? 'Мисията е успешна!' : s.hp <= 0 ? 'Силите свършиха' : 'Времето изтече',
                r,
                h / 2 - 56,
                23,
            );
            text(label + '  ' + s.score + ' / ' + total + '    ·    ' + Math.ceil(s.time) + ' сек.', r, h / 2 - 21, 15);
            if (frosted) {
                canvasGlass(c, r - 112, h / 2 + 7, 224, 45);
                if (s.phase === 'pause') canvasGlass(c, r - 112, h / 2 + 60, 224, 38);
            } else box(r - 112, h / 2 + 7, 224, 45, 14, color);
            text(s.phase === 'pause' ? 'Продължи' : 'Играй отново', r, h / 2 + 29, 16, frosted ? captionInk() : ink);
            if (s.phase === 'pause') text('Започни отначало', r, h / 2 + 79, 14, frosted ? captionInk() : white);
        }
        back();
    }
    destroy() {
        window.removeEventListener('keydown', this.key);
        window.removeEventListener('keyup', this.release);
        window.removeEventListener('blur', this.blur);
    }
}
