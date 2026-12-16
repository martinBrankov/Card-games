import { Container, Graphics, Sprite, Ticker } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A sector of the wheel: its text and colour. */
export interface WheelSector {
    label: string;
    color: number;
    textColor?: number;
}

export interface SpinWheelConfig {
    /** Diameter of the wheel, px. */
    size: number;
    /** Clockwise from the top; sector 0 is centred at the top when the wheel has not turned. */
    sectors: WheelSector[];
    /** The ring the sectors fill, as parts of the wheel's radius (0 = from the centre). */
    band: { inner: number; outer: number };
    /** Where the texts sit (part of the radius), their size (px), and how they turn: `radial` reads along the radius (a prize wheel), `tangent` stands on the rim (roulette numbers). */
    labelRadius: number;
    labelSize: number;
    labelTurn: 'radial' | 'tangent';
    /** Lines between the sectors. */
    divider: number;
    /** The pointer at the top (a prize wheel). */
    pointer: boolean;
    /** A roulette ball: where it runs (part of the radius), where it rests in a pocket, its diameter px; null = none. */
    ball: { track: number; rest: number; size: number } | null;
    assets: {
        /** The wheel (turns with the sectors); null = drawn. */
        wheel: string | null;
        /** Over the middle (turns too); its size as a part of the diameter. */
        hub: string | null;
        hubSize: number;
        pointer: string | null;
        ball: string | null;
        /** A sparkle shown by `celebrate`. */
        glint: string | null;
        /** Drawn wheel. */
        rim: number;
        face: number;
    };
}

export interface SpinWheelCommands {
    setSectors: WheelSector[];
    /** Turns the wheel (and runs the ball) so that it stops on sector `index` after `ms`. */
    spin: { index: number; ms?: number; turns?: number };
    /** Shows sector `index` at the pointer at once. */
    show: number;
    /** Lights one sector (null = none). */
    highlight: number | null;
    /** A sparkle at the pointer (or on the ball). */
    celebrate: void;
}

export interface SpinWheelOutput {
    /** A sector edge passed the pointer. */
    tick: void;
    stopped: number;
}

const DEFAULTS: SpinWheelConfig = {
    size: 300,
    sectors: [],
    band: { inner: 0.18, outer: 0.9 },
    labelRadius: 0.66,
    labelSize: 16,
    labelTurn: 'radial',
    divider: 0xd4a84a,
    pointer: true,
    ball: null,
    assets: { wheel: null, hub: null, hubSize: 0.3, pointer: null, ball: null, glint: null, rim: 0xc9a24b, face: 0x0e2a22 },
};

const SPIN_MS = 4600;
/** The pointer swings back this far when a sector edge passes it, rad. */
const POINTER_KICK = 0.32;

/**
 * A wheel that spins and stops on a sector: the prize wheel of „Колело на късмета“ (a pointer at the top,
 * a tick at each sector) and the roulette wheel (numbers on the rim, a ball that runs the other way, drops
 * in and rides its pocket). The game decides where it stops (`spin` with the sector) – this only shows it.
 * Sectors are drawn over the wheel's picture, so one picture serves any set of sectors. Origin = top-left
 * of the `size` × `size` square.
 */
export class SpinWheel extends Component<SpinWheelConfig, SpinWheelCommands, SpinWheelOutput> {
    private readonly disc = new Container({ label: 'disc' });
    private readonly drawnWheel = new Graphics();
    private readonly picture = new Sprite();
    private readonly faces = new Graphics();
    private readonly labels = new Container({ label: 'labels' });
    private readonly lit = new Graphics();
    private readonly hub = new Sprite();
    private readonly ball = new Container({ label: 'ball' });
    private readonly pointer = new Container({ label: 'pointer' });
    private readonly sparkles = new Container({ label: 'sparkles' });
    private readonly camera = new Container();
    private zoomAt = 0;
    private rotationNow = 0;
    private litIndex: number | null = null;
    private run: { from: number; to: number; start: number; ms: number; index: number; ballFrom: number; ballTo: number } | null = null;
    private lastTick = 0;
    private readonly tick = () => this.update();

