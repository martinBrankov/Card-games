import { Container, Graphics, Rectangle, Text, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DartBoardConfig {
    /** The double ring's outer radius, px. */
    radius: number;
    /** Room round the board for the numbers, px. */
    margin: number;
    /** The sectors' numbers, clockwise from the top. */
    sectors: number[];
    /** Ring edges in board units (the double ring's outer edge is 1). */
    rings: { bull: number; outerBull: number; trebleIn: number; trebleOut: number; doubleIn: number };
    /** How far the aim shakes, px, and how fast (cycles a second). */
    wobble: number;
    wobbleSpeed: number;
    /** The aim shows this far above the finger, px (so the finger does not hide it). */
    lift: number;
    assets: {
        dartsWoodImage: string | null;
        back: number;
        dark: number;
        light: number;
        red: number;
        green: number;
        wire: number;
        numbers: number;
        aim: number;
        dart: number;
        flight: number;
    };
}

export interface DartBoardCommands {
    /** The darts in the board (board units). */
    setDarts: { x: number; y: number }[];
    /** The aim's shake (px), for the level. */
    setWobble: number;
    setInteractive: boolean;
}

export interface DartBoardOutput {
    /** The finger let go: a dart thrown at this point (board units, y down; 1 = the double ring's edge). */
    throw: { x: number; y: number };
}

const DEFAULTS: DartBoardConfig = {
    radius: 150,
    margin: 26,
    sectors: [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5],
    rings: { bull: 0.037, outerBull: 0.094, trebleIn: 0.582, trebleOut: 0.629, doubleIn: 0.953 },
    wobble: 10,
    wobbleSpeed: 0.9,
    lift: 70,
    assets: {
        dartsWoodImage: null,
        back: 0x15120f,
        dark: 0x1c1c1c,
        light: 0xf1e3c4,
        red: 0xc62828,
        green: 0x1b7f3a,
        wire: 0xb8b8b8,
        numbers: 0xf5e6c0,
        aim: 0xffe066,
        dart: 0xd0d0d0,
        flight: 0xe53935,
    },
};

/**
 * A dartboard (Дартс): twenty sectors in black and cream, the red and green treble and double rings, the bulls,
 * the numbers round it, the darts thrown. A finger held on it shows a shaking aim a little above the finger;
 * letting go throws at the aim's place (reported in board units). Origin = top-left.
 */
export class DartBoard extends Component<DartBoardConfig, DartBoardCommands, DartBoardOutput> {
    private readonly board = new Graphics();
    private readonly numbers = new Container({ label: 'numbers' });
    private readonly dartsLayer = new Container({ label: 'darts' });
    private readonly aim = new Graphics();
    private finger: { x: number; y: number } | null = null;
    private time = 0;
    /** The aim's shake now (the level's), px. */
    private wobble: number;
    private tapsOn = true;
    private readonly tick = (t: Ticker) => this.shake(t.deltaMS);

    constructor(settings?: Settings<DartBoardConfig>, context?: ComponentContext) {
        super('DartBoard', DEFAULTS, settings, context);
        this.wobble = this.config.wobble;
        this.addChild(this.board, this.numbers, this.dartsLayer, this.aim);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            if (!this.tapsOn) return;
            const p = this.toLocal(e.global);
            this.finger = { x: p.x, y: p.y };
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => {
            if (!this.finger) return;
            const p = this.toLocal(e.global);
            this.finger = { x: p.x, y: p.y };
        });
        this.on('pointerup', () => this.release());
        this.on('pointerupoutside', () => this.release());
        this.onCommand('setDarts', (darts) => this.drawDarts(darts));
        this.onCommand('setWobble', (wobble) => (this.wobble = wobble));
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) {
                this.finger = null;
                this.aim.clear();
            }
        });
        Ticker.shared.add(this.tick);
        this.on('destroyed', () => Ticker.shared.remove(this.tick));
        this.render();
    }

    get layoutWidth(): number {
        return (this.config.radius + this.config.margin) * 2;
    }

    get layoutHeight(): number {
        return this.layoutWidth;
    }

    private get centre(): number {
        return this.config.radius + this.config.margin;
    }

    protected render(): void {
        const { radius: R, sectors, rings, assets, margin } = this.config;
        const c = this.centre;
        const g = this.board.clear();
        const wood = this.loadedTexture(assets.dartsWoodImage);
        g.circle(c, c, R + margin - 2).fill(wood ? { texture: wood, textureSpace: 'local' } : assets.back).stroke({ color: 0x5a4320, width: 3 });
        const wedge = (r0: number, r1: number, k: number, colour: number) => {
            const a0 = ((k * 18 - 9 - 90) * Math.PI) / 180;
            const a1 = ((k * 18 + 9 - 90) * Math.PI) / 180;
            g.moveTo(c + Math.cos(a0) * r0 * R, c + Math.sin(a0) * r0 * R)
                .arc(c, c, r1 * R, a0, a1)
                .arc(c, c, r0 * R, a1, a0, true)
                .closePath()
                .fill(colour);
        };
        for (let k = 0; k < 20; k++) {
            const even = k % 2 === 0;
            wedge(rings.outerBull, rings.trebleIn, k, even ? assets.dark : assets.light);
            wedge(rings.trebleIn, rings.trebleOut, k, even ? assets.red : assets.green);
            wedge(rings.trebleOut, rings.doubleIn, k, even ? assets.dark : assets.light);
            wedge(rings.doubleIn, 1, k, even ? assets.red : assets.green);
        }
        g.circle(c, c, rings.outerBull * R).fill(assets.green);
        g.circle(c, c, rings.bull * R).fill(assets.red);
        // the wire
        for (const r of [rings.outerBull, rings.trebleIn, rings.trebleOut, rings.doubleIn, 1]) g.circle(c, c, r * R).stroke({ color: assets.wire, width: 1, alpha: 0.7 });
        for (let k = 0; k < 20; k++) {
            const a = ((k * 18 - 9 - 90) * Math.PI) / 180;
            g.moveTo(c + Math.cos(a) * rings.outerBull * R, c + Math.sin(a) * rings.outerBull * R).lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R);
        }
        g.stroke({ color: assets.wire, width: 1, alpha: 0.7 });
        for (const child of this.numbers.removeChildren()) child.destroy();
        sectors.forEach((n, k) => {
            const a = ((k * 18 - 90) * Math.PI) / 180;
            const t = new Text({ text: String(n), style: { fontFamily: 'Georgia, serif', fontSize: 15, fontWeight: 'bold', fill: assets.numbers } });
            t.anchor.set(0.5);
            t.position.set(c + Math.cos(a) * (R + margin / 2), c + Math.sin(a) * (R + margin / 2));
            this.numbers.addChild(t);
        });
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
    }

    private drawDarts(darts: { x: number; y: number }[]): void {
        const { radius: R, assets } = this.config;
        const c = this.centre;
        const known = this.dartsLayer.children.length;
        for (const child of this.dartsLayer.removeChildren()) child.destroy();
        darts.forEach((d, i) => {
            const view = new Graphics();
            // the dart from the front: the point in the board, the barrel and flight leaning down-right
            view.moveTo(0, 0).lineTo(10, 14).stroke({ color: assets.dart, width: 3, cap: 'round' });
            view.poly([10, 14, 20, 12, 16, 22]).fill(assets.flight).stroke({ color: 0x000000, width: 0.8, alpha: 0.4 });
            view.circle(0, 0, 2.2).fill(0x111111);
            view.position.set(c + d.x * R, c + d.y * R);
            this.dartsLayer.addChild(view);
            if (i >= known) {
                view.scale.set(1.8);
                view.alpha = 0.4;
                void tween(view.scale, { x: 1, y: 1 }, 140, ease.outQuad);
                void tween(view, { alpha: 1 }, 140, ease.outQuad);
            }
        });
    }

    /** The aim: above the finger, drifting in a slow loop as wide as the wobble. */
    private aimPoint(): { x: number; y: number } | null {
        if (!this.finger) return null;
        const { wobbleSpeed, lift } = this.config;
        const wobble = this.wobble;
        const t = (this.time / 1000) * wobbleSpeed * Math.PI * 2;
        return { x: this.finger.x + Math.sin(t) * wobble + Math.sin(t * 2.3 + 1) * wobble * 0.4, y: this.finger.y - lift + Math.cos(t * 1.3) * wobble + Math.sin(t * 3.1) * wobble * 0.3 };
    }

    private shake(ms: number): void {
        if (this.destroyed) return;
        this.time += ms;
        const g = this.aim.clear();
        const p = this.aimPoint();
        if (!p) return;
        const { assets } = this.config;
        g.circle(p.x, p.y, 9).stroke({ color: assets.aim, width: 2 });
        g.moveTo(p.x - 14, p.y).lineTo(p.x - 4, p.y).moveTo(p.x + 4, p.y).lineTo(p.x + 14, p.y).moveTo(p.x, p.y - 14).lineTo(p.x, p.y - 4).moveTo(p.x, p.y + 4).lineTo(p.x, p.y + 14).stroke({ color: assets.aim, width: 2 });
        g.circle(p.x, p.y, 1.5).fill(assets.aim);
    }

    private release(): void {
        const p = this.aimPoint();
        this.finger = null;
        this.aim.clear();
        if (!p || !this.tapsOn) return;
        const { radius: R } = this.config;
        this.notify('throw', { x: (p.x - this.centre) / R, y: (p.y - this.centre) / R });
    }
}
