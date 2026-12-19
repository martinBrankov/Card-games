import { Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import type { Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface SpinPickerConfig {
    /** The ball's diameter, px. */
    size: number;
    /** How far from the middle the tip may go, a part of the radius (further out the cue would slip). */
    reach: number;
    /** Whether a finger may move the point (the player's turn, the spin step). */
    interactive: boolean;
    /** The point, x to the right and y up, −1…1 within `reach`. */
    spin: { x: number; y: number };
    assets: {
        /** The cue ball's picture; null = drawn. */
        ball: string | null;
        color: number;
        edge: number;
        /** The cross and the ring of the reach. */
        lines: number;
        /** The point where the tip meets the ball. */
        dot: number;
        dotEdge: number;
        /** The ring round the ball while it can be moved. */
        glow: number;
    };
}

export interface SpinPickerCommands {
    setSpin: { x: number; y: number };
    setInteractive: boolean;
}

export interface SpinPickerOutput {
    /** The finger moved the point (x right, y up, −1…1). */
    spin: { x: number; y: number };
}

const DEFAULTS: SpinPickerConfig = {
    size: 72,
    reach: 0.72,
    interactive: true,
    spin: { x: 0, y: 0 },
    assets: { ball: null, color: 0xf6f1e4, edge: 0x8a7b5a, lines: 0x5a4a32, dot: 0xd2302a, dotEdge: 0xffffff, glow: 0xf0c96e },
};

/** A point this close to the middle counts as the middle, a part of the reach. */
const SNAP = 0.12;

/**
 * The cue ball seen from the player, to choose where the cue's tip meets it (spin, „фалц“ – snooker): a big ball
 * with a cross and a ring for how far out the tip may go, and a red point. A finger moves the point
 * (`spin`: x right, y up); near the middle it snaps to the middle. Origin = top-left.
 */
export class SpinPicker extends Component<SpinPickerConfig, SpinPickerCommands, SpinPickerOutput> {
    private readonly glow = new Graphics();
    private readonly ball = new Graphics();
    private readonly picture = new Sprite();
    private readonly marks = new Graphics();
    private readonly dot = new Graphics();
    private dragging = false;

    constructor(settings?: Settings<SpinPickerConfig>, context?: ComponentContext) {
        super('SpinPicker', DEFAULTS, settings, context);
        this.picture.anchor.set(0.5);
        this.addChild(this.glow, this.ball, this.picture, this.marks, this.dot);
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            this.dragging = true;
            this.pick(e);
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => {
            if (this.dragging) this.pick(e);
        });
        this.on('pointerup', () => (this.dragging = false));
        this.on('pointerupoutside', () => (this.dragging = false));
        this.onCommand('setSpin', (spin) => this.configure({ spin }));
        this.onCommand('setInteractive', (interactive) => {
            this.dragging = false;
            this.configure({ interactive });
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    /** The finger's point → the spin (clamped to the reach, snapped to the middle near it). */
    private pick(e: FederatedPointerEvent): void {
        if (!this.config.interactive) return;
        const { size, reach } = this.config;
        const p = this.toLocal(e.global);
        const r = (size / 2) * reach;
        let x = (p.x - size / 2) / r;
        let y = -(p.y - size / 2) / r;
        const length = Math.hypot(x, y);
        if (length > 1) {
            x /= length;
            y /= length;
        }
        if (length < SNAP) x = y = 0;
        const spin = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
        if (spin.x === this.config.spin.x && spin.y === this.config.spin.y) return;
        this.configure({ spin });
        this.notify('spin', spin);
    }

    protected render(): void {
        const { size, reach, interactive, spin, assets } = this.config;
        const c = size / 2;
        const R = c - 2;
        this.eventMode = interactive ? 'static' : 'none';
        this.cursor = interactive ? 'pointer' : 'default';
        this.hitArea = new Rectangle(-8, -8, size + 16, size + 16);
        this.glow.clear();
        if (interactive) this.glow.circle(c, c, R + 4).stroke({ color: assets.glow, width: 3, alpha: 0.85 });
        const texture = this.loadedTexture(assets.ball);
        this.picture.visible = Boolean(texture);
        this.ball.clear();
        if (texture) {
            this.picture.texture = texture;
            this.picture.setSize(R * 2.12, R * 2.12);
            this.picture.position.set(c, c);
        } else {
            this.ball.circle(c, c, R).fill(assets.color).stroke({ color: assets.edge, width: 1.5 });
        }
        const r = R * reach;
        this.marks
            .clear()
            .moveTo(c - R * 0.92, c).lineTo(c + R * 0.92, c)
            .moveTo(c, c - R * 0.92).lineTo(c, c + R * 0.92)
            .stroke({ color: assets.lines, width: 1, alpha: 0.45 })
            .circle(c, c, r)
            .stroke({ color: assets.lines, width: 1, alpha: 0.35 });
        const dotR = Math.max(4, size * 0.075);
        this.dot.clear().circle(0, 0, dotR).fill(assets.dot).stroke({ color: assets.dotEdge, width: 1.5 });
        this.dot.position.set(c + spin.x * r, c - spin.y * r);
        this.alpha = interactive ? 1 : 0.8;
    }
}
