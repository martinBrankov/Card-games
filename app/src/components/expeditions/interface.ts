import { canvasDialog, canvasGlass, paintCaption, captionInk, glassButton } from '../../elements/base/glassCanvas';
import { CLASSIC_LOOK, DEFAULT_GLASS, type GlassLook, type UiLook } from '../../elements/base/look';
import { CanvasHint } from '../base/hintTiming';
import { blurHud } from '../base/blurHud';
import { bearing, clamp, distance, missions, reach, type ExpeditionFrame, type Mode, type State } from './world';

/** Every word of an expedition's screen (the game gives them; `{name}` places are filled in). */
export interface ExpeditionTexts {
    /** Each mission's name and what its counter counts. */
    missions: Record<Mode, { title: string; label: string }>;
    noWebgl: string;
    loading: string;
    metres: string;
    metresUp: string;
    coins: string;
    materials: string;
    speed: string;
    hold: string;
    tapArrow: string;
    helpTouch: string;
    helpKeys: string;
    pause: string;
    won: string;
    spent: string;
    timeUp: string;
    progress: string;
    resume: string;
    again: string;
    restart: string;
}

/** A text with its `{name}` places filled in. */
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
import type { VoyageScene } from './VoyageScene';
import type { Scene } from './Scene';

const actions = { lion: 0, west: 1, space: 2, city: 3, eagle: 4, jeep: 5, kingdom: 6, island: 7, shark: 8, dino: 9, dragon: 10 };
const goals: Record<string, number> = { fort: 11, gazelle: 12, mustang: 13, fish: 14, logs: 15, keep: 11, shelter: 11, camp: 6, corral: 11 };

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
    private icons?: HTMLImageElement;
    /** Share one small atlas between the mission, objective and action controls. */
    private icon(index: number, x: number, y: number, size: number) {
        const c = this.c;
        if (!this.icons) {
            if (!this.art) return;
            this.icons = new Image();
            this.icons.src = this.art + 'icons.webp';
        }
        if (!this.icons.complete || !this.icons.naturalWidth) return;
        c.save();
        c.drawImage(this.icons, index % 4 * 128, Math.floor(index / 4) * 128, 128, 128, x - size / 2, y - size / 2, size, size);
        c.restore();
    }
    private readonly tip = new CanvasHint();
    private readonly help = new CanvasHint();
    get animatingHint() { return this.tip.animating || this.help.animating; }
    started = false;
    modal = false;
    /** The glass look to draw with (the default preset when the page has none). */
    private get frost(): GlassLook {
        return this.uiLook.glass ?? DEFAULT_GLASS;
    }

    constructor(private send: (a: Action) => void, private crest: HTMLCanvasElement | undefined, private readonly texts: ExpeditionTexts, private readonly uiLook: UiLook = CLASSIC_LOOK, private readonly art = '') {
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
        if (this.modal) {
            if (Math.abs(x - w / 2) < 114) {
                if (Math.abs(y - h / 2 - 29) < 23) this.send('pause');
                else if (this.state?.phase === 'pause' && Math.abs(y - h / 2 - 79) < 23) this.send('restart');
            }
            return;
        }
        const pauseX = this.state?.mode === 'pirate' ? w - 34 : w / 2 + Math.min(490, w - 76) / 2 - 2;
        if (Math.hypot(x - pauseX, y - 33) < 27) {
            this.reset();
            this.send('pause');
            return;
        }
        if ((y < 112 && Math.abs(x - w / 2) < Math.min(266, w / 2 - 12)) || (this.mark && Math.hypot(x - this.mark.x, y - this.mark.y) < 35)) {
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
        const held = (...keys: string[]) => Number(keys.some((k) => this.keys.has(k) || [...this.touches.values()].includes(k)));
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
    draw(s: ExpeditionFrame, world: unknown, failed: boolean) {
        const t = this.texts;
        this.state = s;
        this.modal = ['pause', 'won', 'lost'].includes(s.phase);
        if (this.modal) this.reset();
        const c = this.c,
            w = this.w,
            h = this.h,
            m = s.mode,
            [total, limit, , tone] = missions[m],
            { title, label } = t.missions[m],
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
        const text = (v: string, x: number, y: number, size: number, fill: string | ReturnType<typeof captionInk> = white, align: CanvasTextAlign = 'center', max = w - 14) => {
            c.font = 'bold ' + size + (m === 'pirate' ? 'px system-ui, sans-serif' : 'px EmeraldLora, Georgia, serif');
            c.textAlign = align;
            c.textBaseline = 'middle';
            if (typeof fill !== 'string') return paintCaption(c, fill, v, x, y, max);
            c.fillStyle = fill;
            c.fillText(v, x, y, max);
        };
        const circle = (x: number, y: number, r: number, fill: string, line: string) => box(x - r, y - r, 2 * r, 2 * r, r, fill, line);
        if (!world) {
            box(0, 0, w, h, 0, ink);
            text(failed ? t.noWebgl : t.loading, w / 2, h / 2, 16, color);
            return;
        }
        const a = s.items[s.goal],
            dist = distance(s, a),
            near = dist <= reach(s),
            [task, act] = s.objective,
            left = Math.ceil(Math.max(0, limit - s.time));
        if (s.flash > 0.92) {
            c.fillStyle = '#ff452633';
            c.fillRect(0, 0, w, h);
        }
        const pirate = m === 'pirate';
        const mw = Math.min(490, w - 76);
        const trim = '#ffd778', navy = 'rgba(5,24,43,0.93)';
        const r = w / 2;
        const icon = pirate ? 0 : (m === 'island' && s.score === 5 ? 6 : actions[m]);
        const goalIcon = goals[a.kind] ?? icon;
        if (pirate) box(12, 12, mw, 47, 15, glass, color);
        else box(r - (mw + 42) / 2, 10, mw + 42, 87, 18, navy, trim);
        if (!pirate) circle(r + mw / 2 - 2, 33, 17, '#142d42', trim);
        if (pirate) {
            if (this.uiLook.glass) glassButton(c, this.frost, w - 56, 12, 44, 47);
            else box(w - 56, 12, 44, 47, 15, glass, color);
            for (const x of [w - 41, w - 31]) box(x, 27, 5, 17, 2, this.uiLook.glass ? this.frost.preset.text : white);
            text(label + '   ' + Math.min(total, s.score + 1) + ' / ' + total, 26, 30, 14, white, 'left', mw - 120);
            text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), mw - 2, 35, 18, left < 16 ? '#ff785f' : color, 'right');
            box(26, 44, mw - 90, 5, 3, '#ffffff33');
            box(26, 44, (mw - 90) * clamp(s.hp / 100, 0, 1), 5, 3, s.hp < 35 ? '#ff6458' : '#51e9b0');
        } else {
            const l = r - mw / 2 - 7;
            for (const x of [r + mw / 2 - 8, r + mw / 2 + 1]) box(x, 26, 4, 14, 2, white);
            text(label + '  ' + s.score + ' / ' + total, l + 26, 31, 16, white, 'left', mw - 125);
            text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), r + mw / 2 - 28, 31, 18, left < 16 ? '#ff785f' : color, 'right');
            const fraction = clamp(s.hp / 100, 0, 1);
            box(l, 47, mw - 19, 6, 3, '#ffffff33');
            box(l, 47, (mw - 19) * fraction, 6, 3, s.hp < 35 ? '#ff6458' : '#51e9b0');
            box(l, 60, mw + 14, 1, 0, '#ffdc9255');
            this.icon(goalIcon, l + 11, 78, 28);
            text(task, l + 30, 78, 14, near ? color : white, 'left', mw - 70);
            text(fill(this.texts.metres, { n: Math.round(dist) }), l + mw + 13, 78, 13, color, 'right', 50);
        }
        this.mark = undefined;
        {
            const marker = (world as VoyageScene | Scene).marker;
            if (marker?.visible) {
                const x = clamp(marker.x * w, 24, w - 24);
                const lift = a.kind === 'fort' || a.kind === 'fish' || a.kind === 'gate' ? 0 : 35;
                const hasBadge = liftable(m) || m === 'kingdom' || m === 'island' || m === 'jeep';
                const minY = hasBadge && x < r - mw / 2 + 127 ? 156 : 122;
                const y = pirate ? clamp(marker.y * h, 140, h - 134) : clamp(marker.y * h - lift, minY, h - 155);
                if (!pirate && marker.y * h > y + 38) {
                    c.save();
                    c.shadowColor = '#ffae00';
                    c.shadowBlur = 7;
                    box(x - 1, y + 36, 2, marker.y * h - y - 28, 1, '#ffde79');
                    c.restore();
                }
                this.mark = { x, y };
                c.save();
                c.translate(x, y);
                c.rotate(Math.PI / 4);
                c.shadowColor = '#ffae00';
                c.shadowBlur = 12;
                box(-15, -15, 30, 30, 4, '#402410ee', color);
                c.restore();
                if (!pirate) {
                    this.icon(goalIcon, x, y, 27);
                    box(x - 21, y + 22, 42, 16, 4, navy, trim);
                    text(fill(this.texts.metres, { n: Math.round(dist) }), x, y + 30, 11, white, 'center', 38);
                } else if (a.kind === 'dock') {
                    box(x - 6, y - 9, 2, 18, 1, white);
                    box(x - 4, y - 9, 11, 8, 1, color);
                } else {
                    box(x - 9, y - 6, 18, 13, 3, '#99541c', color);
                    box(x - 9, y - 1, 18, 2, 1, color);
                    box(x - 2, y - 2, 4, 5, 1, white);
                }
            }
        }
        if (pirate) box(r - 143, 70, 286, 40, 20, glass, near ? color : '#ffffff38');
        c.save();
        c.translate(pirate ? r - 122 : r - mw / 2 + 3, pirate ? 90 : 31);
        c.rotate(bearing(s, a) - s.view);
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(0, -11);
        c.lineTo(9, 9);
        c.lineTo(0, 5);
        c.lineTo(-9, 9);
        c.fill();
        c.restore();
        if (pirate) text(task, r - 102, 90, 13, white, 'left', 180);
        if (pirate) text(fill(t.metres, { n: Math.round(dist) }), r + 128, 90, 13, color, 'right');
        const resource =
            m === 'kingdom'
                ? fill(t.coins, { n: Math.floor(s.stock) })
                : m === 'island'
                  ? fill(t.materials, { wood: s.stock, stone: Math.min(2, s.score - s.stock) })
                  : m === 'jeep'
                    ? fill(t.speed, { n: Math.round(s.speed * 3.6) })
                    : liftable(m)
                      ? fill(t.metresUp, { n: Math.round(s.altitude) })
                      : '';
        if (resource) {
            box(r - mw / 2 - 19, 106, 122, 26, 12, navy, trim);
            text(resource, r - mw / 2 + 42, 119, 12, color, 'center', 114);
        }

        const hint =
            s.time < s.until
                ? s.notice
                : near && m !== 'jeep' && m !== 'city'
                  ? fill(t.hold, { action: act })
                  : s.phase === 'ready'
                    ? t.tapArrow
                    : '';
        if (h > 465) {
            const b = Math.min(liftable(m) ? w - 148 : 284, hint.length * 8.6 + 36);
            const line = h - (pirate ? 205 : 157);
            this.tip.draw(c, hint, r, line, b, () => text(hint, r, line, 13, color, 'center', b - 12));
        }
        circle(79, h - 81, 54, '#0a1a2e66', '#ffffff8c');
        for (let i = 0; i < 4; i++) {
            c.save();
            c.translate(79, h - 81);
            c.rotate((i * Math.PI) / 2);
            text('▲', 0, -41, 12);
            c.restore();
        }
        circle(79 + this.x * 34, h - 81 - this.y * 34, 23, pirate ? '#ffffffac' : '#6adcd8d9', white);

        if (pirate) {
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
        } else {
            const x = w - 77, y = h - 81;
            circle(x, y, 52, s.action ? '#137064' : near ? '#0d504b' : navy, trim);
            circle(x, y, 47, '#ffffff04', color + 'b0');
            this.icon(icon, x, y - 14, 44);
        }
        text(act, w - 77, h - 60, pirate ? 15 : 17, white, 'center', 80);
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
                if (this.uiLook.glass) glassButton(c, this.frost, w - 56, h - 212 + d * 24, 40, 40);
                else circle(w - 36, h - 192 + d * 24, 20, glass, '#ffffff66');
                text(d < 0 ? '+' : '−', w - 36, h - 192 + d * 24, 22, this.uiLook.glass ? captionInk(this.frost) : color);
            }
        if (s.phase === 'ready') {
            const touch = navigator.maxTouchPoints > 0;
            const help = touch ? t.helpTouch : t.helpKeys;
            this.help.draw(c, help, r, h - 14, 290, () => text(help, r, h - 14, 12));
        }
        if (this.modal) {
            blurHud(c);
            box(0, 0, w, h, 0, '#06132588');
            if (this.uiLook.glass) canvasDialog(c, this.frost, r - 155, h / 2 - 119, 310, 238);
            else box(r - 155, h / 2 - 119, 310, 238, 24, '#0b1727f5', color);
            if (this.crest) c.drawImage(this.crest, r - 91, h / 2 - 148, 182, 44.8);
            text(title.toUpperCase(), r, h / 2 - 91, 12, color);
            text(
                s.phase === 'pause' ? t.pause : s.phase === 'won' ? t.won : s.hp <= 0 ? t.spent : t.timeUp,
                r,
                h / 2 - 56,
                23,
            );
            text(fill(t.progress, { label, score: s.score, total, time: Math.ceil(s.time) }), r, h / 2 - 21, 15);
            if (this.uiLook.glass) {
                canvasGlass(c, r - 112, h / 2 + 7, 224, 45, this.frost.preset);
                if (s.phase === 'pause') canvasGlass(c, r - 112, h / 2 + 60, 224, 38, this.frost.preset);
            } else box(r - 112, h / 2 + 7, 224, 45, 14, color);
            text(s.phase === 'pause' ? t.resume : t.again, r, h / 2 + 29, 16, this.uiLook.glass ? captionInk(this.frost) : ink);
            if (s.phase === 'pause') text(t.restart, r, h / 2 + 79, 14, this.uiLook.glass ? captionInk(this.frost) : white);
        }
    }
    destroy() {
        window.removeEventListener('keydown', this.key);
        window.removeEventListener('keyup', this.release);
        window.removeEventListener('blur', this.blur);
    }
}
