import { Container, Graphics, Rectangle, Sprite, Ticker } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A plane of the round: who flies it, which picture (0 = the player's, 1… rivals'), the name shown when it leaves. */
export interface FlightPlane {
    id: string;
    plane: number;
    number?: number;
    name: string;
}

export interface FlightSkyConfig {
    /** Use the full-scene backdrop instead of a second framed sky. */
    transparent: boolean;
    width: number;
    height: number;
    /** How fast the multiplier grows: m = e^(rate · s). */
    rate: number;
    /** Width of the leading plane, px. */
    planeWidth: number;
    assets: {
        sky: string | null;
        cloud: string | null;
        contrail: string | null;
        /** Plane pictures: the player's first, then the rivals'. */
        planes: (string | null)[];
        /** Drawn planes (by picture index), the sky, the curve. */
        colors: number[];
        top: number;
        bottom: number;
        line: number;
        crash: number;
    };
}

export interface FlightSkyCommands {
    setSize: { width: number; height: number };
    /** The planes of this round (the first leads); before take-off they wait at the start. */
    setFormation: FlightPlane[];
    /** Off they go: the curve starts again. */
    takeOff: void;
    /** Where the flight is now: seconds since take-off and the multiplier (every frame). */
    fly: { elapsed: number; multiplier: number };
    /** This plane leaves the formation (its player cashed out), with a text over it. */
    cashOut: { id: string; text: string };
    fall: string;
    /** The last aircraft has left the round. */
    crash: void;
    /** The big text in the middle (the multiplier, a countdown) and a small one under it. */
    setCaption: { big: string; small?: string; color?: number };
}

export type FlightSkyOutput = object;

const DEFAULTS: FlightSkyConfig = {
    transparent: false,
    width: 380,
    height: 300,
    rate: 0.12,
    planeWidth: 96,
    assets: { sky: null, cloud: null, contrail: null, planes: [], colors: [0x8a1a2a, 0x2a4aa8, 0xe8dcc0, 0x3a8a5a], top: 0x0a1430, bottom: 0x24304a, line: 0xffd36a, crash: 0xe0503a },
};

/** Where the curve starts and how far from the edges it stays, px. */
const MARGIN = { left: 26, right: 74, top: 92, bottom: 34 };
const LANES = [2, 1, 3, 0, 4];
const ENTRY_SECONDS = 0.62;
const CLOUDS = 3;

interface PlaneView {
    data: FlightPlane;
    view: Container;
    slot: number;
    entered: number;
}

/**
 * The sky of „Полет“: a night sky, drifting clouds, and the planes of the round in formation on a rising
 * curve – the multiplier's: the further the flight goes, the higher. A player who cashes out peels his
 * plane off with his win over it; an aircraft that misses its cash-out falls independently of the others.
 * The game drives it every frame (`fly`) from its clock; this only shows it. Origin = top-left.
 */
export class FlightSky extends Component<FlightSkyConfig, FlightSkyCommands, FlightSkyOutput> {
    private readonly back = new Graphics();
    private readonly sky = new Sprite();
    private readonly clouds = new Container({ label: 'clouds' });
    private readonly curve = new Graphics();
    private readonly trail = new Sprite();
    private readonly planes = new Container({ label: 'planes' });
    private readonly leaving = new Container({ label: 'leaving' });
    private readonly caption = new Container({ label: 'caption' });
    private readonly clip = new Graphics();
    private big: Label | null = null;
    /** What the caption shows (to change it only when it changes). */
    private shown = { big: '', small: '', color: 0 };
    private small: Label | null = null;
    private views: PlaneView[] = [];
    private flight = { elapsed: 0, multiplier: 1, flying: false, crashed: false };
    private head = { x: MARGIN.left + 30, y: 0, angle: 0 };
    private time = 0;
    private readonly tick = (ticker: Ticker) => this.update(ticker.deltaMS / 1000);

