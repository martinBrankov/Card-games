import { canvasDialog, canvasGlass, paintCaption, captionInk, glassButton } from '../../elements/base/glassCanvas';
import { CLASSIC_LOOK, DEFAULT_GLASS, type GlassLook, type UiLook } from '../../elements/base/look';
import { CanvasHint } from '../base/hintTiming';
import { blurHud } from '../base/blurHud';
import { camps, colors, distance, height, idle, radius, stream, type Point, type Valley } from './valley';

/** Every word of the valley's screen (the game gives them; `{name}` places are filled in). */
export interface WildTexts {
    /** The packs, yours first, and the five lands (in `camps` order). */
    packs: string[];
    camps: string[];
    north: string;
    reload: string;
    title: string;
    banner: string;
    progress: string;
    metres: string;
    hunt: string;
    howl: string;
    keys: string;
    claim: string;
    touchHint: string;
    keyHint: string;
    lookHint: string;
    pause: string;
    won: string;
    lost: string;
    rules: string[];
    standing: string;
    resume: string;
    freePlay: string;
    again: string;
    newGame: string;
}

/** A text with its `{name}` places filled in. */
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
import type { ValleyRenderer } from './World';

const gold = '#f5d490',
    paper = '#fff6df',
    night = 'rgba(12,28,30,.83)';
const touch = () => navigator.maxTouchPoints > 0;
const claw = 'M-14 12 Q-12 -6 -3 -12 Q-10 -2 -10 12 Z M-6 15 Q-5 -6 6 -15 Q-2 -2 -1 12 Z M3 13 Q5 -4 15 -11 Q8 -1 8 9 Z';
const moon = 'M1 -13 A13 13 0 1 0 13 3 A11 11 0 0 1 1 -13 M8 -11 L9 -7 L13 -6 L9 -5 L8 -1 L7 -5 L3 -6 L7 -7 Z';
const wolf =
    'M-17 -17 L-7 -10 L0 -12 L7 -10 L17 -17 L15 -4 L19 5 L11 4 L0 19 L-11 4 L-19 5 L-15 -4Z M-13 -10 L-9 -7 L-13 -5 Z M13 -10 L9 -7 L13 -5 Z M-12 -2 L-5 5 L-3 5 L-5 1 Z M12 -2 L5 5 L3 5 L5 1 Z M-4 10 L0 14 L4 10 Z';
const heart = 'M0 6 L-6 0 Q-8 -7 -3 -6 L0 -4 L3 -6 Q8 -7 6 0Z';
const bolt = 'M2 -8 L-6 1 L-1 1 L-3 8 L6 -2 L1 -2 Z';
const arrow = 'M0 -8 L6 7 L0 4 L-6 7Z';
const diamond = 'M0 -7 L6 0 L0 7 L-6 0Z';
const icons = new Map<string, Path2D>();
export type Action = 'pause' | 'restart';
/** The same hit targets and drawing coordinates work for Pixi and native PointerEvents. */
export class Interface {
    canvas = document.createElement('canvas');
    private ctx = this.canvas.getContext('2d')!;
    private w = 1;
    private h = 1;
    private unit = 1;
    private joy?: { id: number; x: number; y: number; dx: number; dy: number };
    private look?: { id: number; x: number; y: number };
    private hunting?: number;
    private keys = new Set<string>();
    private controls = idle();
    private clean = new AbortController();
    private state?: Valley;
    private map = document.createElement('canvas');
    private readonly tip = new CanvasHint();
    private readonly help = new CanvasHint();
    get animatingHint() { return this.tip.animating || this.help.animating; }
    started = false;
    /** The glass look to draw with (the default preset when the page has none). */
    private get frost(): GlassLook {
        return this.uiLook.glass ?? DEFAULT_GLASS;
    }