    constructor(settings?: Settings<SpinWheelConfig>, context?: ComponentContext) {
        super('SpinWheel', DEFAULTS, settings, context);
        this.disc.addChild(this.drawnWheel, this.picture, this.faces, this.lit, this.labels, this.hub);
        this.addChild(this.camera);
        this.camera.addChild(this.disc, this.ball, this.pointer, this.sparkles);
        if (this.config.ball) {
            const clip = new Graphics().rect(0, 0, this.config.size, this.config.size).fill(0xffffff);
            this.addChild(clip);
            this.camera.mask = clip;
        }
        this.onCommand('setSectors', (sectors) => this.configure({ sectors }));
        this.onCommand('spin', ({ index, ms, turns }) => this.spin(index, ms ?? SPIN_MS, turns));
        this.onCommand('show', (index) => {
            this.run = null;
            this.setRotation(this.restAngle(index, 0));
        });
        this.onCommand('highlight', (index) => {
            this.litIndex = index;
            this.drawLit();
        });
        this.onCommand('celebrate', () => this.celebrate());
        Ticker.shared.add(this.tick);
        this.render();
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick);
        super.destroy(options);
    }

    private get step(): number {
        return (Math.PI * 2) / Math.max(1, this.config.sectors.length);
    }

    protected render(): void {
        const { size, assets, band, sectors, divider } = this.config;
        const R = size / 2;
        this.disc.position.set(R, R);
        const texture = this.loadedTexture(assets.wheel);
        this.drawnWheel.clear();
        if (texture) {
            this.picture.texture = texture;
            this.picture.anchor.set(0.5);
            this.picture.width = size;
            this.picture.height = size;
            this.picture.visible = true;
        } else {
            this.picture.visible = false;
            this.drawnWheel.circle(0, 0, R).fill(assets.rim).circle(0, 0, R * 0.93).fill(assets.face);
            for (let i = 0; i < 24; i++) {
                const a = (i / 24) * Math.PI * 2;
                this.drawnWheel.circle(Math.cos(a) * R * 0.965, Math.sin(a) * R * 0.965, R * 0.018).fill(0xfff1c0);
            }
        }
        // the sectors
        const g = this.faces.clear();
        const step = this.step;
        const r0 = R * band.inner;
        const r1 = R * band.outer;
        sectors.forEach((s, i) => {
            const a0 = -Math.PI / 2 + (i - 0.5) * step;
            const a1 = a0 + step;
            if (r0 > 0) g.moveTo(Math.cos(a0) * r1, Math.sin(a0) * r1).arc(0, 0, r1, a0, a1).arc(0, 0, r0, a1, a0, true).closePath();
            else g.moveTo(0, 0).arc(0, 0, r1, a0, a1).closePath();
            g.fill(s.color);
        });
        // a soft shine on the upper half and the lines between the sectors
        g.circle(0, 0, r1).fill({ color: 0xffffff, alpha: 0.04 });
        sectors.forEach((_, i) => {
            const a = -Math.PI / 2 + (i - 0.5) * step;
            g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0).lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        });
        g.stroke({ color: divider, width: Math.max(1, size / 220), alpha: 0.9 });
        g.circle(0, 0, r1).stroke({ color: divider, width: Math.max(1.5, size / 150) });
        if (r0 > 0) g.circle(0, 0, r0).stroke({ color: divider, width: Math.max(1, size / 200) });
        this.drawLabels();
        this.drawLit();
        // the hub over the middle
        const hub = this.loadedTexture(assets.hub);
        this.hub.visible = Boolean(hub);
        if (hub) {
            this.hub.texture = hub;
            this.hub.anchor.set(0.5);
            this.hub.width = size * assets.hubSize;
            this.hub.height = size * assets.hubSize;
        }
        this.drawPointer();
        this.drawBall();
        this.setRotation(this.rotationNow);
    }

    private drawLabels(): void {
        for (const child of this.labels.removeChildren()) child.destroy({ children: true });
        const { size, sectors, labelRadius, labelSize, labelTurn } = this.config;
        const R = size / 2;
        sectors.forEach((s, i) => {
            const a = -Math.PI / 2 + i * this.step;
            const label = this.make(Label, { texts: { text: s.label }, size: labelSize, weight: '800', font: 'serif', color: s.textColor ?? 0xfff4d6, anchorX: 0.5, anchorY: 0.5 });
            label.position.set(Math.cos(a) * R * labelRadius, Math.sin(a) * R * labelRadius);
            // radial: read from the middle out; tangent: stand upright when at the top
            label.rotation = labelTurn === 'radial' ? a : a + Math.PI / 2;
            this.labels.addChild(label);
        });
    }

    private drawLit(): void {
        const g = this.lit.clear();
        const i = this.litIndex;
        if (i === null || !this.config.sectors.length) return;
        const R = this.config.size / 2;
        const { inner, outer } = this.config.band;
        const a0 = -Math.PI / 2 + (i - 0.5) * this.step;
        const a1 = a0 + this.step;
        const r0 = R * inner;
        const r1 = R * outer;
        if (r0 > 0) g.moveTo(Math.cos(a0) * r1, Math.sin(a0) * r1).arc(0, 0, r1, a0, a1).arc(0, 0, r0, a1, a0, true).closePath();
        else g.moveTo(0, 0).arc(0, 0, r1, a0, a1).closePath();
        g.fill({ color: 0xffffff, alpha: 0.22 }).stroke({ color: 0xffe08a, width: 3 });
    }

    private drawPointer(): void {
        for (const child of this.pointer.removeChildren()) child.destroy({ children: true });
        const { size, assets, pointer } = this.config;
        this.pointer.visible = pointer;
        if (!pointer) return;
        const w = size * 0.13;
        const texture = this.loadedTexture(assets.pointer);
        // its pivot is near its top, so a kick swings the tip
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5, 0.18);
            sprite.scale.set(w / texture.width);
            this.pointer.addChild(sprite);
        } else {
            this.pointer.addChild(new Graphics().poly([-w / 2, 0, w / 2, 0, 0, w * 1.25]).fill(0xe8c060).stroke({ color: 0x6a4a18, width: 2 }));
        }
        this.pointer.position.set(size / 2, -size * 0.015);
    }

    private drawBall(): void {
        for (const child of this.ball.removeChildren()) child.destroy({ children: true });
        const ball = this.config.ball;
        this.ball.visible = Boolean(ball);
        if (!ball) return;
        const texture = this.loadedTexture(this.config.assets.ball);
        if (texture) {
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.width = ball.size;
            sprite.height = ball.size;
            this.ball.addChild(sprite);
        } else {
            const r = ball.size / 2;
            this.ball.addChild(new Graphics().circle(0, 0, r).fill(0xf4efe2).circle(-r * 0.3, -r * 0.3, r * 0.35).fill({ color: 0xffffff, alpha: 0.8 }));
        }
        this.ball.alpha = 0;
    }

    // ---------------------------------------------------------------- spinning

    /** The wheel's angle at which sector `index` is at the pointer, `jitter` = a part of a sector off its middle. */
    private restAngle(index: number, jitter: number): number {
        return -(index + jitter) * this.step;
    }

    private setRotation(angle: number): void {
        this.rotationNow = angle;
        this.disc.rotation = angle;
        if (this.config.ball) this.picture.rotation = -angle;
    }

    private spin(index: number, ms: number, turns = 4): void {
        this.zoomAt = 0;
        this.camera.scale.set(1);
        this.camera.position.set(0, 0);
        const from = this.rotationNow;
        const jitter = this.config.pointer ? (Math.random() - 0.5) * 0.7 : 0;
        let to = this.restAngle(index, jitter);
        // whole turns forward (clockwise), at least `turns`
        while (to < from + turns * Math.PI * 2) to += Math.PI * 2;
        // the ball (its angle on the wheel) runs the other way and ends in the pocket's middle
        const ballTo = -Math.PI / 2 + index * this.step;
        this.run = { from, to, start: performance.now(), ms, index, ballFrom: ballTo + (turns + 6) * Math.PI * 2, ballTo };
        this.lastTick = Math.floor((from + this.step / 2) / this.step);
        this.litIndex = null;
        this.drawLit();
        if (this.config.ball) {
            this.ball.alpha = 1;
            this.placeBall(this.run, 0);
        }
    }

    private update(): void {
        const run = this.run;
        if (!run) {
            if (this.zoomAt) {
                const age = performance.now() - this.zoomAt;
                const z = ease.inOutQuad(Math.max(0, Math.min(1, age / 620, (2300 - age) / 520)));
                const r = this.config.size / 2;
                this.camera.scale.set(1 + z);
                this.camera.position.set(z * (r - 2 * this.ball.x), z * (r - 2 * this.ball.y));
                if (age >= 2300) this.zoomAt = 0;
            }
            return;
        }
        const t = Math.min(1, (performance.now() - run.start) / run.ms);
        // a long slow end: ease-out with the fourth power
        const k = 1 - (1 - t) ** 4;
        this.setRotation(run.from + (run.to - run.from) * k);
        this.tickPointer();
        this.placeBall(run, t);
        if (t < 1) return;
        this.run = null;
        if (this.config.ball) this.zoomAt = performance.now();
        this.notify('stopped', run.index);
    }

    /** A tick each time a sector edge passes the pointer (and the pointer swings). */
    private tickPointer(): void {
        const edge = Math.floor((this.rotationNow + this.step / 2) / this.step);
        if (edge === this.lastTick) return;
        this.lastTick = edge;
        this.notify('tick');
        if (!this.config.pointer) return;
        this.pointer.rotation = -POINTER_KICK;
        tween(this.pointer, { rotation: 0 }, 140, ease.outQuad);
    }

    /** The ball: around the track against the wheel, then down into its pocket, where it rides along. */
    private placeBall(run: NonNullable<SpinWheel['run']>, t: number): void {
        const ball = this.config.ball;
        if (!ball) return;
        const R = this.config.size / 2;
        // relative to the wheel: from far ahead to its pocket by 80 % of the time, then still in the pocket
        const into = Math.min(1, t / 0.8);
        const angle = run.ballTo + run.to + (run.ballFrom - run.ballTo) * (1 - into) ** 2
            + (this.rotationNow - run.to) * into ** 4;
        // the track until half-way, then spiralling in with two little bounces
        let radius = ball.track;
        if (t > 0.5) {
            const drop = Math.min(1, (t - 0.5) / 0.28);
            const bounce = drop < 1 ? Math.abs(Math.sin(drop * Math.PI * 3)) * (1 - drop) * 0.06 : 0;
            radius = ball.track + (ball.rest - ball.track) * ease.inOutQuad(drop) + bounce;
        }
        this.ball.position.set(R + Math.cos(angle) * R * radius, R + Math.sin(angle) * R * radius);
    }

    private celebrate(): void {
        const { size, assets } = this.config;
        const texture = this.loadedTexture(assets.glint);
        const at = this.config.ball ? { x: this.ball.x, y: this.ball.y } : { x: size / 2, y: size * 0.1 };
        for (let i = 0; i < 3; i++) {
            const spark = texture ? new Sprite(texture) : new Graphics().star(0, 0, 4, size * 0.05, size * 0.012).fill(0xfff4c0);
            if (spark instanceof Sprite) spark.anchor.set(0.5);
            const scale = texture ? (size * 0.22) / texture.width : 1;
            spark.scale.set(0.2 * scale);
            spark.position.set(at.x + (i - 1) * size * 0.08, at.y + (i === 1 ? -size * 0.02 : size * 0.03));
            spark.alpha = 1;
            this.sparkles.addChild(spark);
            const delay = i * 120;
            setTimeout(() => {
                if (spark.destroyed) return;
                tween(spark.scale, { x: scale * (i === 1 ? 1.2 : 0.8), y: scale * (i === 1 ? 1.2 : 0.8) }, 360, ease.outBack);
                tween(spark, { rotation: 0.6, alpha: 0 }, 900, ease.inQuad).done.then(() => spark.destroy());
            }, delay);
        }
    }
}
