import { styleCaption, GlassPanes } from '../elements/base/glass';
import { fadeHint, shadeHint } from './base/hint';
import { Container, Graphics, Rectangle, Sprite, Texture, Text, type FederatedPointerEvent } from 'pixi.js';
import { popupBlur } from './base/popupBlur';
import { Component, type ComponentContext } from './base/Component';
import type { Settings } from '../elements';
import { SprintCanvas } from './SprintCanvas';
import type { ForestWorld } from './ForestWorld';

export interface SprintState {
    phase: 'ready' | 'running' | 'over' | 'paused';
    x: number;
    lane: number;
    y: number;
    vy: number;
    floor: number;
    cameraFloor: number;
    time: number;
    distance: number;
    slide: number;
    slideSince: number;
    safe: number;
    hearts: number;
    coins: number;
    best: number;
    score: number;
    objects: readonly { at: number; lane: number; height: number; kind: string }[];
}
/** Every word of the runner's screen (the game gives them; `{name}` places are filled in). */
export interface SprintTexts {
    keys: string;
    starting: string;
    loading: string;
    metres: string;
    title: string;
    paused: string;
    over: string;
    result: string;
    best: string;
    start: string;
    resume: string;
    again: string;
}

export interface SprintViewConfig {
    lite: boolean;
    /** The forest-sprint pack's address for the 3D models (`host.packUrl`); '' = the drawn shapes only. */
    models: string;
    title: string;
    coin: string;
    heart: string;
    texts: SprintTexts;
}
type Config = SprintViewConfig;

const DEFAULTS: Config = {
    models: '',
    title: '',
    coin: '',
    heart: '',
    lite: false,
    texts: { keys: '', starting: '', loading: '', metres: '{n}', title: '', paused: '', over: '', result: '', best: '{n}', start: '', resume: '', again: '' },
};

/** A picked thing on its way to its counter: where it was picked (px), how big, and how far it is (0…1). */
interface Flight {
    kind: 'coin' | 'heart';
    x: number;
    y: number;
    size: number;
    age: number;
}
const FLIGHT_S = 0.55;
/** How long a counter jumps when something falls into it. */
const PULSE_S = 0.28;

