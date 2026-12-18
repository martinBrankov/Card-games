import { Container, Graphics, Rectangle, Text, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface ArcheryRangeConfig {
    transparent: boolean;
    width: number;
    height: number;
    /** The face's middle on screen and its radius in cm. */
    centre: { x: number; y: number };
    faceRadius: number;
    /** Px a cm (the distance). */
    scale: number;
    /** Seconds to a full draw; seconds at full draw before the arms tire (the sway grows). */
    drawTime: number;
    tireAfter: number;
    /** The sight shows this far above the finger, px. */
    lift: number;
    texts: { wind: string; calm: string };
    assets: {
        standImage: string | null;
        archeryMeadowImage: string | null;
        sky: number;
        hills: number;
        grass: number;
        stand: number;
        rings: number[];
        lines: number;
        arrow: number;
        fletch: number;
        sight: number;
        meter: number;
        meterFull: number;
        text: number;
    };
}

export interface ArcheryRangeCommands {
    /** Px a cm of the face (a new distance). */
    setScale: number;
    /** The arrows in the face (cm, y up from the middle). */
    setArrows: { x: number; y: number }[];
    /** The wind, m/s (+ to the right). */
    setWind: number;
    /** The sight's sway, cm. */
    setSway: number;
    setInteractive: boolean;
    /** A new height: more room below the face to hold and aim (the face stays where it is). */
    setHeight: number;
}

export interface ArcheryRangeOutput {
    /** The finger let go: an arrow at the sight's point (cm on the face) with the draw it had (0–1). */
    shoot: { x: number; y: number; draw: number };
}

const DEFAULTS: ArcheryRangeConfig = {
    transparent: false,
    width: 360,
    height: 440,
    centre: { x: 180, y: 200 },
    faceRadius: 61,
    scale: 2.2,
    drawTime: 1.2,
    tireAfter: 3,
    lift: 64,
    texts: { wind: 'Вятър {v} m/s', calm: 'Тихо' },
    assets: {
        standImage: null,
        archeryMeadowImage: null,
        sky: 0x9cc9e8,
        hills: 0x5f8f5a,
        grass: 0x6fa65a,
        stand: 0x8a5a2b,
        rings: [0xf5f5f5, 0xf5f5f5, 0x222222, 0x222222, 0x1e88e5, 0x1e88e5, 0xe53935, 0xe53935, 0xfdd835, 0xfdd835],
        lines: 0x555555,
        arrow: 0x2b1d12,
        fletch: 0xd32f2f,
        sight: 0x00e676,
        meter: 0x37474f,
        meterFull: 0xfdd835,
        text: 0x1b1b1b,
    },
};

/**
 * An archery range seen from the shooting line (Стрелба с лък): the sky, the hills, the target face on its stand
 * (as big as the distance makes it), the arrows in it, a wind flag. A held finger draws the bow (a meter fills)
 * and shows a sight above the finger that sways – more once the arms tire; letting go shoots at the sight with the
 * draw it had. Origin = top-left.
 */
export class ArcheryRange extends Component<ArcheryRangeConfig, ArcheryRangeCommands, ArcheryRangeOutput> {
    private readonly scene = new Graphics();
    private readonly face = new Graphics();
    private readonly arrowsLayer = new Container({ label: 'arrows' });
    private readonly windFlag = new Graphics();
    private readonly windText = new Text({ text: '', style: { fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: 14, fontWeight: 'bold', fill: 0x1b1b1b } });
    private readonly overlay = new Graphics();
    private scaleNow: number;
    private sway = 5;
    private wind = 0;
    private finger: { x: number; y: number; at: number } | null = null;
    private time = 0;
    private tapsOn = true;
    private readonly tick = (t: Ticker) => this.frame(t.deltaMS);

    constructor(settings?: Settings<ArcheryRangeConfig>, context?: ComponentContext) {
        super('ArcheryRange', DEFAULTS, settings, context);
        this.scaleNow = this.config.scale;
        this.addChild(this.scene, this.face, this.arrowsLayer, this.windFlag, this.windText, this.overlay);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            if (!this.tapsOn) return;
            const p = this.toLocal(e.global);
            this.finger = { x: p.x, y: p.y, at: performance.now() };
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => {
            if (!this.finger) return;
            const p = this.toLocal(e.global);
            this.finger = { ...this.finger, x: p.x, y: p.y };
        });
        this.on('pointerup', () => this.release());
        this.on('pointerupoutside', () => this.release());
        this.onCommand('setScale', (scale) => {
            this.scaleNow = scale;
            this.drawFace();
        });
        this.onCommand('setArrows', (arrows) => this.drawArrows(arrows));
        this.onCommand('setWind', (wind) => {
            this.wind = wind;
            this.drawWind();
        });
        this.onCommand('setSway', (sway) => (this.sway = sway));
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) {
                this.finger = null;
                this.overlay.clear();
            }
        });
        this.onCommand('setHeight', (height) => {
            if (height !== this.config.height) this.configure({ height });
        });
        Ticker.shared.add(this.tick);
        this.on('destroyed', () => Ticker.shared.remove(this.tick));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, centre, assets } = this.config;
        const g = this.scene.clear();
        if (!this.config.transparent) {
            g.rect(0, 0, width, height).fill(assets.sky);
            g.moveTo(0, centre.y + 40).bezierCurveTo(90, centre.y - 10, 200, centre.y + 50, width, centre.y + 10).lineTo(width, height).lineTo(0, height).closePath().fill(assets.hills);
            g.rect(0, centre.y + 90, width, height - centre.y - 90).fill(assets.grass);
            const meadow = this.loadedTexture(assets.archeryMeadowImage);
            if (meadow) g.texture(meadow, 0xffffff, 0, 0, width, height);
        }
        this.hitArea = new Rectangle(0, 0, width, height);
        this.drawFace();
        this.drawWind();
    }

    private drawFace(): void {
        const { centre, faceRadius, assets } = this.config;
        const s = this.scaleNow;
        const R = faceRadius * s;
        const g = this.face.clear();
        const stand = this.loadedTexture(assets.standImage);
        if (stand) {
            g.texture(stand, 0xffffff, centre.x - R * 1.12, centre.y - R * 1.08, R * 2.24, R * 2.68);
        } else {
            // the stand: two legs and a straw boss behind the face
            g.moveTo(centre.x - R * 0.6, centre.y + R * 1.5).lineTo(centre.x - R * 0.25, centre.y).moveTo(centre.x + R * 0.6, centre.y + R * 1.5).lineTo(centre.x + R * 0.25, centre.y).stroke({ color: assets.stand, width: Math.max(3, R * 0.06) });
            g.rect(centre.x - R * 1.08, centre.y - R * 1.08, R * 2.16, R * 2.16).fill(0xd8b46a).stroke({ color: 0x9a7a3a, width: 2 });
        }
        for (let k = 0; k < 10; k++) {
            const r = R * (1 - k / 10);
            g.circle(centre.x, centre.y, r).fill(assets.rings[k]);
            g.circle(centre.x, centre.y, r).stroke({ color: k === 2 || k === 3 ? 0xdddddd : assets.lines, width: 0.8, alpha: 0.7 });
        }
        g.circle(centre.x, centre.y, R / 20).stroke({ color: assets.lines, width: 0.8 });
        g.moveTo(centre.x - 3, centre.y).lineTo(centre.x + 3, centre.y).moveTo(centre.x, centre.y - 3).lineTo(centre.x, centre.y + 3).stroke({ color: assets.lines, width: 0.8 });
    }

    private drawArrows(arrows: { x: number; y: number }[]): void {
        const { centre, assets } = this.config;
        const s = this.scaleNow;
        const known = this.arrowsLayer.children.length;
        for (const child of this.arrowsLayer.removeChildren()) child.destroy();
        arrows.forEach((a, i) => {
            const v = new Graphics();
            v.moveTo(0, 0).lineTo(8, 9).stroke({ color: assets.arrow, width: 2.4, cap: 'round' });
            v.poly([8, 9, 14, 8, 11, 14]).fill(assets.fletch);
            v.circle(0, 0, 2).fill(assets.arrow);
            v.position.set(centre.x + a.x * s, centre.y - a.y * s);
            this.arrowsLayer.addChild(v);
            if (i >= known) {
                v.scale.set(1.8);
                v.alpha = 0.3;
                void tween(v.scale, { x: 1, y: 1 }, 120, ease.outQuad);
                void tween(v, { alpha: 1 }, 120, ease.outQuad);
            }
        });
    }

    private drawWind(): void {
        const { width, texts, assets } = this.config;
        const g = this.windFlag.clear();
        const x = width - 70;
        const y = 22;
        g.moveTo(x, y).lineTo(x, y + 34).stroke({ color: 0x5d4037, width: 2.5 });
        const len = Math.min(44, Math.abs(this.wind) * 9);
        const dir = Math.sign(this.wind) || 1;
        if (len > 2) g.poly([x, y, x + dir * len, y + 5, x, y + 12]).fill(0xff7043);
        this.windText.text = Math.abs(this.wind) < 0.05 ? texts.calm : texts.wind.replace('{v}', `${this.wind > 0 ? '→' : '←'} ${Math.abs(this.wind).toFixed(1)}`);
        this.windText.style.fill = this.config.transparent ? 0xfafbfc : assets.text;
        if (this.config.transparent) {
            const w = this.windText.width + 20;
            g.roundRect(x - w - 4, y - 2, w, 24, 8).fill({ color: 0x12151b, alpha: 0.88 });
        }
        this.windText.anchor.set(1, 0);
        this.windText.position.set(x - 8, y + 2);
    }

    /** The draw (0–1) and the sway's size now. */
    private state(now: number): { draw: number; sway: number } {
        if (!this.finger) return { draw: 0, sway: 0 };
        const held = (now - this.finger.at) / 1000;
        const draw = Math.min(1, held / this.config.drawTime);
        const tired = Math.max(0, held - this.config.drawTime - this.config.tireAfter);
        return { draw, sway: this.sway * this.scaleNow * (1 + tired * 0.6) };
    }

    private sightAt(now: number): { x: number; y: number } | null {
        if (!this.finger) return null;
        const { sway } = this.state(now);
        const t = (this.time / 1000) * Math.PI * 2;
        return { x: this.finger.x + Math.sin(t * 0.7) * sway + Math.sin(t * 1.9 + 1) * sway * 0.35, y: this.finger.y - this.config.lift + Math.cos(t * 0.9) * sway + Math.sin(t * 2.6) * sway * 0.3 };
    }

    private frame(ms: number): void {
        if (this.destroyed) return;
        this.time += ms;
        const g = this.overlay.clear();
        const now = performance.now();
        const p = this.sightAt(now);
        if (!p) return;
        const { assets, width, height } = this.config;
        g.circle(p.x, p.y, 10).stroke({ color: assets.sight, width: 2 });
        g.circle(p.x, p.y, 1.8).fill(assets.sight);
        g.moveTo(p.x - 16, p.y).lineTo(p.x - 6, p.y).moveTo(p.x + 6, p.y).lineTo(p.x + 16, p.y).stroke({ color: assets.sight, width: 1.5 });
        // the draw meter on the right
        const { draw } = this.state(now);
        const h = 120;
        const x = width - 22;
        const y = height - h - 20;
        g.roundRect(x, y, 12, h, 5).fill({ color: assets.meter, alpha: 0.8 });
        g.roundRect(x + 2, y + h - 2 - (h - 4) * draw, 8, (h - 4) * draw, 4).fill(draw >= 1 ? assets.meterFull : 0x90caf9);
    }

    private release(): void {
        const now = performance.now();
        const p = this.sightAt(now);
        const { draw } = this.state(now);
        this.finger = null;
        this.overlay.clear();
        if (!p || !this.tapsOn) return;
        const { centre } = this.config;
        this.notify('shoot', { x: (p.x - centre.x) / this.scaleNow, y: (centre.y - p.y) / this.scaleNow, draw });
    }
}