    constructor(settings?: Settings<FlightSkyConfig>, context?: ComponentContext) {
        super('FlightSky', DEFAULTS, settings, context);
        this.addChild(this.back, this.sky, this.clouds, this.curve, this.trail, this.planes, this.leaving, this.caption, this.clip);
        this.mask = this.clip;
        this.onCommand('setSize', ({ width, height }) => {
            if (width !== this.config.width || height !== this.config.height) this.configure({ width, height });
        });
        this.onCommand('setFormation', (planes) => this.setFormation(planes));
        this.onCommand('takeOff', () => {
            this.flight = { elapsed: 0, multiplier: 1, flying: true, crashed: false };
            this.drawCurve();
        });
        this.onCommand('fly', ({ elapsed, multiplier }) => {
            this.flight.elapsed = elapsed;
            this.flight.multiplier = multiplier;
            this.place();
        });
        this.onCommand('cashOut', ({ id, text }) => this.peel(id, text));
        this.onCommand('fall', (id) => this.fall(id));
        this.onCommand('crash', () => this.crash());
        this.onCommand('setCaption', ({ big, small, color }) => this.writeCaption(big, small ?? '', color ?? 0xfff4d6));
        Ticker.shared.add(this.tick);
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick);
        super.destroy(options);
    }

    protected render(): void {
        const { width, height, assets } = this.config;
        this.hitArea = new Rectangle(0, 0, width, height);
        this.clip.clear().roundRect(0, 0, width, height, this.config.transparent ? 0 : 14).fill(0xffffff);
        this.back.clear();
        this.sky.visible = false;
        if (!this.config.transparent) {
            const texture = this.loadedTexture(assets.sky);
            if (texture) {
                // cover: fill the box, keep the horizon (bottom) in view
                const k = Math.max(width / texture.width, height / texture.height);
                this.sky.texture = texture;
                this.sky.scale.set(k);
                this.sky.position.set((width - texture.width * k) / 2, height - texture.height * k);
                this.sky.visible = true;
            } else {
                for (let i = 0; i < 12; i++) {
                    const t = i / 11;
                    const mix = (a: number, b: number, s: number) => Math.round(a + (b - a) * s);
                    const c = (shift: number) => mix((assets.top >> shift) & 255, (assets.bottom >> shift) & 255, t);
                    this.back.rect(0, (height * i) / 12, width, height / 12 + 1).fill((c(16) << 16) | (c(8) << 8) | c(0));
                }
            }
            this.back.roundRect(0.5, 0.5, width - 1, height - 1, 14).stroke({ color: 0xc9a24b, width: 1.5, alpha: 0.7 });
        }
        this.buildClouds();
        const contrail = this.loadedTexture(assets.contrail);
        this.trail.visible = Boolean(contrail);
        if (contrail) {
            this.trail.texture = contrail;
            this.trail.anchor.set(1, 0.5);
            this.trail.width = width * 0.42;
            this.trail.height = (contrail.height / contrail.width) * width * 0.42 * 1.6;
            this.trail.alpha = 0;
        }
        for (const child of this.caption.removeChildren()) child.destroy({ children: true });
        const previous = this.shown;
        this.shown = { big: '', small: '', color: 0 };
        this.big = this.make(Label, { texts: { text: '' }, size: Math.min(52, height * 0.17), weight: '800', font: 'serif', color: 0xfff4d6, anchorX: 0.5, anchorY: 0.5 });
        this.small = this.make(Label, { texts: { text: '' }, size: 15, weight: '700', font: 'serif', color: 0xf3e6c4, anchorX: 0.5, anchorY: 0.5 });
        this.big.position.set(width / 2, 34);
        this.small.position.set(width / 2, 76);
        this.caption.addChild(this.big, this.small);
        this.writeCaption(previous.big, previous.small, previous.color);
        if (this.flight.crashed) this.drawCurve();
        this.place();
    }

    /** The texts in the middle; a long one shrinks to fit the width. */
    private writeCaption(big: string, small: string, color: number): void {
        if (!this.big || !this.small) return;
        if (this.shown.big !== big || this.shown.color !== color) {
            this.big.commands.emit('setText', big);
            this.big.commands.emit('setColor', color);
            this.big.scale.set(1);
            const room = this.config.width - 28;
            if (this.big.width > room) this.big.scale.set(room / this.big.width);
        }
        if (this.shown.small !== small) this.small.commands.emit('setText', small);
        this.shown = { big, small, color };
    }

    private buildClouds(): void {
        for (const child of this.clouds.removeChildren()) child.destroy({ children: true });
        const { width, height, assets } = this.config;
        const texture = this.loadedTexture(assets.cloud);
        for (let i = 0; i < CLOUDS; i++) {
            const w = width * (0.6 + i * 0.25);
            let cloud: Container;
            if (texture) {
                const sprite = new Sprite(texture);
                sprite.anchor.set(0.5);
                sprite.width = w;
                sprite.height = (texture.height / texture.width) * w;
                cloud = sprite;
            } else {
                cloud = new Graphics().ellipse(0, 0, w * 0.4, w * 0.07).fill({ color: 0x8a9ac0, alpha: 0.35 });
            }
            cloud.alpha = 0.35 + i * 0.15;
            cloud.position.set(width * (0.2 + i * 0.45), height * (0.22 + i * 0.24));
            this.clouds.addChild(cloud);
        }
    }

    // ---------------------------------------------------------------- planes

    private planeView(index: number, width: number): Container {
        const { assets } = this.config;
        const view = new Container();
        const texture = this.loadedTexture(assets.planes[index] ?? assets.planes[1 + ((index - 1) % Math.max(1, assets.planes.length - 1))]);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.scale.set(width / texture.width);
            view.addChild(sprite);
        } else {
            const color = assets.colors[index % assets.colors.length];
            const h = width * 0.36;
            view.addChild(
                new Graphics()
                    .roundRect(-width / 2, -h * 0.25, width * 0.9, h * 0.5, h * 0.25)
                    .fill(color)
                    .poly([-width * 0.05, -h * 0.2, width * 0.12, -h * 0.2, -width * 0.12, -h * 0.95, -width * 0.2, -h * 0.95])
                    .fill(color)
                    .poly([-width * 0.05, h * 0.2, width * 0.12, h * 0.2, -width * 0.12, h * 0.75, -width * 0.2, h * 0.75])
                    .fill(color)
                    .circle(width * 0.42, 0, h * 0.18)
                    .fill(0xf3e6c4),
            );
        }
        return view;
    }

    private setFormation(planes: FlightPlane[]): void {
        if (this.flight.crashed || !planes.length) {
            this.flight = { elapsed: 0, multiplier: 1, flying: false, crashed: false };
            this.drawCurve();
        }
        // Keep existing aircraft on screen when another bet arrives.
        const old = new Map(this.views.map((v) => [v.data.id, v]));
        this.views = planes.slice(0, LANES.length).map((data, index) => {
            const slot = data.number != null ? data.number - 1 : index;
            const existing = old.get(data.id);
            if (existing) {
                old.delete(data.id);
                return { ...existing, data, slot };
            }
            const view = this.planeView(data.plane, this.config.planeWidth);
            if (data.number) {
                const badgeX = -this.config.planeWidth * 0.4;
                const badge = new Graphics().circle(badgeX, 0, 11).fill(0xffda82).stroke({ color: 0x412710, width: 1 });
                const label = this.make(Label, { texts: { text: String(data.number) }, size: 13, weight: '800', color: 0x241709, anchorX: 0.5, anchorY: 0.5 });
                label.x = badgeX;
                view.addChild(badge, label);
            }
            this.planes.addChildAt(view, 0);
            return { data, view, slot, entered: this.time };
        });
        for (const v of old.values()) v.view.destroy({ children: true });
        this.place();
    }

    /** Where the leader is for the flight now, and the curve behind it. */
    private place(): void {
        const { width, height, rate } = this.config;
        const { elapsed, multiplier, flying } = this.flight;
        if (!flying && !this.flight.crashed) {
            this.head = { x: this.startX, y: height - MARGIN.bottom - 6, angle: 0 };
        } else if (flying) {
            const spanX = width - this.startX - MARGIN.right;
            const spanY = height - MARGIN.top - MARGIN.bottom;
            const view = this.viewOf(elapsed, multiplier);
            const x = this.startX + (spanX * elapsed) / view.time;
            const y = height - MARGIN.bottom - (spanY * (multiplier - 1)) / (view.multiplier - 1);
            const dx = spanX / view.time;
            const dy = (spanY * rate * multiplier) / (view.multiplier - 1);
            this.head = { x, y, angle: -Math.atan2(dy, dx) };
            this.drawCurve();
        }
        this.placePlanes();
    }

    /** Where the curve starts (the leader waits there). */
    private get startX(): number {
        return Math.min(this.config.width * 0.21, 148);
    }

    /** The scale of the picture: the time and multiplier at its right and top edges. */
    private viewOf(elapsed: number, multiplier: number): { time: number; multiplier: number } {
        return { time: Math.max(1.6, elapsed / 0.52), multiplier: Math.max(1.9, 1 + (multiplier - 1) / 0.82) };
    }

    private placePlanes(): void {
        const { x, y, angle } = this.head;
        const { height, width, planeWidth } = this.config;
        const w = Math.min(planeWidth, width * 0.28, Math.max(64, (height - 90) * 0.4));
        const rise = this.flight.flying ? Math.min(1, (height - MARGIN.bottom - y) / ((height - MARGIN.top - MARGIN.bottom) * 0.82)) : 0;
        const span = Math.max(0, height - 148);
        // Keep a stable lane per button. Stagger adjacent aircraft on short, wide screens.
        const stagger = Math.min(height < 400 ? w * 0.65 : w * 0.34, width * 0.14);
        for (const v of this.views) {
            const lane = LANES[v.slot] ?? v.slot;
            const bob = Math.sin(this.time * 2.2 + v.slot * 1.3) * 1.6;
            const arrival = 1 - Math.pow(1 - Math.min(1, (this.time - v.entered) / ENTRY_SECONDS), 3);
            const laneY = 116 + span * (0.24 * (1 - rise) + 0.76 * lane / 4);
            const target = x + (lane % 2) * stagger;
            v.view.scale.set(w / planeWidth);
            v.view.position.set(-w + (w + target) * arrival, laneY + bob);
            if (this.flight.flying) {
                const offset = this.views.indexOf(v);
                const shift = offset * Math.min(w * 0.64, span / 5);
                v.view.position.set(x - shift * Math.sin(-angle), y - shift * Math.cos(angle));
            }
            v.view.rotation = angle;
        }
        if (this.trail.visible) {
            const lead = this.views[0]?.view;
            this.trail.position.set((lead?.x ?? x) - w * 0.34, lead?.y ?? y);
            this.trail.rotation = angle;
            // behind the leader only while one flies
            this.trail.alpha = 0;
        }
    }

    private drawCurve(): void {
        const g = this.curve.clear();
        const { height, rate } = this.config;
        const { elapsed, multiplier, flying, crashed } = this.flight;
        if (!flying && !crashed) return;
        const spanX = this.config.width - this.startX - MARGIN.right;
        const spanY = height - MARGIN.top - MARGIN.bottom;
        const view = this.viewOf(elapsed, multiplier);
        const points: [number, number][] = [];
        for (let i = 0; i <= 40; i++) {
            const t = (elapsed * i) / 40;
            const m = i === 40 ? multiplier : Math.min(multiplier, Math.exp(rate * t));
            points.push([this.startX + (spanX * t) / view.time, height - MARGIN.bottom - (spanY * (m - 1)) / (view.multiplier - 1)]);
        }
        const color = crashed ? this.config.assets.crash : this.config.assets.line;
        // the area under the curve, then the curve
        g.moveTo(this.startX, height - MARGIN.bottom);
        for (const [px, py] of points) g.lineTo(px, py);
        g.lineTo(points[points.length - 1][0], height - MARGIN.bottom).closePath().fill({ color, alpha: 0.12 });
        g.moveTo(points[0][0], points[0][1]);
        for (const [px, py] of points.slice(1)) g.lineTo(px, py);
        g.stroke({ color, width: 8, alpha: 0.2, cap: 'round' });
        g.moveTo(points[0][0], points[0][1]);
        for (const [px, py] of points.slice(1)) g.lineTo(px, py);
        g.stroke({ color, width: 3, alpha: 0.9, cap: 'round', join: 'round' });
    }

    private peel(id: string, text: string): void {
        const v = this.views.find((p) => p.data.id === id);
        if (!v) return;
        this.views = this.views.filter((p) => p !== v);
        this.leaving.addChild(v.view);
        const label = this.make(Label, { texts: { text }, size: 13, weight: '800', font: 'serif', color: 0xbff0a0, anchorX: 0.5, anchorY: 1 });
        label.position.set(0, -this.config.planeWidth * 0.3);
        label.rotation = -v.view.rotation;
        v.view.addChild(label);
        const { width } = this.config;
        void tween(v.view, { x: width + 80, y: -70, rotation: -0.88 }, 490, ease.inQuad).done.then(() => {
            if (!v.view.destroyed) v.view.destroy({ children: true });
        });
    }

    private fall(id: string): void {
        const v = this.views.find((p) => p.data.id === id);
        if (!v) return;
        this.views = this.views.filter((p) => p !== v);
        this.leaving.addChild(v.view);
        void tween(v.view, { rotation: 1.25 }, 320, ease.inOutQuad);
        void tween(v.view.position, { x: v.view.x + 42, y: this.config.height + 70 }, 810, ease.inQuad).done.then(() => {
            if (!v.view.destroyed) v.view.destroy({ children: true });
        });
    }

    private crash(): void {
        this.flight.flying = false;
        this.flight.crashed = true;
        this.drawCurve();
        this.trail.alpha = 0;
        for (const v of [...this.views]) this.fall(v.data.id);
    }

    private update(dt: number): void {
        this.time += dt;
        const speed = this.flight.flying ? 34 + 10 * Math.log(this.flight.multiplier + 1) : 6;
        const width = this.config.width;
        this.clouds.children.forEach((cloud, i) => {
            cloud.x -= speed * dt * (0.5 + i * 0.4);
            const half = cloud.width / 2;
            if (cloud.x < -half) cloud.x = width + half;
        });
        if (this.views.length) this.placePlanes();
        else if (this.trail.alpha) this.trail.alpha = 0;
    }
}
