import { fadeHint, shadeHint } from './base/hint';
import { Container, Graphics } from 'pixi.js';
import { Label, Panel, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface PowerMeterConfig {
    width: number;
    height: number;
    /** How strong, 0…1. */
    value: number;
    /** `label` before the bar („СИЛА“); `idle` instead of the bar while the value is 0 („Дръпни назад и пусни“; empty = the empty bar). */
    texts: { label: string; idle: string };
    /** The idle text fades away after a few seconds like a hint (false: it stays – a status line, `setIdle` changes it). */
    fadeIdle: boolean;
    font: FontKind;
    /** null = theme text colour. */
    color: number | null;
    assets: {
        /** The plate behind it; null = the theme panel. */
        background: SkinAsset | null;
        /** The empty bar and its edge. */
        track: number;
        edge: number;
        /** The fill: weak → middle → full (the colour runs between them). */
        low: number;
        mid: number;
        high: number;
    };
}

export interface PowerMeterCommands {
    /** How strong now, 0…1. */
    setValue: number;
    /** The text shown while the value is 0. */
    setIdle: string;
}

export type PowerMeterOutput = object;

const DEFAULTS: PowerMeterConfig = {
    width: 300,
    height: 40,
    value: 0,
    texts: { label: 'СИЛА', idle: '' },
    fadeIdle: true,
    font: 'serif',
    color: null,
    assets: { background: null, track: 0x0b1410, edge: 0xc9a24b, low: 0x6cc35a, mid: 0xf0c96e, high: 0xd2453a },
};

/** Space at the plate's rounded ends, as a part of the height. */
const END = 0.5;
/** Font size and bar thickness, as parts of the height. */
const FONT = 0.42;
const BAR = 0.34;
const GAP = 8;

/** The colour `k` (0…1) of the way from `a` to `b`. */
function mix(a: number, b: number, k: number): number {
    const ch = (c: number, s: number) => (c >> s) & 0xff;
    const at = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * k) << s;
    return at(16) | at(8) | at(0);
}

/**
 * How strong a shot is: „СИЛА [██████░░░░] 64%“ on a plate (billiards, mini golf – the pull of the finger).
 * The bar fills and turns from green through gold to red; at 0 it may show a hint instead. Origin = top-left.
 */
export class PowerMeter extends Component<PowerMeterConfig, PowerMeterCommands, PowerMeterOutput> {
    private readonly plate: Panel;
    private readonly bar = new Graphics();
    private readonly caption: Label;
    private readonly percent: Label;
    private readonly help = new Container();
    private readonly shade = this.help.addChild(new Graphics());
    private readonly hint: Label;

    constructor(settings?: Settings<PowerMeterConfig>, context?: ComponentContext) {
        super('PowerMeter', DEFAULTS, settings, context);
        const label = { font: this.config.font, weight: '700' as const, anchorY: 0.5 };
        this.plate = this.make(Panel, { background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.caption = this.make(Label, { ...label, anchorX: 0 });
        this.percent = this.make(Label, { ...label, anchorX: 1 });
        this.hint = this.make(Label, { ...label, anchorX: 0.5 });
        this.eventMode = 'none';
        this.help.addChild(this.hint);
        this.help.visible = false;
        this.addChild(this.plate, this.bar, this.caption, this.percent, this.help);
        this.onCommand('setValue', (value) => this.configure({ value }));
        this.onCommand('setIdle', (idle) => {
            if (idle !== this.config.texts.idle) this.configure({ texts: { idle } });
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    /** The fill colour of a value. */
    private colorOf(value: number): number {
        const { low, mid, high } = this.config.assets;
        return value < 0.5 ? mix(low, mid, value / 0.5) : mix(mid, high, (value - 0.5) / 0.5);
    }

    protected render(): void {
        const { width, height, texts, color, assets } = this.config;
        const value = Math.max(0, Math.min(1, this.config.value));
        const size = Math.round(height * FONT);
        this.tell(this.plate, 'setSize', { width, height });
        this.tell(this.plate, 'setBackground', assets.background);
        const idle = value <= 0 && texts.idle !== '';
        if (idle && !this.help.visible && this.config.fadeIdle) fadeHint(this.help);
        this.help.visible = idle;
        this.plate.visible = !idle;
        this.caption.visible = this.percent.visible = !idle;
        this.bar.clear();
        if (idle) {
            this.hint.configure({ texts: { text: texts.idle }, size, color, maxWidth: width - 2 * height * END });
            this.hint.position.set(width / 2, height / 2);
            shadeHint(this.shade, width / 2, height / 2, this.hint.width, this.hint.height);
            return;
        }
        const end = height * END;
        this.caption.configure({ texts: { text: texts.label }, size, color });
        this.caption.position.set(end, height / 2);
        // room for „100%“ so the bar does not jump as the number grows
        this.percent.configure({ texts: { text: '100%' }, size, color });
        const percentWidth = this.percent.width;
        this.percent.configure({ texts: { text: `${Math.round(value * 100)}%` } });
        this.percent.position.set(width - end, height / 2);
        const left = end + (texts.label ? this.caption.width + GAP : 0);
        const right = width - end - percentWidth - GAP;
        const thick = height * BAR;
        const top = (height - thick) / 2;
        const length = Math.max(thick, right - left);
        this.bar.roundRect(left, top, length, thick, thick / 2).fill(assets.track).stroke({ color: assets.edge, width: 1.5, alpha: 0.9 });
        if (value > 0) this.bar.roundRect(left + 2, top + 2, Math.max(thick - 4, (length - 4) * value), thick - 4, (thick - 4) / 2).fill(this.colorOf(value));
    }
}
