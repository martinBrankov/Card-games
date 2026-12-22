import { anchor, bottom, clock, gradient, heading, health, joystick, panel, stickInset, trim } from './instruments';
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
    private chest?: HTMLImageElement;
    private artReady = false;
    /** Share one small atlas between the mission, objective and action controls. */
    private icon(index: number, x: number, y: number, size: number) {
        const c = this.c;
        const key = index < 0 ? 'chest' : 'icons';
        if (!this[key]) {
            const folder = index < 0 ? this.voyage : this.art;
            if (!folder) return;
            const img = this[key] = new Image();
            img.onload = () => { this.artReady = true; };
            img.src = folder + (index < 0 ? 'chest.webp' : 'icons.webp');
        }
        const img = this[key];
        if (!img.complete || !img.naturalWidth) return;
        if (index < 0) c.drawImage(img, x - size / 2, y - size * .39, size, size * .78);
        else c.drawImage(img, index % 4 * 128, Math.floor(index / 4) * 128, 128, 128, x - size / 2, y - size / 2, size, size);
    }
    private readonly tip = new CanvasHint();
    private readonly help = new CanvasHint();
    get needsRedraw() { return this.tip.animating || this.help.animating || this.artReady; }
    started = false;
    modal = false;
    /** The glass look to draw with (the default preset when the page has none). */
    private get frost(): GlassLook {
        return this.uiLook.glass ?? DEFAULT_GLASS;
    }

    constructor(private send: (a: Action) => void, private crest: HTMLCanvasElement | undefined, private readonly texts: ExpeditionTexts, private readonly uiLook: UiLook = CLASSIC_LOOK, private readonly art = '', private readonly voyage = '') {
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
    pause() {
        this.started = true;
        this.reset();
        this.send('pause');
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
        const half = Math.min(390, w - 56) / 2;
        if (!this.uiLook.table?.navigation?.pause && Math.hypot(x - (w / 2 + half - 22), y - 23) < 20) {
            this.pause();
            return;
        }
        if ((y < 85 && Math.abs(x - w / 2) < half) || (this.mark && Math.hypot(x - this.mark.x, y - this.mark.y - 7) < 34)) {
            this.align = true;
            return;
        }
        if (liftable(this.state?.mode || '') && x > w - 69 && y < h - 142 && y > h - 242) {
            this.touches.set(id, y < h - 192 ? 'up' : 'down');
            return;
        }
        if (Math.hypot(x - w + stickInset, y - h + bottom) < 67) {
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
            const a = x - stickInset,
                b = this.h - bottom - y,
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
        this.artReady = false;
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
            c.font = 'bold ' + size + 'px EmeraldLora, Georgia, serif';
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
        const r = w / 2, mw = Math.min(390, w - 56), l = r - mw / 2, right = l + mw;
        const icon = pirate ? 0 : (m === 'island' && s.score === 5 ? 6 : actions[m]);
        const goal = (x: number, y: number, size: number) => {
            if (!pirate) this.icon(goals[a.kind] ?? icon, x, y, size);
            else if (a.kind === 'dock') anchor(c, x, y, size / 44);
            else this.icon(-1, x, y, size);
        };
        const marker = (world as VoyageScene | Scene).marker;
        const meters = fill(t.metres, { n: Math.round(dist) });
        const timer = left < 16 ? '#ff785f' : '#ffcf61';
        const count = Math.min(total, s.score + Number(pirate));
        const hasPause = !!this.uiLook.table?.navigation?.pause;
        panel(c, l, 6, mw, 76, 18);
        c.save();
        c.translate(r, 6);
        c.rotate(Math.PI / 4);
        box(-2, -2, 4, 4, 0, trim);
        c.restore();
        heading(c, l + 26, 23, bearing(s, a) - s.view);
        const end = right - (hasPause ? 17 : 48);
        text(label + '  ' + count + '/' + total, l + 45, 23, 15, white, 'left', end - l - 116);
        clock(c, end - 48, 23, timer);
        text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), end, 23, 16, timer, 'right', 38);
        // Original skin and the editor have no floating header.
        if (!hasPause) {
            circle(right - 22, 23, 14, ink, trim);
            for (const x of [right - 27, right - 20]) box(x, 17, 3.5, 12, 2, white);
        }
        health(c, l + 20, 41, mw - 40, clamp(s.hp / 100, 0, 1));
        box(l + 14, 50, mw - 28, .7, 0, '#ffdc9266');
        goal(l + 34, 66, 29);
        text(task, l + 58, 65, 14, near ? color : white, 'left', mw - (marker?.visible ? 73 : 124));
        if (!marker?.visible) text(meters, right - 15, 65, 13, trim, 'right', 50);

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
        const badgeWidth = m === 'island' ? 170 : m === 'kingdom' ? 105 : 83;
        if (resource) {
            panel(c, l, 89, badgeWidth, 24, 12);
            text(resource, l + badgeWidth / 2, 101, 12, color, 'center', badgeWidth - 14);
        }
        this.mark = undefined;
        if (marker?.visible) {
            const x = clamp(marker.x * w, 24, w - 24);
            const lift = pirate || ['fort', 'fish', 'gate'].includes(a.kind) ? 0 : 35;
            const minY = resource && x < l + badgeWidth + 24 ? 138 : 107;
            const overLift = liftable(m) && x > w - 82;
            const maxY = overLift ? h - 282 : h - 170;
            const y = clamp(marker.y * h - lift, minY, Math.max(minY, maxY));
            this.mark = { x, y };
            c.save();
            c.translate(x, y);
            c.shadowColor = '#ffae00';
            c.shadowBlur = 12;
            const beam = pirate ? 53 : Math.max(43, Math.min(95, marker.y * h - y + 10));
            c.fillStyle = gradient(c, 15, beam - 15, '#ffc655', '#fff7b4', '#ffbc3500');
            c.fillRect(-1, 15, 2, beam - 15);
            c.rotate(Math.PI / 4);
            box(-12, -12, 24, 24, 1.5, '#3a200df2', '#ffda73');
            c.restore();
            goal(x, y, 19);
            box(x - 19, y + 22, 38, 14, 3, '#041722ea', '#efd090aa');
            text(meters, x, y + 29, 10, white, 'center', 34);
        }

        const hint = s.time < s.until ? s.notice
            : near && m !== 'jeep' && m !== 'city' ? fill(t.hold, { action: act }) : '';
        if (h > 465) {
            const b = Math.min(liftable(m) ? w - 148 : 284, hint.length * 8.6 + 36);
            this.tip.draw(c, hint, r, h - 151, b, () => text(hint, r, h - 151, 13, color, 'center', b - 12));
        }
        const ax = w - stickInset, ay = h - bottom;
        joystick(c, ay, this.x, this.y);
        panel(c, ax - 50, ay - 50, 100, 100, 50, !!s.action || near);
        c.beginPath();
        c.arc(ax, ay, 46, 0, Math.PI * 2);
        c.strokeStyle = '#ffcd73d4';
        c.lineWidth = 1;
        c.stroke();
        if (pirate) anchor(c, ax, ay - 14);
        else this.icon(icon, ax, ay - 15, 41);
        text(act, ax, ay + 17, 17, white, 'center', 80);
        const ring = s.charge || (s.cooldown > 0 ? 1 - s.cooldown / 3 : s.stamina < 100 ? s.stamina / 100 : 0);
        if (ring) {
            c.beginPath();
            c.arc(ax, ay, 48, -Math.PI / 2, Math.PI * (ring * 2 - 0.5));
            c.lineWidth = 4;
            c.strokeStyle = '#8affeb';
            c.stroke();
        }
        if (liftable(m))
            for (const d of [-1, 1]) {
                if (this.uiLook.glass) glassButton(c, this.frost, w - 56, h - 212 + d * 24, 40, 40);
                else panel(c, w - 56, h - 212 + d * 24, 40, 40, 20, [...this.touches.values()].includes(d < 0 ? 'up' : 'down'));
                text(d < 0 ? '+' : '−', w - 36, h - 192 + d * 24, 22, this.uiLook.glass ? captionInk(this.frost) : trim);
            }
        if (s.phase === 'ready' && !navigator.maxTouchPoints) {
            const help = t.helpKeys;
            this.help.draw(c, help, r, h - 14, 290, () => text(help, r, h - 14, 12));
        }
        if (this.modal) {
            blurHud(c);
            box(0, 0, w, h, 0, '#06132588');
            if (this.uiLook.glass) canvasDialog(c, this.frost, r - 155, h / 2 - 119, 310, 238);
            else panel(c, r - 155, h / 2 - 119, 310, 238, 24);
            if (this.crest) c.drawImage(this.crest, r - 91, h / 2 - 148, 182, 44.8);
            text(title.toUpperCase(), r, h / 2 - 91, 12, color);
            text(
                s.phase === 'pause' ? t.pause : s.phase === 'won' ? t.won : s.hp <= 0 ? t.spent : t.timeUp,
                r,
                h / 2 - 56,
                23,
            );
            text(fill(t.progress, { label, score: count, total, time: Math.ceil(s.time) }), r, h / 2 - 21, 15);
            if (this.uiLook.glass) {
                canvasGlass(c, r - 112, h / 2 + 7, 224, 45, this.frost.preset);
                if (s.phase === 'pause') canvasGlass(c, r - 112, h / 2 + 60, 224, 38, this.frost.preset);
            } else box(r - 112, h / 2 + 7, 224, 45, 14, trim);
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