/** A text with its `{name}` places filled in. */
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
interface Output {
    action: 'up' | 'down' | 'left' | 'right' | 'start' | 'pause';
}
interface Commands {
    resize: { width: number; height: number; topInset?: number };
    frame: SprintState;
}
export class SprintView extends Component<Config, Commands, Output> {
    controlsShade: { color: number; alpha: number } | null = null;
    private world?: ForestWorld | SprintCanvas;
    private terrain = new Sprite();
    private readonly panes = new GlassPanes(this.frost);
    private hud = new Graphics();
    private crest = new Sprite();
    private logo = new Sprite();
    private coin = new Sprite();
    private readonly heart = new Sprite();
    private readonly flying = new Container();
    private flights: Flight[] = [];
    private readonly pulse = { coin: 0, heart: 0 };
    private labels: Text[] = [];
    private readonly help = new Container();
    private readonly helpShade = this.help.addChild(new Graphics());
    private readonly keys = this.help.addChild(new Text({ text: this.config.texts.keys, style: { fill: 0xffffff, fontFamily: 'Arial', fontSize: 14, fontWeight: '900' } }));
    private finger?: { x: number; y: number; id: number };
    private state?: SprintState;
    private topInset = 0;
    private w = 1;
    private h = 1;
    private elapsed = 0;
    private last = 0;
    private pendingStart = false;
    declare readonly sceneReady?: Promise<void>;
    constructor(settings?: Settings<Config>, context?: ComponentContext) {
        super('SprintView', DEFAULTS, settings, context);
        this.addChild(this.terrain, this.hud, this.panes, this.logo, this.coin, this.heart, this.flying, this.help, this.crest);
        this.crest.anchor.set(0.5);
        this.crest.visible = false;
        if (this.context.dialogCrest) this.crest.texture = this.context.dialogCrest;
        this.keys.anchor.set(0.5);
        shadeHint(this.helpShade, 0, 0, this.keys.width, this.keys.height);
        this.help.visible = false;
        this.logo.texture = this.loadedTexture(this.config.title) ?? Texture.EMPTY;
        this.coin.texture = this.loadedTexture(this.config.coin) ?? Texture.EMPTY;
        this.heart.texture = this.loadedTexture(this.config.heart) ?? Texture.EMPTY;
        this.heart.anchor.set(0.5);
        this.logo.anchor.set(0.5);
        this.coin.anchor.set(0.5);
        this.eventMode = 'static';
        this.onCommand('resize', ({ width, height, topInset = 0 }) => {
            this.topInset = topInset;
            this.w = width;
            this.h = height;
            this.hitArea = new Rectangle(0, 0, width, height);
            if (this.world) {
                this.world.resize(width, height + topInset);
                const previous = this.terrain.texture;
                this.terrain.texture = Texture.from(this.world.canvas, true);
                previous.destroy(true);
            }
            this.render();
        });
        this.onCommand('frame', (s) => {
            this.follow(this.state, s);
            this.state = s;
            this.render();
        });
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            const { x, y } = e.getLocalPosition(this);
            this.finger = { x, y, id: e.pointerId };
        });
        this.on('pointerup', (e: FederatedPointerEvent) => {
            const start = this.finger;
            this.finger = undefined;
            if (!start || start.id !== e.pointerId) return;
            if (!this.world) {
                this.pendingStart = true;
                return;
            }
            const { x, y } = e.getLocalPosition(this);
            if (this.state?.phase !== 'running') {
                this.notify('action', 'start');
                return;
            }
            if (start.y < 66 && start.x > this.w - 62) {
                this.notify('action', 'pause');
                return;
            }
            const dx = x - start.x,
                dy = y - start.y;
            this.notify(
                'action',
                Math.max(Math.abs(dx), Math.abs(dy)) < 15 ? 'up' : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down',
            );
        });
        this.on('pointercancel', () => (this.finger = undefined));
        this.on('pointerupoutside', () => (this.finger = undefined));
        const keys: Record<string, Output['action']> = {
            ArrowLeft: 'left',
            KeyA: 'left',
            ArrowRight: 'right',
            KeyD: 'right',
            ArrowUp: 'up',
            KeyW: 'up',
            ArrowDown: 'down',
            KeyS: 'down',
            Space: 'up',
            Enter: 'start',
            KeyP: 'pause',
            Escape: 'pause',
        };
        const keyboard = (e: KeyboardEvent) => {
            if (!keys[e.code] || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
            if ((e.target as HTMLElement)?.closest('button,input,textarea,select')) return;
            e.preventDefault();
            if (!this.world) {
                this.pendingStart = true;
                return;
            }
            this.notify('action', this.state?.phase !== 'running' && keys[e.code] === 'up' ? 'start' : keys[e.code]);
        };
        window.addEventListener('keydown', keyboard);
        this.addSubscription(() => window.removeEventListener('keydown', keyboard));
        if (this.config.lite) {
            this.useCanvas();
            return;
        }
        this.sceneReady = new Promise(resolve => { this.ready = resolve; });
        const timer = window.setTimeout(() => {
            if (!this.world && !this.destroyed) this.useCanvas();
        }, 3500);
        this.addSubscription(() => window.clearTimeout(timer));
        void import('./ForestWorld')
            .then(({ ForestWorld }) => {
                if (this.destroyed || this.world) return;
                const world = new ForestWorld(this.config.models);
                world.canvas.addEventListener(
                    'webglcontextlost',
                    () => {
                        if (!this.destroyed && this.world === world) this.useCanvas();
                    },
                    { once: true },
                );
                this.attach(world);
            })
            .catch((error) => {
                if (!this.destroyed && !this.world) {
                    console.warn('Using lightweight forest renderer', error);
                    this.useCanvas();
                }
            })
            .finally(() => window.clearTimeout(timer));
    }
    /** What was picked since the last picture leaves the track for its counter; the rest flies on. */
    private follow(before: SprintState | undefined, s: SprintState): void {
        if (!before || s.distance < before.distance || s.phase === 'ready') {
            this.flights = [];
            this.pulse.coin = this.pulse.heart = 0;
            return;
        }
        const dt = s.time - before.time;
        for (const kind of ['coin', 'heart'] as const) this.pulse[kind] = Math.max(0, this.pulse[kind] - dt / PULSE_S);
        this.flights = this.flights.filter((flight) => {
            flight.age += dt / FLIGHT_S;
            if (flight.age < 1) return true;
            this.pulse[flight.kind] = 1;
            return false;
        });
        if (!this.world || s.objects === before.objects) return;
        const left = new Set(s.objects);
        for (const o of before.objects) {
            if ((o.kind !== 'coin' && o.kind !== 'heart') || left.has(o) || o.at < s.distance - 2) continue;
            const { x, y, unit } = this.world.project(before, o.at, o.lane, o.height);
            this.flights.push({ kind: o.kind, x: x * this.w, y: y * (this.h + this.topInset) - this.topInset, size: unit * this.w * 0.9, age: 0 });
        }
    }
    /** The things in the air, on an arc to (`to`) their counters. */
    private drawFlights(to: Record<Flight['kind'], { x: number; y: number; size: number }>): void {
        this.flights.forEach((flight, i) => {
            const sprite = (this.flying.children[i] as Sprite | undefined) ?? this.flying.addChild(new Sprite({ anchor: 0.5 }));
            const end = to[flight.kind];
            const t = flight.age * flight.age * (3 - 2 * flight.age);
            const texture = (flight.kind === 'coin' ? this.coin : this.heart).texture;
            sprite.visible = true;
            sprite.texture = texture;
            sprite.scale.set((flight.size + (end.size - flight.size) * t) / Math.max(1, texture.height));
            sprite.position.set(flight.x + (end.x - flight.x) * t * t, flight.y + (end.y - flight.y) * t);
            sprite.rotation = flight.kind === 'coin' ? (1 - t) * 0.9 : 0;
        });
        for (let i = this.flights.length; i < this.flying.children.length; i++) this.flying.children[i].visible = false;
    }
    private ready?: () => void;
    private attach(world: ForestWorld | SprintCanvas) {
        world.resize(this.w, this.h + this.topInset);
        const previous = this.terrain.texture;
        this.terrain.texture = Texture.from(world.canvas, true);
        const old = this.world;
        this.world = world;
        this.ready?.();
        if (old) {
            previous.destroy(true);
            old.destroy();
        }
        this.render();
        if (this.pendingStart) {
            this.pendingStart = false;
            this.notify('action', 'start');
        }
    }
    private useCanvas() {
        this.attach(new SprintCanvas(this.config.models));
    }
    protected render() {
        const s = this.state;
        if (!s) return;
        const w = this.w,
            h = this.h,
            mid = w / 2;
        const ui = Math.min(1.22, w / 375, h / 550),
            g = this.hud.clear();
        this.panes.reset();
        for (const label of this.labels) label.visible = false;
        this.crest.visible = this.coin.visible = this.heart.visible = this.logo.visible = this.flying.visible = false;
        let n = 0;
        const text = (value: string, x: number, y: number, size: number, color = 0xffffff, alpha = 1, caption = false) => {
            const label = this.labels[n] ?? (this.labels[n] = this.addChild(new Text({ style: { fontFamily: 'Arial', fontWeight: '900' } })));
            n++;
            label.visible = true;
            label.anchor.set(0.5);
            label.position.set(x, y);
            label.style.fontSize = Math.round(size * ui);
            label.style.fill = color;
            label.alpha = alpha;
            label.text = value;
            if (this.uiLook.glass) styleCaption(label, caption ? this.frost.preset : undefined);
        };
        if (!this.world) {
            text(this.pendingStart ? this.config.texts.starting : this.config.texts.loading, mid, h / 2, 18);
            return;
        }
        const now = performance.now() / 1000;
        if (s.phase === 'ready' || s.phase === 'running') this.elapsed += Math.min(0.08, now - this.last);
        this.last = now;
        try {
            this.world.draw(s, this.elapsed);
        } catch (error) {
            if (this.world instanceof SprintCanvas) throw error;
            console.warn('Switching forest renderer', error);
            this.useCanvas();
            return;
        }
        this.terrain.texture.source.update();
        this.terrain.y = -this.topInset;
        this.terrain.scale.set(w / this.terrain.texture.width, (h + this.topInset) / this.terrain.texture.height);
        const card = (x: number, y: number, width: number, height: number, color = 0x092e39, edge = 0xffdb89) => {
            g.roundRect(x - (width * ui) / 2, y - (height * ui) / 2, width * ui, height * ui, 15 * ui)
                .fill({ color, alpha: 0.94 })
                .stroke({ color: edge, width: 2 * ui });
        };
        popupBlur(this.terrain, s.phase === 'paused' || s.phase === 'over');
        this.controlsShade = null;
        if (s.phase === 'running') {
            this.help.visible = false;
            if (s.safe > 1.3) g.rect(0, 0, w, h).fill({ color: 0xff3120, alpha: (s.safe - 1.3) * 0.95 });
            const y = 34 * ui;
            card(57 * ui, y, 92, 40);
            // the counters show a thing when it has arrived
            const coming = (kind: Flight['kind']) => this.flights.filter((flight) => flight.kind === kind).length;
            const jump = (kind: Flight['kind']) => 1 + 0.45 * Math.sin(Math.PI * this.pulse[kind]);
            const ring = (kind: Flight['kind'], x: number, color: number) => {
                const beat = this.pulse[kind];
                if (beat) g.circle(x, y, (26 - 12 * beat) * ui).stroke({ color, width: 3 * ui, alpha: beat });
            };
            const heartX = 38 * ui, coinX = w - 113 * ui;
            ring('heart', heartX, 0xff8d9b);
            this.heart.visible = this.heart.texture !== Texture.EMPTY;
            if (!this.heart.visible) text('♥', heartX, y, 24 * jump('heart'), 0xff6560);
            this.heart.position.set(heartX, y);
            this.heart.setSize(25 * ui * jump('heart'));
            text(String(Math.max(1, s.hearts - coming('heart'))), 72 * ui, y, 17 * (1 + (jump('heart') - 1) / 2), 0xff9a96);
            this.flying.visible = true;
            this.drawFlights({ heart: { x: heartX, y, size: 25 * ui }, coin: { x: coinX, y, size: 25 * ui } });
            card(mid - 10 * ui, y, 94, 40);
            text(fill(this.config.texts.metres, { n: Math.floor(s.distance) }), mid - 10 * ui, y, 17);
            card(w - 94 * ui, y, 76, 40);
            ring('coin', coinX, 0xffed91);
            this.coin.visible = this.coin.texture !== Texture.EMPTY;
            if (!this.coin.visible) text('5', w - 113 * ui, y, 17, 0xffe477);
            this.coin.position.set(coinX, y);
            this.coin.width = 25 * ui * jump('coin');
            this.coin.height = 25 * ui * jump('coin');
            text(String(Math.max(0, s.coins - coming('coin'))), w - 82 * ui, y, 17 * (1 + (jump('coin') - 1) / 2), 0xffe477);
            if (this.uiLook.glass) this.panes.show(w - 48 * ui, y - 20 * ui, 38 * ui, 40 * ui);
            else card(w - 29 * ui, y, 38, 40);
            text('Ⅱ', w - 29 * ui, y, 21, this.uiLook.glass ? this.frost.ink : 0xffffff);
            return;
        }
        const ready = s.phase === 'ready',
            paused = s.phase === 'paused';
        if (ready) {
            this.logo.visible = this.logo.texture !== Texture.EMPTY;
            if (!this.logo.visible) text(this.config.texts.title, mid, h * 0.18, 26, 0xffde55);
            const width = Math.min(w * 0.81, h * 0.58, 460);
            this.logo.width = width;
            this.logo.height = (width * this.logo.texture.height) / this.logo.texture.width;
            this.logo.position.set(mid, h * 0.184);
        } else {
            this.controlsShade = { color: 0x061325, alpha: 0x88 / 255 };
            g.rect(0, 0, w, h).fill(this.controlsShade);
            if (this.uiLook.glass) this.panes.showDialog(mid - 151 * ui, h * 0.22 - 51.5 * ui, 302 * ui, 103 * ui);
            else card(mid, h * 0.22, 302, 103);
            this.crest.visible = !!this.context.dialogCrest;
            this.crest.position.set(mid, h * 0.22 - 58 * ui);
            this.crest.setSize(182 * ui, 44.8 * ui);
            text(paused ? this.config.texts.paused : this.config.texts.over, mid, h * 0.22 - 25 * ui, 23, 0xffdc65);
            text(fill(this.config.texts.result, { metres: Math.floor(s.distance), coins: s.coins, score: s.score }), mid, h * 0.22 + 4 * ui, 16);
            text(fill(this.config.texts.best, { n: s.best }), mid, h * 0.22 + 28 * ui, 15, 0x78ffdf);
        }
        const y = h - 82 * ui;
        if (this.uiLook.glass) this.panes.show(mid - 119 * ui, y - 25.5 * ui, 238 * ui, 51 * ui);
        else {
            card(mid, y + 4 * ui, 238, 51, 0x934314, 0x934314);
            card(mid, y, 238, 51, 0xffbf32, 0xffeead);
        }
        text(ready ? this.config.texts.start : paused ? this.config.texts.resume : this.config.texts.again, mid, y, 23, this.uiLook.glass ? this.frost.ink : 0x352213, this.uiLook.glass ? this.frost.preset.textAlpha / 100 : 1, true);
        if (!this.help.visible) fadeHint(this.help);
        this.help.visible = true;
        this.help.position.set(mid, h - 28 * ui);
        this.help.scale.set(ui);
    }
    override destroy() {
        if (this.destroyed) return;
        if (this.world) {
            this.terrain.texture.destroy(true);
            this.world.destroy();
        }
        super.destroy({ children: true });
    }
}
