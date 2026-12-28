import { slidePose } from './slidePose';
import { Container, Graphics, Rectangle, Text, type Texture, type FederatedPointerEvent } from 'pixi.js';
import { SpriteLayer } from './base/SpriteLayer';
import { type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

const HARE_LEAD = 154;
const counter = (fontSize: number) => new Text({
    resolution: 2,
    style: {
        fontFamily: ['EmeraldManrope', 'Arial', 'sans-serif'], fontWeight: '700', fontSize,
        fill: 0xfffdf3, stroke: { color: 0x422006, width: 3, join: 'round' },
    },
});

export type RunnerObstacleKind = 'stump' | 'logs' | 'rock' | 'branch';
export type RunnerItemKind = 'coin' | 'heart';
export type RunnerPose = 'run' | 'jump' | 'duck';

export interface RunnerTrackConfig {
    width: number;
    height: number;
    /** The ground line; the runner's left edge and size (standing, ducking). */
    ground: number;
    runnerX: number;
    runnerW: number;
    runnerH: number;
    duckH: number;
    assets: {
        /** Pictures (optional): the forest behind, the fox, and each obstacle; drawn by code without them. */
        valley: string | null;
        trail: string | null;
        verge: string | null;
        hud: string | null;
        runnerCoinImage: string | null;
        maple: string | null;
        pines: string | null;
        ferns: string | null;
        berries: string | null;
        launch: string | null;
        float: string | null;
        dive: string | null;
        crouch: string | null;
        walk: (string | null)[];
        run: (string | null)[];
        runnerFoxImage: string | null;
        runnerStumpImage: string | null;
        runnerLogsImage: string | null;
        runnerRockImage: string | null;
        runnerBranchImage: string | null;
        sky: number;
        skyLow: number;
        sun: number;
        hills: number;
        trees: number;
        trunks: number;
        crowns: number[];
        path: number;
        pathEdge: number;
        fur: number;
        furLight: number;
        furDark: number;
        wood: number;
        woodLight: number;
        stone: number;
        moss: number;
        coin: number;
        hare: (string | null)[];
        heartImage: string | null;
        heart: number;
    };
}

export interface RunnerTrackState {
    runner: { slideSince?: number; duck?: number; y: number; vy?: number; waiting?: boolean; pose: RunnerPose; safe: boolean };
    /** Obstacles with the space they take (a branch reaches from the top down). */
    obstacles: { id: number; kind: RunnerObstacleKind; x: number; y: number; w: number; h: number }[];
    items: { kind: RunnerItemKind; x: number; y: number }[];
    /** Pixels run (the scenery's drift, the legs); seconds (the shine). */
    distance: number;
    time: number;
    coins?: number;
    speed?: number;
    stage?: number;
    capture?: number;
    stageLabel?: string;
    distanceLabel?: string;
    dt?: number;
    hearts: number;
    maxHearts: number;
    over: boolean;
}

export interface RunnerTrackCommands {
    setViewport: { left: number; top: number; width: number; height: number };
    setState: RunnerTrackState;
    /** A sparkle at a point (a pickup, a hit). */
    burst: { x: number; y: number; colour?: number };
    setInteractive: boolean;
    collectItem: { kind: RunnerItemKind; x: number; y: number };
    resetPickups: void;
}

export interface RunnerTrackOutput {
    /** A tap or a slide up. */
    jump: void;
    /** A slide down. */
    duck: void;
}

const DEFAULTS: RunnerTrackConfig = {
    width: 360,
    height: 420,
    ground: 350,
    runnerX: 60,
    runnerW: 34,
    runnerH: 40,
    duckH: 20,
    assets: {
        valley: null,
        trail: null,
        verge: null,
        hud: null,
        runnerCoinImage: null,
        maple: null,
        pines: null,
        ferns: null,
        berries: null,
        launch: null,
        float: null,
        dive: null,
        crouch: null,
        walk: [],
        run: [],
        runnerFoxImage: null,
        runnerStumpImage: null,
        runnerLogsImage: null,
        runnerRockImage: null,
        runnerBranchImage: null,
        sky: 0x3b2a5c,
        skyLow: 0xf0a35e,
        sun: 0xffe2a8,
        hills: 0x6a4a72,
        trees: 0x45304f,
        trunks: 0x2b1d24,
        crowns: [0xc4512b, 0xd98a2b, 0x9c3a2a, 0xb8732e],
        path: 0x7a4e2d,
        pathEdge: 0xc9813f,
        fur: 0xe8742a,
        furLight: 0xfff3e0,
        furDark: 0x3a2418,
        wood: 0x8a5a33,
        woodLight: 0xd9a66b,
        stone: 0x8c8a84,
        moss: 0x6f8a3a,
        coin: 0xffec22,
        hare: [],
        heartImage: null,
        heart: 0xe8505b,
    },
};

/** A slide this long (px) up or down is a gesture; shorter, the finger's lift is a tap. */
const SWIPE = 22;
const BURST_S = 0.45;

/**
 * An endless runner's track, seen from the side (Безкрайно бягане): an autumn forest at dusk – sky, sun, hills,
 * far trees and near trees drifting at their own speeds, a path with fallen leaves – a fox that runs (its legs
 * follow the distance), jumps and ducks, stumps, log piles, mossy boulders and low branches, coins and extra
 * lives, sparkles, and the hearts left. Pictures replace the drawn fox, obstacles and forest when the pack has
 * them. The game sends the state every frame; a tap or a slide up is `jump`, a slide down `duck`. Origin = top-left.
 */
export class RunnerTrack extends Component<RunnerTrackConfig, RunnerTrackCommands, RunnerTrackOutput> {
    private readonly land = new SpriteLayer();
    private readonly near = new SpriteLayer();
    private viewport?: RunnerTrackCommands['setViewport'];
    private approach = 0;
    private landedAt = -1;
    private readonly back = new Graphics();
    private readonly scenery = new Graphics();
    private readonly things = new Graphics();
    private readonly flights: (RunnerTrackCommands['collectItem'] & { age: number })[] = [];
    private readonly pulse = { heart: 0, coin: 0 };
    private readonly coinCount = counter(19);
    private readonly distanceText = counter(18);
    private readonly lifeCount = counter(19);
    private readonly stageText = counter(12);
    private readonly view = new Container({ label: 'view' });
    private readonly clip = new Graphics();
    private readonly bursts: { x: number; y: number; colour: number; born: number }[] = [];
    private last: RunnerTrackState | null = null;
    private finger: { id: number; y: number; done: boolean } | null = null;
    private touchOn = true;

    constructor(settings?: Settings<RunnerTrackConfig>, context?: ComponentContext) {
        super('RunnerTrack', DEFAULTS, settings, context);
        this.view.addChild(this.back, this.scenery, this.things, this.lifeCount, this.coinCount, this.distanceText, this.stageText);
        this.stageText.anchor.set(0.5);
        this.lifeCount.anchor.set(0, 0.5);
        this.coinCount.anchor.set(0.5);
        this.distanceText.anchor.set(0.5);
        this.addChild(this.land, this.view, this.clip, this.near);
        this.view.mask = this.clip;
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            if (this.touchOn) this.finger = { id: e.pointerId, y: e.global.y, done: false };
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.slide(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.lift(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.lift(e));
        this.on('pointercancel', () => (this.finger = null));
        this.onCommand('setViewport', (bounds) => {
            this.viewport = bounds;
            // The camera extends beyond the logical playfield, especially in landscape.
            this.clip.clear().rect(bounds.left, bounds.top, bounds.width, bounds.height).fill(0xffffff);
            if (this.last) this.draw(this.last);
        });
        this.onCommand('collectItem', (point) => this.flights.push({ ...point, age: 0 }));
        this.onCommand('resetPickups', () => {
            this.flights.length = this.bursts.length = 0;
            this.pulse.heart = this.pulse.coin = 0;
        });
        this.onCommand('setState', (s) => {
            const dt = s.dt ?? 0;
            this.pulse.coin = Math.max(0, this.pulse.coin - dt / 0.22);
            this.pulse.heart = Math.max(0, this.pulse.heart - dt / 0.22);
            for (let i = this.flights.length - 1; i >= 0; i--) {
                this.flights[i].age += dt;
                if (this.flights[i].age >= 0.46) {
                    this.pulse[this.flights[i].kind] = 1;
                    this.flights.splice(i, 1);
                }
            }
            this.draw(s);
        });
        this.onCommand('burst', (b) => this.bursts.push({ x: b.x, y: b.y, colour: b.colour ?? 0xffd54f, born: this.last?.time ?? 0 }));
        this.onCommand('setInteractive', (on) => {
            this.touchOn = on;
            if (!on) this.finger = null;
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    /** A slide up or down past SWIPE (in field units) is a jump or a duck, once per touch. */
    private slide(e: FederatedPointerEvent): void {
        const f = this.finger;
        if (!f || f.done || e.pointerId !== f.id) return;
        const dy = (e.global.y - f.y) / Math.max(0.01, this.worldTransform.d);
        if (Math.abs(dy) < SWIPE) return;
        f.done = true;
        this.notify(dy > 0 ? 'duck' : 'jump');
    }

    private lift(e: FederatedPointerEvent): void {
        const f = this.finger;
        if (!f || e.pointerId !== f.id) return;
        this.finger = null;
        if (!f.done) this.notify('jump');
    }

    protected render(): void {
        const { width, height, ground, assets } = this.config;
        const g = this.back.clear();
        const bands = 36;
        for (let k = 0; k < bands; k++) {
            const mix = k / (bands - 1);
            const ch = (sh: number) => Math.round(((assets.sky >> sh) & 255) * (1 - mix) + ((assets.skyLow >> sh) & 255) * mix);
            g.rect(0, (ground / bands) * k, width, ground / bands + 1).fill((ch(16) << 16) | (ch(8) << 8) | ch(0));
        }
        g.circle(width * 0.72, ground * 0.62, 46).fill({ color: assets.sun, alpha: 0.85 }).circle(width * 0.72, ground * 0.62, 62).fill({ color: assets.sun, alpha: 0.18 });
        g.rect(0, ground, width, height - ground).fill(assets.path);
        this.clip.clear().roundRect(0, 0, width, height, 10).fill(0xffffff);
        this.hitArea = new Rectangle(0, 0, width, height);
        this.draw(this.last ?? { runner: { y: ground, pose: 'run', safe: false }, obstacles: [], items: [], distance: 0, time: 0, hearts: 1, maxHearts: 1, over: false });
    }

    private draw(s: RunnerTrackState): void {
        if (s.runner.waiting) {
            this.approach = s.time * 64;
            this.landedAt = -1;
        } else if (this.last?.runner.pose === 'jump' && s.runner.pose === 'run') {
            this.landedAt = s.time;
        }
        this.last = s;
        // Keep the landscape moving as the fox closes the gap, then hold the catch.
        const camera = ((s.stage ?? 1) - 1 + Math.min(1, (s.capture ?? 0) / 0.62)) * HARE_LEAD;
        const distance = this.approach + s.distance + camera;
        this.back.visible = this.scenery.visible = !this.landscape(distance);
        if (this.back.visible) this.drawScenery(distance);
        const g = this.things.clear();
        for (const o of s.obstacles) this.obstacle(g, o);
        for (const item of s.items) this.item(g, item.kind, item.x, item.y, s.time);
        const blink = s.runner.safe && Math.floor(s.time * 10) % 2 === 0;
        this.chase(g, s, blink ? 0.35 : 1);
        this.sparks(g, s.time);
        this.drawCounters(g, s);
    }

    /** The hare clears the same ground obstacles as the fox, with room for its ears under branches. */
    private chase(g: Graphics, s: RunnerTrackState, alpha: number): void {
        const { assets, ground, runnerX, runnerW } = this.config;
        const t = s.capture;
        const progress = Math.min(1, (t ?? 0) / 0.62);
        const x = runnerX + HARE_LEAD + 22 * progress * (2 - progress);
        let lift = 0;
        let frame = Math.floor((s.runner.waiting ? this.approach : s.distance) / 14) % 8;
        if (t === undefined) {
            for (const o of s.obstacles) {
                if (o.kind === 'branch') continue;
                const half = o.w / 2 + Math.max(50, (s.speed ?? 210) * 0.22);
                const u = (x - o.x - o.w / 2) / half;
                if (Math.abs(u) >= 1) continue;
                lift = (o.h + 48) * (1 - u * u);
                frame = 8 + Math.floor((u + 1) * 2.5);
                break;
            }
        } else {
            // Run forward right up to contact and settle under the fox's forepaws.
            frame = progress < 1 ? Math.floor(progress * 16) % 8 : 13;
        }
        const hare = this.loadedTexture(assets.hare[frame]);
        if (hare) {
            const size = 46;
            for (let r = 9; r <= 20; r += 3) {
                g.circle(x, ground - 17 - lift, r).fill({ color: 0xffec9e, alpha: 0.085 });
            }
            g.ellipse(x, ground + 1, 11, 2).fill({ color: 0x431d10, alpha: 0.45 / (1 + lift / 40) });
            g.context.setFillStyle({ alpha: 1 }).texture(hare, 0xffffff, x - size / 2, ground - size * 0.92 - lift, size, size);
        }
        if (t === undefined) return this.fox(g, s, alpha);

        const u = Math.max(0, (progress - 0.35) / 0.65);
        const offset = (HARE_LEAD + 22 - runnerW - 6) * progress;
        const pose = u === 0 ? 'run' : u < 1 ? 'jump' : 'duck';
        this.fox(g, { ...s, distance: s.distance + offset,
            runner: { pose, safe: false, y: ground - 64 * 4 * u * (1 - u), vy: (2 * u - 1) * 600,
                slideSince: s.time - 0.25, duck: 0.5 },
        }, 1, offset);
        const burst = (t - 0.62) / 0.36;
        if (burst >= 0 && burst <= 1) {
            for (let i = 0; i < 10; i++) {
                const a = i * Math.PI / 5;
                const r = 22 + burst * 33;
                g.star(x + Math.cos(a) * r, ground - 16 + Math.sin(a) * r - burst * 33, 4, 5 - 3 * burst)
                    .fill({ color: i % 2 ? 0xffdf53 : 0xffffff, alpha: 1 - burst });
            }
        }
    }

    private coin(g: Graphics, x: number, y: number, size: number, alpha = 1): void {
        const { assets } = this.config;
        const texture = this.loadedTexture(assets.runnerCoinImage);
        const r = size / 2;
        if (texture) g.context.setFillStyle({ alpha }).texture(texture, 0xffffff, x - r, y - r, size, size);
        else g.circle(x, y, r).fill({ color: assets.coin, alpha }).stroke({ color: 0xc0770b, width: 2, alpha });
    }

    private drawCounters(g: Graphics, s: RunnerTrackState): void {
        const x = this.config.width / 2;
        const y = 32;
        const hud = this.loadedTexture(this.config.assets.hud);
        if (hud) g.context.setFillStyle({ alpha: 1 }).texture(hud, 0xffffff, 0, 0, this.config.width, 70);
        const heartX = 34;
        let pendingHearts = 0;
        for (const flight of this.flights) {
            const t = flight.age / 0.46;
            const isHeart = flight.kind === 'heart';
            const cx = flight.x + ((isHeart ? heartX : x) - flight.x) * t * t;
            const cy = y + (flight.y - y) * (1 - t) ** 2;
            if (isHeart) {
                pendingHearts++;
                g.circle(cx, cy, 17).fill({ color: 0xff6277, alpha: 0.3 });
                this.heart(g, cx, cy, true, 26 + 6 * Math.sin(Math.PI * t));
                continue;
            }
            g.circle(cx, cy, 15).fill({ color: 0xffdc58, alpha: 0.35 });
            this.coin(g, cx, cy, 20 + 6 * Math.sin(Math.PI * t));
        }

        // Score is credited immediately. The visible counter advances on arrival.
        const count = Math.max(0, (s.coins ?? 0) - (this.flights.length - pendingHearts));
        // Each flight pulses only its own counter.
        const bounce = (remaining: number) => remaining * Math.cos((1 - remaining) * Math.PI * 1.5);
        const coinBeat = bounce(this.pulse.coin);
        const heartBeat = bounce(this.pulse.heart);
        const coinScale = 1 + 0.21 * coinBeat;
        const heartScale = 1 + 0.27 * heartBeat;
        const baseSize = 40 + 18 * Math.min(count / 50, 1);
        const size = baseSize * coinScale;
        if (this.pulse.coin) g.circle(x, y, baseSize * (0.9 - 0.4 * this.pulse.coin)).stroke({ color: 0xffed91, width: 3, alpha: this.pulse.coin });
        this.coin(g, x, y, size);
        this.coinCount.text = String(count);
        this.coinCount.position.set(x, y);
        this.coinCount.scale.set(coinScale * Math.min(1, baseSize * 0.72 / this.coinCount.getLocalBounds().width));
        this.distanceText.text = s.distanceLabel ?? '';
        this.distanceText.scale.set(Math.min(1, 92 / this.distanceText.getLocalBounds().width));
        this.distanceText.position.set(this.config.width - 61, y - 8);
        this.stageText.text = s.stageLabel ?? '';
        this.stageText.position.set(this.config.width - 61, y + 10);
        const lives = Math.max(0, s.hearts - pendingHearts);
        const beat = this.pulse.heart;
        if (beat) g.circle(heartX, y, 23 - 10 * beat).stroke({ color: 0xffdf8b, width: 3, alpha: beat });
        this.heart(g, heartX, y, lives > 0, 28 * heartScale);
        this.lifeCount.position.set(52, y);
        this.lifeCount.text = '×' + lives;
        this.lifeCount.scale.set(Math.min(1, 38 / this.lifeCount.getLocalBounds().width));
    }

    /** World positions are stable across tile boundaries and viewport changes. */
    private landscape(distance: number): boolean {
        const { assets, ground, width, height } = this.config;
        const { left, top, width: span, height: tall } = this.viewport ?? { left: 0, top: 0, width, height };
        const right = left + span;
        const layer = this.land;
        layer.beginFrame();
        this.near.beginFrame();
        const valley = this.loadedTexture(assets.valley);
        const trail = this.loadedTexture(assets.trail);
        if (!valley || !trail) return false;

        // Reflect adjoining tiles so their edge pixels match, even on a fractional camera position.
        const strip = (image: Texture, y: number, h: number, offset: number) => {
            const w = h * image.width / image.height;
            for (let i = Math.floor((left + offset) / w); i * w - offset < right; i++) {
                const flip = i % 2 !== 0;
                layer.place(image, i * w - offset, y, flip ? -w - 1 : w + 1, h, flip ? 1 : 0, 0).alpha = 1;
            }
        };
        strip(valley, top, ground - top + 1, distance * 0.075);
        const row = (image: Texture | null, speed: number, spacing: number, start: number, size: number) => {
            if (!image) return;
            const offset = distance * speed - start;
            const margin = size * image.width / image.height;
            for (let i = Math.floor((left + offset - margin) / spacing); i * spacing - offset < right + margin; i++) {
                const h = size * (0.85 + 0.15 * Math.cos(i * 4));
                const w = h * image.width / image.height;
                const x = i * spacing - offset + Math.sin(i * 7) * spacing * 0.12;
                layer.place(image, x, ground - 8, i % 2 ? -w : w, h, 0.5, 1).alpha = 1;
            }
        };
        row(this.loadedTexture(assets.pines), 0.28, 220, 138, 170);
        row(this.loadedTexture(assets.maple), 0.56, 362, -30, 290);
        // Keep the soil and its irregular grassy lip locked to the same world coordinates.
        strip(trail, ground - 11, Math.max(140, top + tall - ground + 12), distance);
        const fern = this.loadedTexture(assets.ferns);
        const bush = this.loadedTexture(assets.berries);
        const verge = this.loadedTexture(assets.verge);
        if (verge) {
            strip(verge, ground - 34, 28, distance);
            for (let i = Math.floor((left + distance - 56) / 78); i * 78 - distance < right + 56; i++) {
                const tuft = i % 3 ? fern : bush;
                if (!tuft) continue;
                const h = 21 + 11 * Math.cos(i * 3.8);
                const x = i * 78 - distance + 19 * Math.sin(i * 5);
                const base = ground - 2 + 5 * Math.sin(i * 2.2);
                const w = h * tuft.width / tuft.height;
                layer.place(tuft, x, base, i % 2 ? -w : w, h, 0.5, 1).alpha = 1;
            }
        }
        // A single bank in front of the camera. Bury the roots below the screen
        // and move adjacent plants together so they never slide past each other.
        const bottom = top + tall;
        const size = Math.min(115, (bottom - ground - 16) * 0.92);
        if (size >= 12) {
            const step = size * 0.91;
            const offset = distance * 1.24;
            const base = bottom + size * 0.21;
            for (let i = Math.floor((left + offset) / step) - 1; i * step - offset < right + step; i++) {
                const plant = i % 2 ? fern : bush;
                if (!plant) continue;
                const h = size * (0.86 + 0.14 * Math.cos(i * 2.4));
                const w = h * plant.width / plant.height;
                const x = i * step - offset;
                this.near.place(plant, x, base, i & 2 ? -w : w, h, 0.5, 1);
            }
        }
        return true;
    }

    /** Hills, far trees and near trees drifting at their own speeds; the path's edge and fallen leaves. */
    private drawScenery(distance: number): void {
        const { width, height, ground, assets } = this.config;
        const g = this.scenery.clear();
        g.moveTo(0, ground);
        for (let x = 0; x <= width; x += 10) {
            const wx = x + distance * 0.08;
            g.lineTo(x, ground - 90 - Math.sin(wx / 70) * 22 - Math.sin(wx / 23) * 6);
        }
        g.lineTo(width, ground).closePath().fill(assets.hills);
        // far firs
        const far = 38;
        for (let k = -1; k <= width / far + 1; k++) {
            const x = k * far - ((distance * 0.25) % far);
            const h = 50 + (((k + Math.floor((distance * 0.25) / far)) * 37) % 5) * 9;
            g.poly([x, ground - h - 20, x + 13, ground - 18, x - 13, ground - 18]).fill(assets.trees);
        }
        g.rect(0, ground - 20, width, 20).fill(assets.trees);
        // near trees with autumn crowns
        const near = 150;
        for (let k = -1; k <= width / near + 1; k++) {
            const n = k + Math.floor((distance * 0.6) / near);
            const x = k * near - ((distance * 0.6) % near) + ((n * 53) % 40);
            g.rect(x - 5, ground - 120, 10, 120).fill(assets.trunks);
            const crown = assets.crowns[((n % assets.crowns.length) + assets.crowns.length) % assets.crowns.length];
            g.circle(x, ground - 135, 34).fill(crown).circle(x - 22, ground - 115, 22).fill(crown).circle(x + 24, ground - 118, 24).fill(crown);
        }
        g.rect(0, ground, width, 4).fill(assets.pathEdge);
        g.rect(0, ground + 4, width, height - ground - 4).fill(assets.path);
        const step = 46;
        for (let k = -1; k <= width / step + 1; k++) {
            const n = k + Math.floor(distance / step);
            const x = k * step - (distance % step);
            const y = ground + 14 + ((n * 29) % 40);
            g.ellipse(x, y, 5, 2.5).fill({ color: assets.crowns[((n % 4) + 4) % 4], alpha: 0.85 });
        }
    }

    /** The fox: running (legs by the distance), stretched in a jump, low when ducking. */
    private fox(g: Graphics, s: RunnerTrackState, alpha: number, offset = 0): void {
        const { y: feet, vy = 0, waiting } = s.runner;
        const pose = s.over ? 'duck' : s.runner.pose;
        const distance = waiting ? this.approach : s.distance;
        const { runnerX, runnerW: w, runnerH, duckH, assets } = this.config;
        const x0 = runnerX + offset;
        const elapsed = s.time - (s.runner.slideSince ?? -1);
        const slide = s.over ? 1 : pose === 'duck' ? slidePose(elapsed, s.runner.duck ?? 1) : 0;
        const h = runnerH + (duckH - runnerH) * slide;
        const skim = slide * Math.sin(s.time * 21);
        if (slide && !s.over) {
            for (let i = 0; i < 7; i++) {
                const p = (s.time * 3.2 + i / 7) % 1;
                g.circle(x0 - w * p, feet - 2 - 9 * p * p, 2 + 3 * p)
                    .fill({ color: 0xffdf96, alpha: alpha * slide * (1 - p) * 0.72 });
            }
        }
        const cycle = waiting ? assets.walk : assets.run;
        const stride = waiting ? 48 : 84;
        const step = cycle.length ? Math.floor(distance / stride * cycle.length) % cycle.length : 0;
        let frame = cycle[step];
        if (pose === 'jump') frame = vy < -300 ? assets.launch : vy < 250 ? assets.float : assets.dive;
        else if (pose === 'duck') {
            // Key poses: reach, fold the paws, coast, plant the forefeet and push off.
            if (slide > 0.54) frame = assets.crouch;
            else if (elapsed < 0.105) frame = assets.run[3] ?? assets.dive;
            else frame = assets.run[slide > 0.22 ? 2 : 1] ?? assets.launch;
        } else if (s.time - this.landedAt < 0.065) frame = assets.crouch;
        const picture = this.loadedTexture(frame) ?? this.loadedTexture(assets.runnerFoxImage);
        if (picture) {
            const shadow = 1 / (1 + (this.config.ground - feet) / 110);
            g.ellipse(x0 + w / 2, this.config.ground + 2, w * 0.78 * shadow, 4 * shadow).fill({ color: 0x441d0d, alpha: 0.38 * shadow });
            const width = w * 1.86;
            const height = width * picture.height / picture.width;
            const lift = pose === 'run' && !waiting && step === 0 && frame !== assets.crouch ? 5 : 0;
            const tilt = -0.07 * slide + 0.038 * skim;
            // Pixi rotates around the current origin, so place the paws after rotating.
            g.context.save().rotate(tilt).translate(x0 + w * 0.35 + slide * 4, feet - lift + tilt * 5);
            g.context.setFillStyle({ alpha }).texture(picture, 0xffffff, -width / 2, -height, width, height);
            g.context.restore();
            return;
        }
        const phase = distance / 14;
        const body = { x: x0 + w * 0.45 + slide * 4, y: feet - h * 0.55 + skim };
        // tail
        g.moveTo(body.x - w * 0.35, body.y - 2).quadraticCurveTo(body.x - w * 0.95, body.y - h * 0.5 - (pose === 'duck' ? -6 : 4), body.x - w * 1.05, body.y + (pose === 'duck' ? 0 : -h * 0.1)).stroke({ color: assets.fur, width: pose === 'duck' ? 7 : 9, alpha, cap: 'round' });
        g.circle(body.x - w * 1.05, body.y + (pose === 'duck' ? 0 : -h * 0.1), 4).fill({ color: assets.furLight, alpha });
        // legs
        const leg = (hx: number, swing: number, front: boolean) => {
            const len = 15;
            const a = pose === 'jump' ? (front ? 0.9 : -0.9) : (front ? 1.32 : -1.32) * slide + Math.sin(swing) * 0.8 * (1 - slide);
            g.moveTo(hx, body.y + h * 0.15).lineTo(hx + Math.sin(a) * len, Math.min(feet, body.y + h * 0.15 + Math.cos(a) * len)).stroke({ color: assets.furDark, width: 3.5, alpha, cap: 'round' });
        };
        leg(body.x - w * 0.25, phase, false);
        leg(body.x + w * 0.3, phase + Math.PI, true);
        g.ellipse(body.x, body.y, w * 0.55, runnerH * 0.27).fill({ color: assets.fur, alpha });
        g.ellipse(body.x + w * 0.2, body.y + h * 0.12, w * 0.25, runnerH * 0.13).fill({ color: assets.furLight, alpha });
        leg(body.x - w * 0.15, phase + 0.6, false);
        leg(body.x + w * 0.4, phase + Math.PI + 0.6, true);
        // head with ears and snout
        const hx = body.x + w * 0.55;
        const hy = body.y - h * (0.32 - 0.27 * slide);
        g.poly([hx - 6, hy - 6, hx - 3, hy - 17, hx + 2, hy - 7]).fill({ color: assets.fur, alpha }).poly([hx + 1, hy - 7, hx + 5, hy - 17, hx + 8, hy - 5]).fill({ color: assets.fur, alpha });
        g.poly([hx - 3, hy - 17, hx - 4.5, hy - 12, hx - 1.5, hy - 12]).fill({ color: assets.furDark, alpha });
        g.circle(hx, hy, 8.5).fill({ color: assets.fur, alpha });
        g.poly([hx + 4, hy - 3, hx + 16, hy + 2, hx + 4, hy + 6]).fill({ color: assets.furLight, alpha });
        g.circle(hx + 16, hy + 2, 2).fill({ color: assets.furDark, alpha });
        g.circle(hx + 3, hy - 2.5, 1.8).fill({ color: assets.furDark, alpha });
    }

    private obstacle(g: Graphics, o: RunnerTrackState['obstacles'][number]): void {
        const { assets } = this.config;
        const art = { stump: assets.runnerStumpImage, logs: assets.runnerLogsImage, rock: assets.runnerRockImage, branch: assets.runnerBranchImage }[o.kind];
        const picture = this.loadedTexture(art);
        const top = Math.min(0, this.viewport?.top ?? 0) - 2;
        const alpha = this.edgeAlpha(o.x, o.w);
        if (o.kind === 'branch') {
            const bottom = o.y + o.h;
            if (picture) {
                // Anchor the hook at the duck clearance and carry its trunk above the visible sky.
                g.context.setFillStyle({ alpha }).texture(picture, 0xffffff, o.x - 9, top, o.w + 24, bottom - top);
                return;
            }
            // a trunk to the top on its right and a low limb with autumn leaves hanging from it
            g.rect(o.x + o.w - 18, top, 18, bottom - top - 6).fill(assets.trunks);
            g.roundRect(o.x - 4, bottom - 22, o.w, 11, 5).fill(assets.wood).stroke({ color: assets.trunks, width: 1.5 });
            for (let k = 0; k < 6; k++) {
                const lx = o.x + 4 + k * ((o.w - 16) / 5);
                g.ellipse(lx, bottom - 8 + (k % 2) * 3, 6, 4.5).fill(assets.crowns[k % assets.crowns.length]);
            }
            return;
        }
        if (picture) {
            g.context.setFillStyle({ alpha }).texture(picture, 0xffffff, o.x - 4, o.y - 6, o.w + 8, o.h + 8);
            return;
        }
        if (o.kind === 'stump') {
            g.rect(o.x, o.y + 6, o.w, o.h - 6).fill(assets.wood).stroke({ color: assets.trunks, width: 1.5 });
            g.ellipse(o.x + o.w / 2, o.y + 6, o.w / 2, 6).fill(assets.woodLight).stroke({ color: assets.trunks, width: 1.5 });
            g.ellipse(o.x + o.w / 2, o.y + 6, o.w / 4, 3).stroke({ color: assets.wood, width: 1 });
            g.moveTo(o.x + 6, o.y + 12).lineTo(o.x + 6, o.y + o.h - 2).moveTo(o.x + o.w - 8, o.y + 14).lineTo(o.x + o.w - 8, o.y + o.h - 2).stroke({ color: assets.trunks, width: 1, alpha: 0.6 });
        } else if (o.kind === 'logs') {
            const r = o.h / 4;
            for (const [cx, cy] of [[r + 2, o.h - r], [o.w / 2, o.h - r], [o.w - r - 2, o.h - r], [o.w / 2 - r - 1, o.h - 3 * r + 2], [o.w / 2 + r + 1, o.h - 3 * r + 2]]) {
                g.circle(o.x + cx, o.y + cy, r + 1).fill(assets.wood).stroke({ color: assets.trunks, width: 1.5 });
                g.circle(o.x + cx, o.y + cy, r * 0.55).fill(assets.woodLight);
            }
        } else {
            g.poly([o.x, o.y + o.h, o.x + 3, o.y + o.h * 0.35, o.x + o.w * 0.35, o.y, o.x + o.w * 0.8, o.y + o.h * 0.12, o.x + o.w, o.y + o.h * 0.55, o.x + o.w, o.y + o.h]).fill(assets.stone).stroke({ color: 0x55534f, width: 1.5 });
            g.ellipse(o.x + o.w * 0.45, o.y + 5, o.w * 0.3, 5).fill(assets.moss);
        }
    }

    /** Fade whole sprites outside the active lane instead of cutting through their silhouettes. */
    private edgeAlpha(x: number, width: number): number {
        return Math.max(0, Math.min(1, (this.config.width + 20 - x) / 24, (x + width + 60) / 48));
    }

    /** A gold coin or a pulsing extra life. */
    private item(g: Graphics, kind: RunnerItemKind, x: number, y: number, time: number): void {
        if (kind === 'coin') {
            const alpha = this.edgeAlpha(x, 0);
            if (!alpha) return;
            const glow = 0.25 + 0.08 * Math.sin(time * 5);
            g.circle(x, y, 14).fill({ color: 0xfff9a0, alpha: alpha * glow });
            this.coin(g, x, y, 22, alpha);
            return;
        }
        const size = 32 + Math.sin(time * 6) * 2;
        g.circle(x, y, size * 0.65).fill({ color: 0xffef99, alpha: 0.36 });
        this.heart(g, x, y, true, size);
    }

    private heart(g: Graphics, x: number, y: number, full: boolean, size = 21): void {
        const texture = this.loadedTexture(this.config.assets.heartImage);
        if (texture) {
            const h = size * texture.height / texture.width;
            g.context.setFillStyle({ alpha: full ? 1 : 0.48 }).texture(texture, full ? 0xffffff : 0x373344, x - size / 2, y - h / 2, size, h);
            return;
        }
        const c = this.config.assets.heart;
        const shape = (gr: Graphics) => gr.circle(x - 4, y - 2, 4.6).circle(x + 4, y - 2, 4.6).poly([x - 8.4, y, x + 8.4, y, x, y + 9]);
        if (full) shape(g).fill(c);
        else shape(g).fill({ color: 0x000000, alpha: 0.35 });
    }

    /** Sparkles: a ring that grows and dots that fly out and fade. */
    private sparks(g: Graphics, time: number): void {
        for (let k = this.bursts.length - 1; k >= 0; k--) {
            const b = this.bursts[k];
            const age = time - b.born;
            if (age > BURST_S || age < 0) {
                this.bursts.splice(k, 1);
                continue;
            }
            const t = age / BURST_S;
            g.circle(b.x, b.y, 6 + t * 12).stroke({ color: b.colour, width: 1.5, alpha: 1 - t });
            for (let n = 0; n < 6; n++) {
                const a = (n / 6) * Math.PI * 2;
                g.circle(b.x + Math.cos(a) * (4 + t * 16), b.y + Math.sin(a) * (4 + t * 16), 1.8 * (1 - t) + 0.4).fill({ color: b.colour, alpha: 1 - t });
            }
        }
    }
}
