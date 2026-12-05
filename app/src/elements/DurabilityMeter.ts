import { Graphics } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';

export interface DurabilityMeterConfig {
    width: number;
    height: number;
    /** 0…1: how much durability is left. */
    value: number;
    /** More than 0: the bar is cut into this many cells (a base with 10 points); 0 = one smooth bar. */
    segments: number;
    /** Hide it while full (enemies show it only after the first hit). */
    hideWhenFull: boolean;
}

export interface DurabilityMeterCommands {
    setValue: number;
}

export type DurabilityMeterOutput = object;

const DEFAULTS: DurabilityMeterConfig = { width: 44, height: 8, value: 1, segments: 0, hideWhenFull: false };
const OK = 0.55;
const LOW = 0.28;

/**
 * Durability indicator: a small bar that turns from green through amber to red as the value falls
 * (enemy above its head, the base in the HUD). Origin = top-left.
 */
export class DurabilityMeter extends Element<DurabilityMeterConfig, DurabilityMeterCommands, DurabilityMeterOutput> {
    private readonly bar = new Graphics();

    constructor(settings?: Settings<DurabilityMeterConfig>, context?: ElementContext) {
        super('DurabilityMeter', DEFAULTS, settings, context);
        this.addChild(this.bar);
        this.eventMode = 'none';
        this.onCommand('setValue', (value) => {
            if (value !== this.config.value) this.configure({ value });
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    /** The colour of the fill for this value. */
    private colorFor(value: number): number {
        const theme = this.context.theme;
        return value > OK ? theme.success : value > LOW ? theme.warning : theme.danger;
    }

    protected render(): void {
        const { width, height, segments, hideWhenFull } = this.config;
        const value = Math.min(1, Math.max(0, this.config.value));
        const theme = this.context.theme;
        this.visible = !(hideWhenFull && value >= 1);
        const g = this.bar.clear();
        g.roundRect(0, 0, width, height, height / 2).fill({ color: 0x1b140e, alpha: 0.85 }).stroke({ width: 1.5, color: theme.border });
        if (value <= 0) return;
        const pad = 1.5;
        const inner = width - pad * 2;
        const h = height - pad * 2;
        const color = this.colorFor(value);
        if (segments > 0) {
            const gap = 2;
            const cell = (inner - gap * (segments - 1)) / segments;
            const filled = Math.ceil(value * segments - 1e-9);
            for (let i = 0; i < filled; i++) g.roundRect(pad + i * (cell + gap), pad, cell, h, Math.min(2, h / 2)).fill(color);
        } else {
            g.roundRect(pad, pad, Math.max(h, inner * value), h, h / 2).fill(color);
        }
    }
}
