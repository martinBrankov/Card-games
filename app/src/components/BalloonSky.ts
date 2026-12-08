import { Container, Graphics, Rectangle, Sprite, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { fitInside } from './base/boardPicture';

/** A balloon to let go: its colour (a key of `assets.kinds`), a number written on it, where it starts (0…1 across; `y` 0…1 down, else under the bottom) and how fast it rises (px/s). */
export interface BalloonLaunch {
    id: number;
    kind: string;
    label?: string;
    x: number;
    y?: number;
    speed: number;
}

/** The badge in the corner: a small balloon (a colour, maybe a number) and a line („3 / 10“). */
export interface BalloonGoal {
    kind: string | null;
    label?: string;
    text: string;
}

export interface BalloonSkyConfig {
    width: number;
    height: number;
    /** Width of a balloon, px (its height is 1.5 times that, with the string). */
    size: number;
    /** How far a balloon sways left and right, px. */
    sway: number;
    assets: {
        sky: number;
        ground: number;
        text: number;
        /** Each balloon colour: drawn colour and picture (asset alias or null). */
        kinds: Record<string, { color: number; image: string | null }>;
        skyImage: string | null;
    };
}

export interface BalloonSkyCommands {
    spawn: BalloonLaunch;
    /** Bursts a balloon (bits of its colour fly out). */
    pop: number;
    /** A balloon that was the wrong one: it shakes. */
    wiggle: number;
    /** Bursts every balloon in the sky (end of a round). */
    popAll: void;
    /** Takes every balloon away without bursting (a new game). */
    clear: void;
    setGoal: BalloonGoal;
    /** Stops the balloons (a dialog is open). */
    setPaused: boolean;
}

export interface BalloonSkyOutput {
    /** A balloon was tapped. */
    tap: number;
    /** A balloon flew out at the top. */
    escaped: number;
}

const DEFAULTS: BalloonSkyConfig = {
    width: 360,
    height: 470,
    size: 76,
    sway: 10,
    assets: {
        sky: 0x8fd0f5,
        ground: 0x7cc576,
        text: 0xffffff,
        kinds: {
            red: { color: 0xe53935, image: null },
            yellow: { color: 0xfdd835, image: null },
            green: { color: 0x43a047, image: null },
            blue: { color: 0x1e88e5, image: null },
            purple: { color: 0x8e24aa, image: null },
            orange: { color: 0xfb8c00, image: null },
        },
        skyImage: null,
    },
};

interface Flying {
    id: number;
    kind: string;
    view: Container;
    x: number;
    y: number;
    speed: number;
    phase: number;
}

/**
 * The sky of a balloon game for small children: balloons rise from the bottom and sway; a tap on one
 * comes out as `tap`, the game answers `pop` (it bursts) or `wiggle`; balloons that reach the top
 * come out as `escaped`. A badge in the top-left corner shows what to pop and how many so far.
 * Balloons are pictures per colour (or drawn), with an optional number on them. Origin = top-left.
 */
export class BalloonSky extends Component<BalloonSkyConfig, BalloonSkyCommands, BalloonSkyOutput> {
    private readonly back = new Container({ label: 'sky' });
    private readonly layer = new Container({ label: 'balloons' });
    private readonly bits = new Container({ label: 'bits' });
    private readonly badge = new Container({ label: 'goal' });
    private readonly frame = new Graphics();
    private flying: Flying[] = [];
    private goal: BalloonGoal = { kind: null, text: '' };
    private paused = false;
    private time = 0;
    private readonly tick = () => this.step(Ticker.shared.deltaMS / 1000);

    constructor(settings?: Settings<BalloonSkyConfig>, context?: ComponentContext) {
        super('BalloonSky', DEFAULTS, settings, context);
        const mask = new Graphics();
        this.addChild(this.back, this.layer, this.bits, this.badge, this.frame, mask);
        this.layer.mask = mask;
        this.bits.eventMode = 'none';
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onPress(e));
        this.onCommand('spawn', (b) => this.launch(b));
        this.onCommand('pop', (id) => this.burst(id));
        this.onCommand('wiggle', (id) => this.wiggle(id));
        this.onCommand('popAll', () => [...this.flying].forEach((b, k) => setTimeout(() => this.burst(b.id), k * 70)));
        this.onCommand('clear', () => this.clear());
        this.onCommand('setGoal', (goal) => {
            this.goal = goal;
            this.drawBadge();
        });
        this.onCommand('setPaused', (paused) => (this.paused = paused));
        Ticker.shared.add(this.tick);
        this.addSubscription(() => Ticker.shared.remove(this.tick));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, assets } = this.config;
        this.back.removeChildren().forEach((c) => c.destroy({ children: true }));
        const picture = this.loadedTexture(assets.skyImage);
        if (picture) {
            const s = new Sprite(picture);
            const k = Math.max(width / picture.width, height / picture.height);
            s.scale.set(k);
            s.position.set((width - picture.width * k) / 2, (height - picture.height * k) / 2);
            const clip = new Graphics().roundRect(0, 0, width, height, 22).fill(0xffffff);
            s.mask = clip;
            this.back.addChild(s, clip);
        } else {
            const g = new Graphics().roundRect(0, 0, width, height, 22).fill(assets.sky);
            g.ellipse(width * 0.3, height * 1.02, width * 0.55, height * 0.12).fill(assets.ground);
            g.ellipse(width * 0.8, height * 1.04, width * 0.45, height * 0.12).fill({ color: assets.ground, alpha: 0.85 });
            this.back.addChild(g);
        }
        this.frame.clear().roundRect(0, 0, width, height, 22).stroke({ color: 0xc9a24b, width: 3 });
        (this.layer.mask as Graphics).clear().roundRect(0, 0, width, height, 22).fill(0xffffff);
        this.hitArea = new Rectangle(0, 0, width, height);
        this.drawBadge();
    }

    /** A balloon picture (or drawn balloon with a string), centred on its round part; `scale` = part of `size`. */
    private balloon(kind: string, label: string | undefined, scale = 1): Container {
        const { size, assets } = this.config;
        const look = assets.kinds[kind] ?? { color: 0xe53935, image: null };
        const w = size * scale;
        const view = new Container({ label: `balloon-${kind}` });
        const texture = this.loadedTexture(look.image);
        if (texture) {
            const s = new Sprite(texture);
            s.anchor.set(0.5, 0.34);
            fitInside(s, w, w * 1.5);
            view.addChild(s);
        } else {
            const g = new Graphics();
            g.moveTo(0, w * 0.6).bezierCurveTo(w * 0.12, w * 0.75, -w * 0.12, w * 0.85, 0, w * 1.0).stroke({ color: 0xffffff, width: 1.5, alpha: 0.8 });
            g.ellipse(0, 0, w * 0.46, w * 0.56).fill(look.color);
            g.poly([-w * 0.07, w * 0.6, w * 0.07, w * 0.6, 0, w * 0.52]).fill(look.color);
            g.ellipse(-w * 0.16, -w * 0.22, w * 0.1, w * 0.16).fill({ color: 0xffffff, alpha: 0.45 });
            view.addChild(g);
        }
        if (label) view.addChild(this.make(Label, { texts: { text: label }, size: Math.round(w * 0.46), weight: '800', color: assets.text, font: 'serif', anchorX: 0.5, anchorY: 0.5 }));
        return view;
    }

    private launch(b: BalloonLaunch): void {
        const { width, height, size } = this.config;
        const view = this.balloon(b.kind, b.label);
        const x = Math.max(size * 0.6, Math.min(width - size * 0.6, b.x * width));
        const y = b.y === undefined ? height + size * 0.7 : b.y * height;
        view.position.set(x, y);
        this.layer.addChild(view);
        this.flying.push({ id: b.id, kind: b.kind, view, x, y, speed: b.speed, phase: (b.id * 1.7) % (Math.PI * 2) });
    }

    private step(dt: number): void {
        if (this.paused || this.destroyed) return;
        this.time += dt;
        const { size, sway } = this.config;
        const gone: Flying[] = [];
        for (const b of this.flying) {
            b.y -= b.speed * Math.min(dt, 0.1);
            b.view.position.set(b.x + Math.sin(this.time * 1.6 + b.phase) * sway, b.y);
            b.view.rotation = Math.sin(this.time * 1.6 + b.phase + 0.6) * 0.06;
            if (b.y < -size * 1.2) gone.push(b);
        }
        for (const b of gone) {
            this.remove(b);
            this.notify('escaped', b.id);
        }
    }

    private remove(b: Flying): void {
        this.flying = this.flying.filter((x) => x !== b);
        b.view.destroy({ children: true });
    }

    private burst(id: number): void {
        const b = this.flying.find((x) => x.id === id);
        if (!b) return;
        const color = this.config.assets.kinds[b.kind]?.color ?? 0xffffff;
        const { x, y } = b.view.position;
        this.remove(b);
        const r = this.config.size * 0.4;
        for (let k = 0; k < 12; k++) {
            const a = (Math.PI * 2 * k) / 12 + Math.random() * 0.3;
            const bit = new Graphics().circle(0, 0, 3 + Math.random() * 4).fill(k % 3 === 0 ? 0xffffff : color);
            bit.position.set(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4);
            this.bits.addChild(bit);
            void tween(bit, { x: x + Math.cos(a) * r * 2.2, y: y + Math.sin(a) * r * 2.2 + 10, alpha: 0 }, 420 + Math.random() * 200, ease.outQuad).done.then(() => bit.destroy());
        }
        const ring = new Graphics().circle(0, 0, r).stroke({ color: 0xffffff, width: 4, alpha: 0.9 });
        ring.position.set(x, y);
        this.bits.addChild(ring);
        void tween(ring.scale, { x: 1.8, y: 1.8 }, 260, ease.outQuad);
        void tween(ring, { alpha: 0 }, 260, ease.outQuad).done.then(() => ring.destroy());
    }

    private wiggle(id: number): void {
        const b = this.flying.find((x) => x.id === id);
        if (!b) return;
        const view = b.view;
        const x = b.x;
        void (async () => {
            for (const [to, ms] of [[x - 9, 60], [x + 9, 100], [x, 70]]) {
                if (view.destroyed) return;
                await tween(b, { x: to }, ms, ease.inOutQuad).done;
            }
        })();
    }

    private clear(): void {
        for (const b of [...this.flying]) this.remove(b);
        this.bits.removeChildren().forEach((c) => c.destroy());
    }

    private drawBadge(): void {
        this.badge.removeChildren().forEach((c) => c.destroy({ children: true }));
        if (!this.goal.text && !this.goal.kind) return;
        const plate = new Graphics().roundRect(0, 0, 132, 58, 18).fill({ color: 0x1b2a3a, alpha: 0.72 }).stroke({ color: 0xc9a24b, width: 2 });
        this.badge.addChild(plate);
        const icon = this.balloon(this.goal.kind ?? 'red', this.goal.label, 0.5);
        icon.position.set(30, 24);
        this.badge.addChild(icon);
        this.badge.addChild(this.make(Label, { texts: { text: this.goal.text }, size: 22, weight: '800', color: this.config.assets.text, font: 'serif', anchorX: 0.5, anchorY: 0.5 }));
        this.badge.children[this.badge.children.length - 1].position.set(88, 30);
        this.badge.position.set(10, 10);
    }

    /** The top-most balloon under the finger (the round part and a little around it). */
    private onPress(e: FederatedPointerEvent): void {
        const p = this.toLocal(e.global);
        const { size } = this.config;
        for (let k = this.flying.length - 1; k >= 0; k--) {
            const b = this.flying[k];
            const dx = (p.x - b.view.x) / (size * 0.6);
            const dy = (p.y - b.view.y) / (size * 0.72);
            if (dx * dx + dy * dy <= 1) {
                this.notify('tap', b.id);
                return;
            }
        }
    }
}