    constructor(private action: (type: Action) => void, private crest: HTMLCanvasElement | undefined, private readonly texts: WildTexts, private readonly uiLook: UiLook = CLASSIC_LOOK) {
        this.map.width = this.map.height = 220;
        const m = this.map.getContext('2d')!;
        m.translate(110, 110);
        m.fillStyle = '#243e39';
        m.fillRect(-110, -110, 220, 220);
        for (let z = -110; z < 110; z += 2)
            for (let x = -110; x < 110; x += 2) {
                const y = height(x, z);
                m.fillStyle = Math.abs(x - stream(z)) < 5 ? '#558a9b' : y > 2.65 ? '#547052' : y > 1.3 ? '#3e5a44' : '#334f42';
                m.fillRect(x, z, 2, 2);
            }
        const options = { signal: this.clean.signal };
        const onKey = (e: KeyboardEvent) => {
            if (
                e.altKey ||
                e.ctrlKey ||
                e.metaKey ||
                ![
                    'KeyW',
                    'KeyS',
                    'KeyA',
                    'KeyD',
                    'ArrowLeft',
                    'ArrowRight',
                    'ArrowUp',
                    'ArrowDown',
                    'KeyE',
                    'ShiftLeft',
                    'ShiftRight',
                    'Space',
                    'KeyP',
                    'Escape',
                    'Enter',
                ].includes(e.code)
            )
                return;
            if ((e.target as HTMLElement)?.closest('button,input,textarea,select') && e.type === 'keydown') return;
            if (e.type === 'keyup') {
                this.keys.delete(e.code);
                return;
            }
            e.preventDefault();
            if (e.repeat) return;
            this.started = true;
            if (e.code === 'Escape' || e.code === 'KeyP' || (this.modal && e.code === 'Enter')) {
                this.toggle();
                return;
            }
            this.keys.add(e.code);
            if (e.code === 'KeyE') this.controls.call = true;
            if (e.code === 'Space') this.controls.hunt = true;
        };
        window.addEventListener('keydown', onKey, options);
        window.addEventListener('keyup', onKey, options);
        window.addEventListener(
            'blur',
            () => {
                this.clear();
                if (this.started && !this.modal) this.toggle();
            },
            options,
        );
        document.addEventListener(
            'visibilitychange',
            () => {
                if (document.hidden && this.started && !this.modal) this.toggle();
            },
            options,
        );
    }
    get modal() {
        return this.state && ['pause', 'won', 'lost'].includes(this.state.phase);
    }
    private clear() {
        this.joy = this.look = this.hunting = undefined;
        this.keys.clear();
        this.controls = idle();
    }
    private toggle(action: Action = 'pause') {
        this.clear();
        this.action(action);
    }
    resize(w: number, h: number) {
        this.unit = Math.max(0.55, Math.min(w / 375, h / 374, 1.22));
        this.w = w / this.unit;
        this.h = h / this.unit;
        const scale = Math.min(2, Math.max(1.3, devicePixelRatio) * this.unit);
        this.clear();
        this.canvas.width = Math.round(this.w * scale);
        this.canvas.height = Math.round(this.h * scale);
        this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }
    down(id: number, px: number, py: number) {
        const x = px / this.unit,
            y = py / this.unit,
            w = this.w,
            h = this.h;
        this.started = true;
        if (this.modal) {
            if (Math.abs(x - w / 2) < 130 && Math.abs(y - h / 2 - 83) < 26) this.toggle();
            else if (this.state?.phase === 'won' && Math.abs(x - w / 2) < 110 && Math.abs(y - h / 2 - 128) < 18) this.toggle('restart');
            return;
        }
        if (Math.hypot(w - 132 - x, 34 - y) < 24) {
            this.toggle();
            return;
        }
        if (Math.hypot(x - w + 57, y - h + 71) < 44) {
            this.hunting = id;
            this.controls.hunt = true;
        } else if (Math.hypot(x - w + 128, y - h + 51) < 32) this.controls.call = true;
        else if (x < w * 0.47 && y > h * 0.55 && !this.joy) this.joy = { id, x, y, dx: 0, dy: 0 };
        else this.look = { id, x, y };
    }
    move(id: number, px: number, py: number) {
        const x = px / this.unit,
            y = py / this.unit;
        const j = this.joy,
            l = this.look;
        if (j?.id === id) {
            j.dx = x - j.x;
            j.dy = y - j.y;
        }
        if (l?.id === id) {
            this.controls.turn -= (x - l.x) * 0.007;
            this.controls.tilt += (y - l.y) * 0.005;
            l.x = x;
            l.y = y;
        }
    }
    up(id: number) {
        if (this.joy?.id === id) this.joy = undefined;
        if (this.look?.id === id) this.look = undefined;
        if (this.hunting === id) this.hunting = undefined;
    }
    read(dt: number) {
        const held = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b));
        const k = this.controls,
            j = this.joy;
        const d = j ? Math.hypot(j.dx, j.dy) : 0;
        k.forward = j ? -j.dy / Math.max(33, d) : held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
        k.right = j ? j.dx / Math.max(33, d) : 0;
        k.turn += (held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')) * dt * 2.35;
        k.run = d > 42 || !!held('ShiftLeft', 'ShiftRight');
        k.hunt ||= this.hunting !== undefined || this.keys.has('Space');
        this.controls = idle();
        return k;
    }
    private disc(x: number, y: number, r: number, fill: string, edge = gold, line = 1) {
        const c = this.ctx;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fillStyle = fill;
        c.fill();
        if (line) {
            c.lineWidth = line;
            c.strokeStyle = edge;
            c.stroke();
        }
    }
    private box(x: number, y: number, w: number, h: number, r: number, fill = night, edge = '') {
        const c = this.ctx;
        c.beginPath();
        if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, r);
        else c.rect(x, y, w, h);
        c.fillStyle = fill;
        c.fill();
        if (edge) {
            c.lineWidth = 1;
            c.strokeStyle = edge;
            c.stroke();
        }
    }
    private icon(path: string, x: number, y: number, size = 1, color = paper) {
        const c = this.ctx;
        if (!icons.has(path)) icons.set(path, new Path2D(path));
        c.save();
        c.translate(x, y);
        c.scale(size, size);
        c.fillStyle = color;
        c.fill(icons.get(path)!, 'evenodd');
        c.restore();
    }
    private text(t: string, x: number, y: number, size = 12, color: string | ReturnType<typeof captionInk> = paper, align: CanvasTextAlign = 'center', serif = false) {
        const c = this.ctx;
        c.font = 'bold ' + size + 'px ' + (serif ? 'Georgia,serif' : 'Arial,sans-serif');
        c.textBaseline = 'middle';
        c.textAlign = align;
        if (typeof color !== 'string') return paintCaption(c, color, t, x, y);
        c.fillStyle = color;
        c.shadowColor = '#081619';
        c.shadowBlur = 4;
        c.shadowOffsetY = 1;
        c.fillText(t, x, y);
        c.shadowBlur = c.shadowOffsetY = 0;
    }
    private radar(s: Valley, p: Point) {
        const c = this.ctx;
        c.save();
        c.translate(this.w - 60, 61);
        this.disc(0, 0, 48, night, gold, 1.5);
        this.disc(0, 0, 44, '#12271f', '#987f52');
        c.clip();
        c.rotate(-s.yaw);
        c.drawImage(this.map, -44, -44, 88, 88);
        const scale = 44 / radius;
        for (const a of s.animals) {
            if (a.rest || a === p) continue;
            const x = a.x * scale,
                y = a.z * scale;
            if (a.kind === 'wolf') this.disc(x, y, 2.4, colors[a.team], '#162724');
            else if (distance(a, p) < 35) this.disc(x, y, 1.65, paper, '', 0);
        }
        camps.forEach((v, i) => {
            this.icon(diamond, v.x * scale, v.z * scale, 0.9, '#122622');
            this.icon(diamond, v.x * scale, v.z * scale, 0.63, colors[s.owner[i]]);
        });
        c.save();
        c.translate(p.x * scale, p.z * scale);
        c.rotate(s.yaw);
        this.icon(arrow, 0, 0, 1.02, '#15272c');
        this.icon(arrow, 0, 0, 0.76, '#ffffff');
        c.restore();
        c.restore();
        this.text(this.texts.north, this.w - 60 - 45 * Math.sin(s.yaw), 61 - 45 * Math.cos(s.yaw), 11, gold);
    }
    draw(s: Valley, world?: ValleyRenderer, failed = false) {
        this.state = s;
        const c = this.ctx,
            w = this.w,
            h = this.h,
            p = s.animals[0],
            score = s.owner.filter((t) => t === 0).length;
        c.clearRect(0, 0, w, h);
        if (!world) {
            this.box(0, 0, w, h, 0, '#11282c');
            this.text(failed ? this.texts.reload : this.texts.title, w / 2, h / 2, 24, gold, 'center', true);
            return;
        }
        const grad = c.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#06192377');
        grad.addColorStop(0.24, '#0c182000');
        grad.addColorStop(0.76, '#0c182000');
        grad.addColorStop(1, '#111a2199');
        c.fillStyle = grad;
        c.fillRect(0, 0, w, h);
        this.box(25, 17, 172, 54, 10, night, '#d7c39190');
        this.disc(43, 44, 31, '#11232c', gold, 1.6);
        this.disc(43, 44, 27, '#213941', '#d7c39175');
        this.icon(wolf, 43, 44, 1.07, gold);
        this.text(this.texts.packs[0], 83, 30, 14, paper, 'left', true);
        this.icon(heart, 88, 46, 0.78, '#ff836d');
        this.icon(bolt, 88, 59, 0.8, '#a4efcc');
        [p.hp, s.stamina].forEach((value, i) => {
            this.box(99, 43 + i * 13, 86, 6, 3, '#060e18');
            this.box(99, 43 + i * 13, Math.max(0, value * 0.86), 6, 3, i ? '#6fdcbb' : '#fa7862');
        });
        this.box(16, 82, 181, 26, 13, night);
        this.icon(diamond, 30, 95, 0.76, gold);
        this.text(fill(this.texts.progress, { lands: score, hunts: s.kills[0] }), 45, 96, 12, paper, 'left');
        this.radar(s, p);
        if (this.uiLook.glass) glassButton(c, this.frost, w - 150, 16, 36, 36);
        else this.disc(w - 132, 34, 18, night, '#f1dea9aa');
        for (const dx of [-5, 2]) this.box(w - 132 + dx, 28, 3.5, 12, 1, this.uiLook.glass ? this.frost.preset.text : paper);
        if (w > 665) {
            this.text(this.texts.banner, w / 2, 29, 17, paper, 'center', true);
            this.text('◆   ' + this.texts.camps[camps.indexOf(camps.reduce((a, b) => (distance(a, p) < distance(b, p) ? a : b)))] + '   ◆', w / 2, 51, 12, gold);
        }
        const region = camps.findIndex((v) => distance(v, p) < 9);
        const ahead = camps
            .map((v, i) => ({ v, i, d: distance(v, p) }))
            .filter(({ i, d }) => s.owner[i] !== 0 && d > 8 && d < 68)
            .sort((a, b) => a.d - b.d)[0];
        if (ahead) {
            const { v, i, d } = ahead;
            const spot = world.project(v.x, height(v.x, v.z) + 4.8, v.z);
            if (spot && spot.y / this.unit > 136) {
                const x = spot.x / this.unit,
                    y = spot.y / this.unit;
                this.icon(diamond, x, y, 1.44, night);
                this.icon(diamond, x, y, 1.14, colors[s.owner[i]]);
                this.icon(diamond, x, y, 0.55, night);
                this.text(fill(this.texts.metres, { n: Math.round(d) }), x, y - 18, 11, paper);
            }
        }
        const target = s.animals
            .filter((a) => a !== p && a.team !== 0 && !a.rest && distance(a, p) < 24)
            .sort((a, b) => distance(p, a) - distance(p, b))[0];
        if (target) {
            const pos = world.project(
                target.x,
                height(target.x, target.z) + (target.kind === 'stag' ? 3.26 : target.kind === 'wolf' ? 2.45 : 1.55),
                target.z,
            );
            if (pos) {
                const x = pos.x / this.unit,
                    y = pos.y / this.unit;
                const d = Math.round(distance(p, target)),
                    label = (target.kind === 'wolf' ? this.texts.packs[target.team] + '  ' : '') + fill(this.texts.metres, { n: d });
                const width = target.kind === 'wolf' ? 103 : 47;
                if (y > 126 && x > width / 2 && x < w - width / 2) {
                    this.box(x - width / 2, y - 22, width, 20, 10, night);
                    this.text(label, x, y - 11, 11, colors[target.team]);
                    this.icon(diamond, x, y + 5, 0.67, colors[target.team]);
                }
            }
        }
        const button = (x: number, y: number, r: number, path: string, label: string, active: boolean) => {
            if (this.uiLook.glass) {
                const color = glassButton(c, this.frost, x - r, y - r, r * 2, r * 2, active);
                this.icon(path, x, y - 5, r / 35, color);
                this.text(label, x, y + r * 0.49, r > 32 ? 12 : 10, captionInk(this.frost, active));
                return;
            }
            this.disc(x, y, r, active ? '#885926dc' : night, gold, 1.5);
            this.disc(x, y, r - 4, 'transparent', '#e5c9926b');
            this.icon(path, x, y - 5, r / 35, gold);
            this.text(label, x, y + r * 0.49, r > 32 ? 12 : 10);
        };
        button(w - 57, h - 71, 39, claw, this.texts.hunt, this.hunting !== undefined || this.keys.has('Space'));
        button(w - 128, h - 51, 28, moon, this.texts.howl, s.howl > 0);
        if (this.joy || touch() || w < 650) {
            const j = this.joy,
                x = j?.x ?? 78,
                y = j?.y ?? h - 81;
            const scale = j ? Math.max(1, Math.hypot(j.dx, j.dy) / 39) : 1;
            this.disc(x, y, 52, '#13222d66', '#fff5d6ac', 1.5);
            for (let i = 0; i < 4; i++) {
                c.save();
                c.translate(x, y);
                c.rotate((i * Math.PI) / 2);
                this.icon(arrow, 0, -41, 0.58, '#ffefcfc9');
                c.restore();
            }
            this.disc(x + (j?.dx ?? 0) / scale, y + (j?.dy ?? 0) / scale, 23, '#fff6df60', '#fff8de', 1.5);
        } else {
            const keys = this.texts.keys;
            this.help.draw(c, keys, 218, h - 36, 400, () => this.text(keys, 218, h - 36, 13));
        }
        const tip =
            s.time < s.until
                ? s.message
                : region >= 0 && s.owner[region] !== 0
                  ? fill(this.texts.claim, { land: this.texts.camps[region] })
                  : !this.started
                    ? touch()
                        ? this.texts.touchHint
                        : this.texts.keyHint
                    : s.time < 8
                      ? this.texts.lookHint
                      : '';
        if (h > 510) {
            c.font = 'bold 12px Arial';
            const width = c.measureText(tip).width + 29;
            const y = h - (w > 665 ? 95 : 160);
            this.tip.draw(c, tip, w / 2, y, width, () => this.text(tip, w / 2, y, 12, paper));
        }
        if (p.hurt) {
            c.fillStyle = 'rgba(248,52,22,' + p.hurt * 0.6 + ')';
            c.fillRect(0, 0, w, h);
        }
        if (!this.modal) return;
        blurHud(c);
        c.fillStyle = '#09131f76';
        c.fillRect(0, 0, w, h);
        const x = w / 2,
            y = h / 2;
        if (this.uiLook.glass) canvasDialog(c, this.frost, x - 165, y - 149, 330, 300);
        else this.box(x - 165, y - 149, 330, 300, 18, '#10252af7', gold);
        if (this.crest) c.drawImage(this.crest, x - 104, y - 182, 208, 51.2);
        this.text(s.phase === 'pause' ? this.texts.pause : s.phase === 'won' ? this.texts.won : this.texts.lost, x, y - 115, 24, gold, 'center', true);
        this.texts.rules.forEach((line, i) => this.text(line, x, y - [81, 54, 33, 12][i], 13));
        this.texts.packs.forEach((name, i) => {
            this.text(name, x + (i - 1) * 100, y + 19, 13, colors[i]);
            this.text(fill(this.texts.standing, { lands: s.owner.filter((t) => t === i).length, hunts: s.kills[i] }), x + (i - 1) * 100, y + 40, 11);
        });
        if (this.uiLook.glass) {
            canvasGlass(this.ctx, x - 115, y + 63, 230, 41, this.frost.preset);
            if (s.phase === 'won') canvasGlass(this.ctx, x - 110, y + 111, 220, 34, this.frost.preset);
        } else this.box(x - 115, y + 63, 230, 41, 20, '#a3672e', gold);
        this.text(s.phase === 'pause' ? this.texts.resume : s.phase === 'won' ? this.texts.freePlay : this.texts.again, x, y + 84, 16, this.uiLook.glass ? captionInk(this.frost) : paper);
        if (s.phase === 'won') this.text(this.texts.newGame, x, y + 128, 13, this.uiLook.glass ? captionInk(this.frost) : gold);
    }
    destroy() {
        this.clean.abort();
    }
}
